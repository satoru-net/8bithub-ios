# 8BIT-HUB for iPhone / iPad

8BIT-HUB (https://8bit-hub.satoru.net) の iOS アプリ。サイトの 静的な ファイルと 自作の ゲームを アプリに 入れ、WKWebView で `app://hub/` として ひらく。

- `scripts/mirror_site.py` … サイトを `EightBitHub/Site/` へ 写す (ほかの 人の ROM は 入れない)
- `scripts/build_sim.sh` … シミュレータ用 ビルド (`scripts/gen_xcodeproj.py` で プロジェクトを 作る)
- `.github/workflows/ios.yml` … push で 確かめビルド、タグ `ios-*` か 手動 (upload) で TestFlight へ
