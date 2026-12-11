#!/usr/bin/env python3
"""8BIT-HUB の 静的な ファイルを アプリに 入れる ために 写す。

使い方: python3 scripts/mirror_site.py   (8bithub_ios/ の 中で)
写す 先: EightBitHub/Site/  (アプリの 中では app://hub/ で 読む)

写す もの: ページ (index.html, editor.html, credits.html)、ページが 読む js / css / 画像、
自作の ゲーム (list.json の own/ の ROM と サムネイル)。
ほかの 人の ROM (more/ ja/ など) と 投稿の API は 写さない (アプリが その とき ネットから 読む)。
"""
import json, os, re, sys, time, urllib.request, urllib.parse

BASE = "https://8bit-hub.satoru.net/"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "EightBitHub", "Site")
PAGES = ["index.html", "editor.html", "credits.html"]
UA = {"User-Agent": "8bithub-ios-mirror"}

def get(path):
    if "?" not in path and path.endswith((".js", ".css", ".html", ".json")):
        path += "?nocache=" + str(int(time.time()))   # ?v= が ない ものも キャッシュを さける
    req = urllib.request.Request(BASE + path, headers=UA)
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read()

# iOS 16.3 までの Safari で 動かない 書きかたを、同じ 結果に なる 書きかたへ 置きかえる。
# (サイト側で 直ったら 置きかえは 何も しない。直って いない ものは 出力で わかる)
PATCHES = {
    "index.html": [
        # 正規表現の 後読み (?<=…) は iOS 16.4 から。区切り文字の あとで 分ける
        ("t.split(/(?<=[ 、・,])/)", "(t.match(/[^ 、・,]*[ 、・,]|[^ 、・,]+$/g) || [''])"),
    ],
}

def patch(path, data):
    for old, new in PATCHES.get(path, []):
        text = data.decode("utf-8")
        if old in text:
            data = text.replace(old, new).encode("utf-8")
            print("patched", path, old[:40])
    return data

def save(path, data):
    path = path.split("?")[0]
    data = patch(path, data)
    p = os.path.join(OUT, path)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, "wb") as f:
        f.write(data)

def local_refs(html):
    out = set()
    for m in re.finditer(r'(?:src|href)="([^"\']+)"', html):
        u = m.group(1)
        if u.startswith(("http:", "https:", "#", "mailto:", "data:", "javascript:")) or "' +" in u:
            continue
        u = u.split("#")[0].lstrip("/")
        if u and "." in os.path.basename(u.split("?")[0]):
            out.add(u)   # ?v= は 残す (Cloudflare の 古い キャッシュを さける)。しまう ときに 外す
    return out

def main():
    done, todo = set(), list(PAGES)
    while todo:
        p = todo.pop()
        if p in done:
            continue
        done.add(p)
        try:
            data = get(p)
        except Exception as e:
            print("skip", p, e, file=sys.stderr)
            continue
        save(p, data)
        if p.split("?")[0].endswith((".html", ".css")):
            text = data.decode("utf-8", "replace")
            for r in local_refs(text):
                if r not in done:
                    todo.append(r)
            if p.split("?")[0].endswith(".css"):
                for m in re.finditer(r'url\(["\']?([^"\')]+)', text):
                    u = m.group(1).split("?")[0].lstrip("/")
                    if not u.startswith(("data:", "http")):
                        todo.append(u)
    lst = json.loads(get("list.json"))
    save("list.json", json.dumps(lst, ensure_ascii=False).encode())
    html = lst.get("html", "")
    n = 0
    for rom in set(re.findall(r'data-rom="(own/[^"]+)"', html)):
        save("roms/" + rom, get("roms/" + rom)); n += 1
    for th in set(re.findall(r'<img src="(thumb/[^"]+)"', html)):
        try:
            save(th, get(th))
        except Exception as e:
            print("skip", th, e, file=sys.stderr)
    print(f"pages+assets {len(done)}, own roms {n} -> {OUT}")

if __name__ == "__main__":
    main()
