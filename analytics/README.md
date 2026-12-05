# 利用集計・改善フォームの運用

GitHub Pagesから書き込み用RPCに接続します。公開サイトには利用集計や意見を読み出すAPIを設けていません。運営者は専用SupabaseプロジェクトのSQL Editorから集計と意見を確認します。プロジェクトのメンバー権限を確認し、運営者以外にデータ閲覧権限を付けません。

1. 専用プロジェクトを作り、プロジェクトのメンバー、二段階認証、保存リージョンと接続ログの扱いを確認します。
2. SQL Editorで `supabase.sql` を実行します。Cronを有効にし、`retention.sql` を実行します。利用集計は90日、改善意見は180日で削除します。利用中に個人情報を含む意見が届いた場合は必要に応じて手動で削除します。
3. 公開してよい問い合わせ先と、プロジェクトURL、`sb_publishable_` から始まる公開キーを `docs/feedback-config.mjs` に設定します。サービスロールキー、管理者のパスワードはここに置きません。
4. テスト意見を送信し、管理者は `admin.sql` で閲覧できることを確認します。第三者用の公開キーではテーブルを読み取れないこと、未同意では集計通信が発生しないことも確認します。公開前にテスト意見を削除します。

集計は回数で、人数やユーザーの行動履歴を測るものではありません。アプリの保存項目は日付、言語、画面幅の区分、許可したSNSの流入区分と操作別の総数です。氏名、メール、IPアドレス、積立額や試算結果を記録する設計ではありません。ホスティング側で保持する接続ログは、提供元の条件に従います。改善フォームは利用集計への同意とは独立した機能です。

共有例は英語版のURL末尾に `?utm_source=x`、`?utm_source=instagram`、`?utm_source=youtube`、`?utm_source=tiktok` のいずれかを付けます。同意したアクセスだけに流入区分が付きます。

- [Supabaseのキーの扱い](https://supabase.com/docs/guides/api/api-keys)
- [Supabase Cron](https://supabase.com/docs/guides/cron)
- [個人情報保護委員会ガイドライン](https://www.ppc.go.jp/personalinfo/legal/guidelines_tsusoku/)
