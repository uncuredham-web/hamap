# はまっぷ（hamap）

SW2.5 シティアドベンチャー向け 相棒AI／欠席PC代理NPC Webアプリ。
ココフォリアと併用し、キャラクターシートタブを持たない **「会話」** と **「あらすじ」** の2画面構成で運用します。

## 起動URL例
- 相棒A（レオン）: `index.html?char=aibo_a`
- 相棒B（フィオ）: `index.html?char=aibo_b`
- 欠席PC代理NPC: `index.html?char=proxy_pc1`

## 構成
- `index.html` / `style.css` / `app.js` : フロントエンド画面
- `gas/` : スプレッドシート連携用 Google Apps Script 控え
- `dify/` : チャットフロー／プロンプト控え