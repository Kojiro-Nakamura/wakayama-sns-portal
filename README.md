# わかやま議員・首長SNSタイムライン（Wakayama Civic Feed）

和歌山県知事（1名）・和歌山県議会議員（42名）・県内30市町村長（30名）の**全73名**を対象に、Instagram・Facebook・X・YouTube・公式サイトの日々の発信を一覧で閲覧・検索できる地域特化型Webアプリです。

## 主な機能

- **最新タイムライン (`/`)**: 役職・エリア（紀北/紀中/紀南）・会派・SNS種別・キーワード・ハッシュタグで横断絞り込み、ブックマーク、投稿詳細モーダル表示
- **全73名 議員・首長名簿**: 知事1名・県議42名・県内30市町村長の最新実名マスターデータを搭載。各人の公式Web/SNSリンク・RSS連携状況・投稿一覧へすぐアクセス可能
- **エリア別ビュー**: 紀北・紀中・紀南エリア別に自治体首長数・県議数・最新発信を俯瞰
- **管理・データ収集コンソール (`/admin`・管理者認証必須)**:
  - **Instagram / Facebook 投稿の手動ピックアップ登録・削除**
  - **全73名分の公式SNS URL & 自動収集用RSSフィードURLの編集**
  - **RSS一括同期実行 (`POST /api/sync`)** とフィード別ステータス確認

## セキュリティ設計

- **管理者認証（Fail-Closed）**: `/admin` および全書き込みAPI（`POST/DELETE /api/posts`, `PATCH /api/officials/[id]`, `POST /api/sync`）は HMAC-SHA256 署名付き HttpOnly Cookie セッション認証を必須化。`ADMIN_PASSWORD` 未設定時は管理操作を自動無効化します。
- **SSRF対策**: RSS URL登録時および取得時に、`http:`/`https:` スキーム検証・DNS解決後のプライベートIP/ループバック/クラウドメタデータIP遮断・リダイレクト毎ホップ検証・2MBサイズ上限・10秒タイムアウトを強制します。
- **XSS / CSRF / ブルートフォース対策**: 全URLのスキーム検証（API＋フロントエンド多層防御）、`Origin` 一致検証、ログインおよび同期APIのレート制限、HTTPセキュリティヘッダー（CSP / `X-Frame-Options` / `X-Content-Type-Options` / `Referrer-Policy` / HSTS）を実装しています。

## ローカル起動方法

1. 環境変数を設定します（`.env.example` をコピー）：

```bash
cp .env.example .env.local
# .env.local の ADMIN_PASSWORD（8文字以上）と SESSION_SECRET を設定
```

2. 依存関係をインストールして起動します：

```bash
npm install
npm run dev
```

ブラウザで `http://localhost:3000`（管理画面は `http://localhost:3000/admin`）を開きます。

## Instagram / Facebook / YouTube の自動収集設定

1. `/admin` に管理者パスワードでログインし、「議員・首長のSNS & RSS設定」タブで対象議員・首長を選択します。
2. 以下のRSS URLを登録して保存します。
   - **YouTube**: `https://www.youtube.com/feeds/videos.xml?channel_id=UC...`
   - **公式サイト・ブログ**: 自治体や議員サイトの RSS / Atom URL
   - **Instagram / Facebook / X**: RSS.app や FetchRSS などのRSS変換サービスで発行したRSS URL
3. 定期自動実行する場合は、`CRON_SECRET` を環境変数に設定し、GitHub Actions / Vercel Cron 等から `Authorization: Bearer <CRON_SECRET>` を付けて `POST /api/sync` を呼び出します。

## データ構造

- `data/officials.json`: 全73名の議員・首長マスターデータ（SNSリンク・RSSフィード設定を含む）
- `data/posts.json`: RSS自動収集および手動登録された投稿データ
- 将来的に Vercel などのサーバーレス環境へ本格運用する際は、`src/lib/store.ts` の読み書き先を Supabase / PostgreSQL / Cloudflare D1 へ差し替えるだけで移行できます。
