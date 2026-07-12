# コードレビュー（2026-07-12）

対象: リポジトリ全体（`src/` 配下 + 設定ファイル）
観点: フォルダ構成 / ファイル名 / 関数名 / 可読性・保守性 / テスト容易性 / Next.js・React のベストプラクティス / その他（セキュリティ・依存関係）

重要度の目安:

- **High**: バグ・セキュリティ・データ損失につながる、または早めに直さないと修正コストが膨らむもの
- **Medium**: 保守性・可読性に効くもの。次のリファクタ機会に対応推奨
- **Low**: 好みの範囲・小さな改善

---

## 良い点

- **zod による外部 API レスポンスの実行時検証**（`src/types/index.ts`）。Twitch API の型を信用せず境界で parse しており、`FollowsResponseSchema.parse()` / `UsersResponseSchema.parse()`（`src/app/api/twitch/route.ts:124,139`）と一貫して使えている
- **`@tsconfig/strictest` の採用**（`tsconfig.json`）。個人プロジェクトでここまで厳しくしているのは好印象
- **`Suspense` + スケルトン UI**（`src/app/page.tsx:9`、`CardSkeleton.tsx`）。App Router のストリーミングを正しく活かせている
- **意図を説明するコメント**が多い（例: `route.ts:37-38` の cookie 名が環境でずれる理由）。「何をしているか」ではなく「なぜか」を書けている
- **アクセストークンをクライアントに出さない**という方針自体は正しい（実現方法には改善余地あり、後述）
- husky + lint-staged + Prettier + ESLint + Stylelint と、品質ゲートの土台が揃っている

---

## 1. フォルダ構成

### 1-1. `components/` がフラットで役割が混在している【Medium】

`src/components/` 直下に性質の異なるコンポーネントが同居している:

- 認証系: `SignIn.tsx` / `SignOut.tsx` / `AutoRefreshSession.tsx` / `ConfirmLogin.tsx`
- レイアウト系: `Header.tsx` / `ModeToggle.tsx` / `Theme-provider.tsx`
- 機能（フォロー一覧）系: `GetFollows.tsx` / `ShowFollowChannel.tsx` / `CardSkeleton.tsx`
- ログインページ専用: `SampleImg.tsx`
- shadcn/ui: `ui/`

今の規模なら破綻しないが、増えると「どこに何があるか」が分からなくなる。改善案:

```
src/
  components/
    ui/            # shadcn（現状のまま）
    layout/        # Header, ModeToggle, ThemeProvider
    auth/          # SignIn, SignOut, AutoRefreshSession
  features/
    follows/       # GetFollows, ShowFollowChannel, CardSkeleton
  app/
    (auth)/login/
      _components/ # SampleImg などログインページ専用のもの
```

特定ページでしか使わないコンポーネント（`SampleImg`）は App Router のプライベートフォルダ（`_components`）でページ側にコロケーションするのが Next.js 流。

### 1-2. データ取得ロジックがコンポーネントに埋まっている【Medium】

`GetFollows.tsx` が「cookie の組み立て → fetch → zod parse → 表示コンポーネントへ受け渡し」を全部担っている。データ取得は `src/lib/twitch.ts` のようなサービス層に切り出し、コンポーネントは呼ぶだけにすると、責務が明確になりテストもしやすくなる（§5・§6 で詳述）。

### 1-3. その他

- `docs/` フォルダは本レビューで新設。今後の設計メモ・ADR の置き場として活用できる

---

## 2. ファイル名

### 2-1. 命名規則の不統一【Medium】

- `Theme-provider.tsx`（`src/components/Theme-provider.tsx`）だけ PascalCase と kebab-case が混ざった変則的な名前。他は `Header.tsx` のような PascalCase、`ui/` 配下は shadcn 標準の kebab-case。**「自作コンポーネントは PascalCase、shadcn 生成物は kebab-case」のようにルールを決めて統一**する。ここでは `ThemeProvider.tsx` へのリネームを推奨
- `SampleImg.tsx` → 省略形より `SampleImage.tsx` が読みやすい

### 2-2. `types/index.ts` の中身は Twitch 専用【Low】

`src/types/index.ts` にあるのはすべて Twitch API のスキーマ。`types/twitch.ts` として名前でスコープを示した方が、将来他のドメインの型が増えたときに混ざらない。

### 2-3. 未使用ファイル（削除推奨）【High】

- **`src/constants/sortingOption.ts`**: どこからも import されていない。しかも中身は「商品一覧」「価格が高い順」「平均評価」と、**別プロジェクト（EC サイト？）の学習用コードがそのまま残っている**。このアプリと無関係なので削除する
- **`src/components/ConfirmLogin.tsx`**: どこからも import されていないデバッグ用コンポーネント。しかも `<pre>{JSON.stringify(session, null, 2)}</pre>`（`ConfirmLogin.tsx:14`）で**セッション情報を画面にそのままダンプする**内容なので、誤って使われる前に削除する
- コメントアウトの死にコード: `src/middleware.ts:1`、`src/app/api/twitch/route.ts:96`、`src/components/Icon.tsx:13`、`src/config/index.ts:5-9`。git に履歴が残るので消してよい

### 2-4. プロジェクトのメタ情報がテンプレートのまま【Low】

- `package.json` の `"name": "nextjs_todo"` — TODO アプリのテンプレート流用の痕跡。`twitch-sort-follow` に変更する
- `README.md` が create-next-app のボイラープレートのまま。アプリの概要・必要な環境変数（`AUTH_TWITCH_ID` / `AUTH_TWITCH_SECRET` / `NEXTAUTH_SECRET` / `API_URL`）・セットアップ手順を書くと、未来の自分が助かる

---

## 3. 関数名

### 3-1. `GetFollows` — コンポーネント名が動詞【Medium】

`src/components/GetFollows.tsx:9`。React コンポーネントは「画面に何が出るか」を表す名詞にするのが慣例（動詞始まりだと hooks や関数と紛らわしい）。データ取得を含む Server Component なら `FollowedChannels` や `FollowedChannelList` が適切。

### 3-2. `handleOnChange` と引数 `e`【Low】

`src/components/ShowFollowChannel.tsx:47`。`handle` + `on` は冗長（どちらかでよい）。さらに引数名が `e` だが、中身はイベントオブジェクトではなく Select の値（`SortKey`）なので誤解を招く:

```tsx
// Before
const handleOnChange = (e: SortKey) => { ... };

// After
const handleSortChange = (sortKey: SortKey) => { ... };
```

### 3-3. `twitchError` — 値に見える関数名【Low】

`src/app/api/twitch/route.ts:9`。名詞なのでエラーオブジェクトの変数に見える。`createTwitchErrorResponse` のように動詞始まりにするとレスポンスを生成する関数だと分かる。同様に `getCompare`（`ShowFollowChannel.tsx:31`）は比較「関数」を返すので `getComparator` の方が正確。

### 3-4. SortKey の typo と昇順・降順の逆転【Medium】

`src/components/ShowFollowChannel.tsx:21`:

- typo: `followd_desc` / `followd_asc` → `followed_desc` / `followed_asc`
- **意味の逆転**: `name_desc`（ラベル「アルファベット順」）が `collator.compare(a, b)` = **昇順**、`name_asc`（「アルファベット逆順」）が **降順** になっている（`ShowFollowChannel.tsx:39-43`）。表示上はラベルと動作が一致しているため実害はまだ無いが、キー名を信じてコードを触ると必ずバグる。`name_asc` = 昇順、`name_desc` = 降順に修正する

---

## 4. 可読性・保守性

### 4-1. トークンリフレッシュ処理の重複と「書き戻されないトークン」【High】

リフレッシュロジックが 2 か所にある:

1. `src/auth.ts:22-71`（jwt callback — セッション更新時に走り、結果は JWT cookie に**永続化される**）
2. `src/app/api/twitch/route.ts:60-78, 103-112`（Route Handler — `getToken()` は読み取り専用なので、リフレッシュ結果は**どこにも保存されず捨てられる**）

これは重複以上の問題を含む。**Twitch の OAuth はリフレッシュトークンをローテーションする**（リフレッシュ実行時に新しい refresh_token が発行され、`route.ts:71-73` でも受け取っている）。Route Handler 側でリフレッシュすると:

- 新しい refresh_token は cookie に書き戻せないので破棄される
- cookie には古い refresh_token が残り続ける
- 次に jwt callback がその古いトークンでリフレッシュを試みると失敗し得る → `RefreshFailed` → `AutoRefreshSession` が強制サインアウト

つまり「たまに勝手にログアウトされる」系の再現困難なバグの温床になる。

**改善案**: リフレッシュの責務を jwt callback（`auth.ts`）に一本化する。Route Handler では `getToken()` で取ったトークンをそのまま使い、401 が返ったら 401 をそのまま返す（`AutoRefreshSession` の `update()` がセッションを更新すれば次のリクエストは成功する）。§6-1 の構成変更（Route Handler 廃止）を採るなら、この問題は構造ごと消える。

### 4-2. デバッグ情報がクライアントに漏れる【High】

- `src/app/api/twitch/route.ts:114-121`: エラー時に `debug`（トークンの有効期限、refresh_token の有無、cookie 名）と Twitch API の生レスポンス body をそのまま JSON で返している
- `route.ts:75-76, 163-164`: 例外メッセージ（リフレッシュ失敗時は Twitch のエラー JSON 全文になる）をクライアントに返している

攻撃に直結する情報ではないが、内部状態をクライアントに見せる必要はない。サーバー側で `console.error` に出し、クライアントには `{ ok: false, error: 'unauthorized' }` 程度の定型メッセージだけ返す。

### 4-3. lint の対象が `src/app/**` のみ【High】

`package.json:9-11, 65-76`。`lint:es` / `lint:style` / lint-staged のすべてが `src/app/**` しか見ていないため、**`src/components/`・`src/lib/`・`src/auth.ts` などプロジェクトの大半が lint もフォーマットもされていない**。せっかくの husky + lint-staged が機能していない状態。`'src/**/*.{js,jsx,ts,tsx}'` に広げる。

### 4-4. 環境変数アクセスの散在と `!` の乱用【Medium】

`process.env['AUTH_TWITCH_ID']!`（`route.ts:21`、`refreshToken.ts:13-14`）、`process.env['NEXTAUTH_SECRET']!`（`route.ts:41`）と非 null アサーションが散在している。環境変数の設定漏れが「起動時」ではなく「その API を叩いた瞬間」に、分かりにくい形で発覚する。

特に `src/constants/index.ts:3` は矛盾した書き方:

```ts
export const API_BASE_URL = process.env['API_URL']! || 'http://localhost:3000';
```

`!`（undefined ではないと断言）と `||`（undefined ならフォールバック）が同居していて、`!` が無意味。

**改善案**: `src/config/env.ts` を作り、zod で起動時に一括検証する:

```ts
import { z } from 'zod';

export const env = z
  .object({
    AUTH_TWITCH_ID: z.string().min(1),
    AUTH_TWITCH_SECRET: z.string().min(1),
    NEXTAUTH_SECRET: z.string().min(1),
    API_URL: z.string().url().default('http://localhost:3000'),
  })
  .parse(process.env);
```

以降は `env.AUTH_TWITCH_ID` で型安全にアクセスでき、`!` が全廃できる。

### 4-5. `refreshToken.ts` だけ zod 検証がない【Medium】

`src/lib/refreshToken.ts:21-25` は `as` キャストで型を付けている。他の外部 API 境界は zod で検証しているのに、ここだけ Twitch のレスポンスを無検証で信用している。`RefreshTokenResponseSchema` を `types/` に足して `parse` する。

### 4-6. ページネーション未実装 — 100 件超のフォローが表示されない【High】

- `GetFollows.tsx:22` で `first=100` 固定。Twitch API の `first` は最大 100 なので、**101 件以上フォローしているユーザーには一部しか表示されない**（このアプリの主目的「フォロー一覧のソート」に対して致命的）
- `after` prop（`GetFollows.tsx:9`）と Route Handler 側の `after` 対応（`route.ts:93,99`）は用意されているが、呼び出し側（`page.tsx:10`）は常に `after=""` で、cursor を辿る処理がどこにもない

**改善案**: サーバー側で `pagination.cursor` が尽きるまでループして全件取得してから返す。フォロー数は多くても数百件程度なので、クライアント側の無限スクロールより全件取得 + クライアントソートの方がこのアプリの UX に合う。

### 4-7. `error.tsx` がない【Medium】

`GetFollows.tsx:35` は失敗時に `throw new Error(JSON.stringify(raw))` するが、`app/error.tsx` が存在しないため Next.js のデフォルトエラー画面（本番では無情報の 500 画面）になる。`app/error.tsx` を追加し、「再読み込み」ボタンや再ログイン導線を出す。エラーメッセージも JSON 文字列の丸投げではなく、意味のあるメッセージにする。

### 4-8. 細かい点【Low】

- `route.ts:31-35`: cookie 名の判定がネストした三項演算子で読みにくい。Auth.js の `getToken` には `secureCookie` オプションがあるので `secureCookie: process.env.NODE_ENV === 'production'` で置き換えられる（§6-6）
- `route.ts:116`: `token.twitchRefreshToken != null ? true : false` → `token.twitchRefreshToken != null` だけでよい
- `auth.ts:57,74-75`: `token['twitchRefreshToken']` とブラケット記法とドット記法が混在。型定義（`next-auth.d.ts`）があるのでドット記法に統一
- `GetFollows.tsx:14`: `join` の説明コメント + Qiita リンクは標準メソッドの説明なので不要（学習メモは docs やコミットメッセージへ）
- `AutoRefreshSession.tsx:14`: `5 * TOKEN_REFRESH_BUFFER_MS` — 「リフレッシュ猶予」の定数を「更新間隔」の計算に流用していて意図が読めない。`SESSION_REFRESH_INTERVAL_MS = 5 * 60 * 1000` を別に定義する
- `route.ts:58` の `60_000` はまさに `TOKEN_REFRESH_BUFFER_MS` と同じ値のハードコード。定数を使う

---

## 5. テスト容易性（将来のテスト導入を見据えて）

現状テストはないが、「テストを書きにくくしている構造」がいくつかあるので、テスト導入前に以下の抽出をしておくと導入コストが大きく下がる。

### 5-1. 純粋ロジックをコンポーネント・ハンドラから抽出する【Medium】

テストの費用対効果が高い順に:

1. **ソート比較関数**（`ShowFollowChannel.tsx:31-45`）→ `src/lib/sort.ts` へ。`getComparator(sortKey)` を純粋関数として export すれば、コンポーネントを描画せずに「`followed_desc` で新しい順になるか」「日本語ログイン名の Collator 比較」などを単体テストできる。§3-4 の昇順・降順逆転は、まさにテストがあれば防げた類のバグ
2. **トークン期限判定**（`auth.ts:41-47`、`route.ts:58`）→ `isTokenExpired(expiresAt: number | undefined, now: number): boolean` のように **`now` を引数で受け取る**純粋関数へ。`Date.now()` を内部で呼ぶと時刻依存テストが書けない
3. **Twitch API レスポンスの整形**（`route.ts:144-159` の follows × users の突き合わせ）→ `mergeFollowsWithUsers(follows, users)` として抽出。Map 突き合わせ・ユーザー欠落時の除外はテストしたいロジック

### 5-2. Route Handler を薄くする【Medium】

`route.ts` の `GET` は認証・リフレッシュ・2 回の API 呼び出し・整形をすべて 1 関数で行う約 140 行の関数。`src/lib/twitch.ts` に `fetchFollowedChannels(accessToken, userId)` を切り出し、ハンドラは「トークン取得 → 呼ぶ → エラーを HTTP に変換」だけにする。fetch のモックだけでロジックをテストできるようになる。

### 5-3. HTTP 自己呼び出しの排除【Medium】

`GetFollows` → 自アプリの Route Handler という HTTP ホップ（§6-1）は、テスト時に「サーバーを起動して cookie を偽造する」必要を生む。直接関数呼び出しにすれば `auth()` のモックだけで済む。

### 5-4. 推奨ツールと導入順序

1. **Vitest**（`vitest` + `@vitejs/plugin-react`）: まず §5-1 の純粋関数から。設定が軽く TypeScript がそのまま動く
2. **React Testing Library**: `ShowFollowChannel` の「選択 → 並び順が変わる」インタラクションテスト
3. **Playwright**（必要になったら）: ログイン〜一覧表示の E2E。Twitch OAuth はモックが必要なので優先度は低くてよい

`package.json` に `"test": "vitest"` を追加し、lint-staged と同様に pre-push などで回すと良い。

---

## 6. Next.js / React ベストプラクティス

### 6-1. Server Component から自アプリの Route Handler を fetch している【High】

`GetFollows.tsx:11-28` は Server Component でありながら、cookie を手動で文字列に組み立てて自分自身の `/api/twitch` へ HTTP リクエストしている。これは Next.js 公式ドキュメントが明示的に非推奨とするパターンで、実際にコード内のコメント（`route.ts:31,37` の cookie 名ずれ問題）として苦労の跡が出ている。問題点:

- 余計な HTTP ラウンドトリップ（サーバー → 自分自身）
- cookie の手動転送という壊れやすい実装（本番/ローカルで cookie 名が変わる問題は、この構成を選んだことで生まれた）
- `API_BASE_URL` という本来不要な環境変数への依存

**改善案**: Twitch API 呼び出しを `src/lib/twitch.ts` の通常の関数にし、Server Component から直接呼ぶ:

```tsx
// GetFollows.tsx（改善後のイメージ）
export async function FollowedChannels() {
  const session = await auth(); // cookie 転送不要
  const channels = await fetchFollowedChannels(session);
  return <ShowFollowChannel initialData={channels} />;
}
```

「トークンをフロントに出したくない」（`route.ts:27` のコメント）という目的は、Server Component も サーバーで実行されるためこの構成でも完全に満たされる。Route Handler は「クライアントから追加フェッチが必要になったとき」に初めて用意すればよい。§4-1 のトークン書き戻し問題も、`auth()` 経由に一本化されることで解消する。

### 6-2. `<AutoRefreshSession />` が `<html>` 直下にある【Medium】

`src/app/layout.tsx:31-33` で `<AutoRefreshSession />` が `<html>` と `<body>` の間に置かれている。`<html>` の直接の子に置けるのは `<head>` と `<body>` だけで、不正な HTML 構造（現状は `null` を返すため画面上は動いているが、hydration の不整合要因になり得る）。`<body>` 内、`ThemeProvider` の中などへ移動する。あわせて `SessionProvider` が `<html>` の外側を包んでいるのも動作はするが非慣例的で、`<body>` 内で `children` を包む形が Auth.js の標準構成。

### 6-3. ソート状態は URL（searchParams）に持たせる【Medium】

`ShowFollowChannel.tsx:19` に `// TODO: URLパラメータでやる方法も考える` とある通り、App Router では `?sort=followed_desc` のように URL に持たせるのが推奨パターン。利点: リロード・共有で状態が保たれる、ブラウザバックが効く、将来サーバーソートに切り替え可能。

また現状の実装は `useState(initialData)` で **props を state の初期値にコピー**しており（`ShowFollowChannel.tsx:29`)、`initialData` が変わっても表示が更新されない React のアンチパターン。sortKey だけを state（または searchParams）に持ち、表示リストは `useMemo(() => initialData.toSorted(getComparator(sortKey)), [initialData, sortKey])` で導出すると、状態の二重管理がなくなる。

### 6-4. 背景画像の `<Image>` は `fill` を使う【Low】

`ShowFollowChannel.tsx:82-88`: カード背景を `width={800} height={800}` + `absolute inset-0 size-full` で実現しているが、親要素いっぱいに敷く画像は `fill` + `sizes` が正しい API。`sizes` がないと不要に大きい画像が配信される:

```tsx
<Image src={channel.offline_image_url} alt="" fill sizes="(max-width: 768px) 100vw, 350px" className="object-cover ..." />
```

なお同 84 行目の `src={channel.offline_image_url ?? ''}` は、直前の `channel.offline_image_url &&` ガードにより `??` が不要（zod スキーマ上も string で nullable ではない）。また背景画像は装飾なので `alt=""` が適切（プロフィール画像側の `alt={channel.login}` は妥当）。

### 6-5. `parseInt` の radix と NaN ガード【Low】

`route.ts:98`: `Math.min(parseInt(first), 100)` — `first=abc` が来ると `NaN` になり `first=NaN` として Twitch に送られる。zod で `searchParams` ごと検証するか、`Number.isNaN` ガードを入れる。

### 6-6. 依存関係の注意点【Medium】

- **`eslint-config-next` が `15.2.4`、`next` が `^16.1.6`**（`package.json:22,48`）とメジャーが不一致。Next.js 16 向けの lint ルールが効いていない可能性がある。合わせて上げる
- **`next-auth` が `5.0.0-beta.25`**。beta 依存なので、安定版リリース時に breaking change を確認して追従する前提でいること。特に `NEXTAUTH_SECRET` は v5 では `AUTH_SECRET` が正式名（現状 `route.ts:41` で明示指定しているため動いているが、v5 の命名に揃えると `getToken` への secret 手渡し自体が不要になる）
- `tailwindcss` v3（devDependencies）と `@tailwindcss/postcss` v4 系が併存している。どちらの系統で運用するか整理を推奨

---

## 対応優先度まとめ

| # | 指摘 | 重要度 | 参照 |
|---|------|--------|------|
| 1 | ページネーション未実装（100 件超が表示されない） | High | §4-6 |
| 2 | Route Handler でのトークンリフレッシュ結果が破棄される | High | §4-1 |
| 3 | Server Component → 自 API の HTTP 自己呼び出し | High | §6-1 |
| 4 | lint 対象が `src/app/**` のみ | High | §4-3 |
| 5 | デバッグ情報のクライアント漏洩 | High | §4-2 |
| 6 | 未使用ファイル削除（`sortingOption.ts` / `ConfirmLogin.tsx`） | High | §2-3 |
| 7 | ソートキーの typo と昇順・降順逆転 | Medium | §3-4 |
| 8 | 環境変数の zod 一括検証 | Medium | §4-4 |
| 9 | ソート状態の URL 化 + state 二重管理解消 | Medium | §6-3 |
| 10 | 純粋ロジック抽出（テスト導入準備） | Medium | §5-1〜5-3 |
| 11 | `AutoRefreshSession` の配置修正 | Medium | §6-2 |
| 12 | `error.tsx` 追加 | Medium | §4-7 |
| 13 | 命名の統一・リネーム各種 | Medium〜Low | §2, §3 |
| 14 | 依存バージョン整理（eslint-config-next / tailwind） | Medium | §6-6 |

※ #2 と #3 は §6-1 の構成変更（Route Handler 廃止・サービス層直接呼び出し）を採用すると同時に解消される。まず #1〜#3 を `src/lib/twitch.ts` への抽出とセットで行うのが効率的。
