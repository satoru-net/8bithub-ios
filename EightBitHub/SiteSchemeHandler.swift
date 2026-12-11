import Foundation
import WebKit

/// app://hub/… を 返す。
/// - アプリに 入れた サイトの 写し (Site/) に あれば それを 返す (ネットが なくても 動く)。
/// - list.json は ネットを 先に 見て (新しい 一覧)、だめなら 前に 取った もの → 写しの 順。
/// - 写しに ない もの (ほかの 人の ROM、サムネイル、API) は 8bit-hub.satoru.net から 取る。
///   ROM と サムネイルは 一度 取ったら キャッシュに しまい、次から ネットなしで 遊べる。
final class SiteSchemeHandler: NSObject, WKURLSchemeHandler {
    static let scheme = "app"
    static let host = "hub"
    static let remote = URL(string: "https://8bit-hub.satoru.net")!

    private let siteDir = Bundle.main.resourceURL!.appendingPathComponent("Site", isDirectory: true)
    private let cacheDir: URL = {
        let d = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0].appendingPathComponent("hub", isDirectory: true)
        try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
        return d
    }()
    private let session: URLSession = {
        let c = URLSessionConfiguration.default
        c.timeoutIntervalForRequest = 15
        c.httpAdditionalHeaders = ["User-Agent": "8BIT-HUB-iOS/\(Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "1")"]
        return URLSession(configuration: c)
    }()
    private var running = Set<ObjectIdentifier>()
    private let lock = NSLock()

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        let key = ObjectIdentifier(task)
        lock.lock(); running.insert(key); lock.unlock()
        guard let url = task.request.url else { return fail(task, URLError(.badURL)) }
        var path = url.path
        if path.isEmpty || path == "/" || path.hasPrefix("/run/") || path == "/search" { path = "/index.html" }
        let rel = String(path.dropFirst())
        let isGet = (task.request.httpMethod ?? "GET") == "GET"

        if isGet && rel == "list.json" {
            return fetchRemote(task, url: url, rel: rel, cache: true, fallback: { [weak self] in
                guard let self = self else { return nil }
                return (try? Data(contentsOf: self.cacheDir.appendingPathComponent(rel))) ?? (try? Data(contentsOf: self.siteDir.appendingPathComponent(rel)))
            })
        }
        if isGet, url.query == nil || Self.isVersionQuery(url.query) {
            let local = siteDir.appendingPathComponent(rel)
            if !rel.contains(".."), let d = try? Data(contentsOf: local) { return reply(task, url: url, data: d, mime: Self.mime(rel)) }
            let cached = cacheDir.appendingPathComponent(rel)
            if Self.cacheable(rel), let d = try? Data(contentsOf: cached) { return reply(task, url: url, data: d, mime: Self.mime(rel)) }
        }
        fetchRemote(task, url: url, rel: rel, cache: isGet && Self.cacheable(rel), fallback: nil)
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {
        lock.lock(); running.remove(ObjectIdentifier(task)); lock.unlock()
    }

    // MARK: -

    private static func isVersionQuery(_ q: String?) -> Bool {
        guard let q = q else { return true }
        return q.hasPrefix("v=")   // ?v=xxxx は 版の しるし だけ なので 写しを 返して よい
    }
    private static func cacheable(_ rel: String) -> Bool {
        rel.hasPrefix("roms/") || rel.hasPrefix("thumb/") || rel == "list.json"
    }

    private func fetchRemote(_ task: WKURLSchemeTask, url: URL, rel: String, cache: Bool, fallback: (() -> Data?)?) {
        var comps = URLComponents(url: Self.remote, resolvingAgainstBaseURL: false)!
        comps.path = "/" + rel
        comps.percentEncodedQuery = URLComponents(url: url, resolvingAgainstBaseURL: false)?.percentEncodedQuery
        var req = URLRequest(url: comps.url!)
        req.httpMethod = task.request.httpMethod
        req.httpBody = task.request.httpBody
        for (k, v) in task.request.allHTTPHeaderFields ?? [:] where k.lowercased() != "origin" { req.setValue(v, forHTTPHeaderField: k) }
        if rel == "list.json" { req.timeoutInterval = 5 }
        session.dataTask(with: req) { [weak self] data, resp, err in
            guard let self = self else { return }
            let http = resp as? HTTPURLResponse
            if let data = data, let http = http, http.statusCode < 400 {
                if cache {
                    let to = self.cacheDir.appendingPathComponent(rel)
                    try? FileManager.default.createDirectory(at: to.deletingLastPathComponent(), withIntermediateDirectories: true)
                    try? data.write(to: to, options: .atomic)
                }
                self.reply(task, url: url, data: data, mime: http.mimeType ?? Self.mime(rel), status: http.statusCode)
            } else if let fb = fallback?(), !fb.isEmpty {
                self.reply(task, url: url, data: fb, mime: Self.mime(rel))
            } else if let data = data, let http = http {
                self.reply(task, url: url, data: data, mime: http.mimeType ?? "text/plain", status: http.statusCode)
            } else {
                self.fail(task, err ?? URLError(.notConnectedToInternet))
            }
        }.resume()
    }

    private func alive(_ task: WKURLSchemeTask) -> Bool {
        lock.lock(); defer { lock.unlock() }
        return running.contains(ObjectIdentifier(task))
    }

    private func reply(_ task: WKURLSchemeTask, url: URL, data: Data, mime: String, status: Int = 200) {
        DispatchQueue.main.async {
            guard self.alive(task) else { return }
            let isText = mime.hasPrefix("text/") || mime == "application/json" || mime == "application/javascript"
            let type = isText && !mime.contains("charset") ? mime + "; charset=utf-8" : mime
            let headers = ["Content-Type": type, "Content-Length": String(data.count), "Cache-Control": "no-cache"]
            let resp = HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1", headerFields: headers)!
            task.didReceive(resp)
            task.didReceive(data)
            task.didFinish()
            self.lock.lock(); self.running.remove(ObjectIdentifier(task)); self.lock.unlock()
        }
    }

    private func fail(_ task: WKURLSchemeTask, _ error: Error) {
        DispatchQueue.main.async {
            guard self.alive(task) else { return }
            task.didFailWithError(error)
            self.lock.lock(); self.running.remove(ObjectIdentifier(task)); self.lock.unlock()
        }
    }

    static func mime(_ path: String) -> String {
        switch (path as NSString).pathExtension.lowercased() {
        case "html", "htm": return "text/html"
        case "js", "mjs": return "application/javascript"
        case "css": return "text/css"
        case "json": return "application/json"
        case "png": return "image/png"
        case "jpg", "jpeg": return "image/jpeg"
        case "gif": return "image/gif"
        case "svg": return "image/svg+xml"
        case "webp": return "image/webp"
        case "wasm": return "application/wasm"
        case "mp3": return "audio/mpeg"
        case "wav": return "audio/wav"
        case "woff2": return "font/woff2"
        case "txt", "md": return "text/plain"
        default: return "application/octet-stream"
        }
    }
}
