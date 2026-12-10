# クイックトンネル起動・更新手順

GitHub Pages の公開ページ（`talk.html`）からローカル Dify へ接続したいときの手順です。  
※ 自分のPCだけで開発・テストするときは、この手順は不要です（ローカルの `talk.html` をそのまま開けば自動でローカル Dify へ直結します）。

---

## 1. ローカル Dify を起動する

Docker 等でローカル Dify が起動していることを確認する（例：`http://localhost:80`）。

---

## 2. クイックトンネルを起動して URL をコピーする

PowerShell 等で以下を実行し、表示された `[https://xxxx.trycloudflare.com](https://xxxx.trycloudflare.com)` をコピーする。

```powershell
cloudflared tunnel --url http://localhost:80
```

> **注意**
> - このウィンドウを閉じたり、PCがスリープ・再起動したりすると URL が無効になります。セッション中は開いたままにしておきます。
> - Dify のポート番号が `80` 以外の場合は、環境に合わせて変更してください。

---

## 3. Cloudflare Worker の接続先 URL を更新する

`worker` フォルダへ移動し、`DIFY_API_BASE_URL` に新しいトンネル URL を登録する。

```powershell
cd D:\ham_dev\hamap\worker
npx wrangler secret put DIFY_API_BASE_URL
```

プロンプトが出たら、手順2でコピーした `[https://xxxx.trycloudflare.com](https://xxxx.trycloudflare.com)`（Worker 側の仕様で `/v1` が必要な場合は末尾に `/v1` を付けたURL）を貼り付けて Enter を押す。

---

## 4. 動作確認

1. GitHub Pages の公開ページ（`talk.html`）を開く。
2. メッセージを送信し、ローカル Dify からの返答が画面に表示されることを確認する。
