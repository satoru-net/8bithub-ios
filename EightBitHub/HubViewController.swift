import UIKit
import WebKit
import SafariServices

/// 8BIT-HUB の 画面。アプリに 入れた サイトを app://hub/ で ひらく。
final class HubViewController: UIViewController, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
    static let start = URL(string: "\(SiteSchemeHandler.scheme)://\(SiteSchemeHandler.host)/")!
    private var web: WKWebView!
    private let haptic = UIImpactFeedbackGenerator(style: .heavy)

    override func loadView() {
        let cfg = WKWebViewConfiguration()
        cfg.setURLSchemeHandler(SiteSchemeHandler(), forURLScheme: SiteSchemeHandler.scheme)
        cfg.allowsInlineMediaPlayback = true
        cfg.mediaTypesRequiringUserActionForPlayback = []
        cfg.userContentController.add(WeakHandler(self), name: "hub")
        cfg.userContentController.addUserScript(WKUserScript(source: Self.bridgeJS, injectionTime: .atDocumentStart, forMainFrameOnly: false))
        #if DEBUG
        cfg.userContentController.addUserScript(WKUserScript(source: Self.debugJS, injectionTime: .atDocumentStart, forMainFrameOnly: false))
        #endif
        web = WKWebView(frame: .zero, configuration: cfg)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.isOpaque = false
        web.backgroundColor = UIColor(named: "LaunchBG")
        web.scrollView.backgroundColor = web.backgroundColor
        web.allowsBackForwardNavigationGestures = true
        web.scrollView.contentInsetAdjustmentBehavior = .automatic
        view = web
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        var url = Self.start
        #if DEBUG
        // 試験用: SIMCTL_CHILD_HUB_START=/run/re8_catch などで ひらく ページを 決める
        if let p = ProcessInfo.processInfo.environment["HUB_START"], let u = URL(string: p, relativeTo: Self.start) { url = u.absoluteURL }
        #endif
        web.load(URLRequest(url: url))
    }

    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }

    /// ページに 先に 入れて おく もの:
    /// - html に in-app の しるし (サイトの 側で アプリ用の 見せかたが できる ように)
    /// - navigator.vibrate (iPhone の Safari には ない) を アプリの ふるえに つなぐ … ゲームの rumble()
    static let bridgeJS = """
    document.documentElement.classList.add('in-app', 'in-app-ios');
    window.HUB_APP = { platform: 'ios', version: '\(Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "")' };
    (function () { const s = document.createElement('style'); s.id = 'hub-app-css';
      /* みんなの ゲーム (投稿) は アプリでは 出さない。新着順で #ugames.inmain が display: contents に なっても かくす */
      s.textContent = 'html.in-app #ugames, html.in-app #games > #ugames.inmain, html.in-app #uplay, html.in-app button[data-slug], html.in-app #sharem [data-sh="shotx"] { display: none !important; }';
      document.documentElement.appendChild(s); })();
    navigator.vibrate = function (p) { try { webkit.messageHandlers.hub.postMessage({ vibrate: Array.isArray(p) ? p : [p] }); } catch (_) {} return true; };
    """

    #if DEBUG
    /// デバッグ版 だけ: ページの エラーと console を ネイティブの ログ (HUBLOG) に 出す
    static let debugJS = """
    (function () { const send = (k, a) => { try { webkit.messageHandlers.hub.postMessage({ log: k + ' ' + Array.from(a).map(String).join(' ') }); } catch (_) {} };
      for (const k of ['log', 'warn', 'error']) { const o = console[k]; console[k] = function () { send(k, arguments); return o.apply(console, arguments); }; }
      addEventListener('error', e => send('onerror', [e.message, e.filename, e.lineno]));
      addEventListener('unhandledrejection', e => send('reject', [e.reason]));
      addEventListener('load', () => { send('load', [location.href, document.title, document.body ? document.body.innerText.length : -1]);
        setTimeout(() => { const t = document.body.innerText, m = (t.match(/.{0,12}(NES|Famicom|ファミコン|任天堂|Nintendo).{0,12}/gi) || []).filter(x => !/[a-z]nes/i.test(x) || /NES/.test(x));
          const vis = s => [...document.querySelectorAll(s)].filter(e => e.offsetParent !== null).length;
          const mn = t.match(/.{0,10}(みんなの|Community|Everyone).{0,10}/gi) || []; send('probe', ['lang=' + window.LANG, 'own=' + ((document.getElementById('sec-own') || {}).innerText || '-').replace(/\\s+/g, ' '), 'minna=' + mn.length + ':' + mn.slice(0, 5).join('|'), 'words=' + m.length, m.slice(0, 5).join('|'), 'login=' + vis('#acct .who'), 'post=' + vis('#postbtn'), 'inapp=' + document.documentElement.classList.contains('in-app'), 'ugames=' + vis('#ugames,#uplay'), 'posts=' + [...document.querySelectorAll('button[data-slug]')].filter(e => e.offsetParent !== null).map(e => (e.parentElement.id || e.parentElement.className) + ':' + e.textContent.slice(0, 8)).slice(0, 5).join('|'), 'shotx=' + [...document.querySelectorAll('[data-sh="shotx"]')].map(e => getComputedStyle(e).display).join(','), 'sh=' + [...document.querySelectorAll('#sharem [data-sh]')].filter(e => getComputedStyle(e).display !== 'none').map(e => e.dataset.sh).join(',')]); }, 4000); }); })();
    """
    #endif

    func userContentController(_ uc: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any] else { return }
        if let l = body["log"] as? String { NSLog("HUBLOG %@", l); return }
        if let v = body["vibrate"] as? [Any] {
            let ms = (v.first as? NSNumber)?.doubleValue ?? 0
            if ms > 0 { haptic.impactOccurred(intensity: min(1, 0.4 + ms / 200)) }
        }
    }

    // MARK: - リンク

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { return decisionHandler(.cancel) }
        if url.scheme == SiteSchemeHandler.scheme || url.scheme == "about" || url.scheme == "blob" || url.scheme == "data" {
            return decisionHandler(.allow)
        }
        // サイトの 中の リンク (https://8bit-hub.satoru.net/…) は アプリの 中で ひらく
        if url.host == SiteSchemeHandler.remote.host, var c = URLComponents(url: url, resolvingAgainstBaseURL: false) {
            c.scheme = SiteSchemeHandler.scheme; c.host = SiteSchemeHandler.host; c.port = nil
            if let u = c.url { webView.load(URLRequest(url: u)) }
            return decisionHandler(.cancel)
        }
        if action.targetFrame?.isMainFrame == false && url.scheme?.hasPrefix("http") == false { return decisionHandler(.allow) }
        openOutside(url)
        decisionHandler(.cancel)
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url {
            if url.scheme == SiteSchemeHandler.scheme { webView.load(URLRequest(url: url)) } else { openOutside(url) }
        }
        return nil
    }

    private func openOutside(_ url: URL) {
        if url.scheme == "http" || url.scheme == "https" {
            let sf = SFSafariViewController(url: url)
            sf.preferredControlTintColor = .systemOrange
            present(sf, animated: true)
        } else if UIApplication.shared.canOpenURL(url) {
            UIApplication.shared.open(url)
        }
    }

    // ページの alert / confirm / prompt
    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
        present(a, animated: true)
    }
    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "キャンセル", style: .cancel) { _ in completionHandler(false) })
        a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
        present(a, animated: true)
    }
    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (String?) -> Void) {
        let a = UIAlertController(title: nil, message: prompt, preferredStyle: .alert)
        a.addTextField { $0.text = defaultText }
        a.addAction(UIAlertAction(title: "キャンセル", style: .cancel) { _ in completionHandler(nil) })
        a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(a.textFields?.first?.text) })
        present(a, animated: true)
    }

    // ページが 落ちたら (メモリ 不足 など) 読みなおす
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        NSLog("HUBLOG navfail %@", error.localizedDescription)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        webView.reload()
    }
}

/// WKUserContentController が つよく 持って しまうのを さける
private final class WeakHandler: NSObject, WKScriptMessageHandler {
    weak var target: WKScriptMessageHandler?
    init(_ t: WKScriptMessageHandler) { target = t }
    func userContentController(_ uc: WKUserContentController, didReceive message: WKScriptMessage) {
        target?.userContentController(uc, didReceive: message)
    }
}
