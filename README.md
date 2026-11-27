# tool-portal

芝管理ツールを集約するポータルサイト（Cloudflare Pages + Functions）。

**現在のバージョン: v1.10.1**

## 本番 URL

| URL | 内容 |
|-----|------|
| https://www.turf-tools.jp/portal/ | 芝しごとポータル TOP（本番） |
| https://www.turf-tools.jp/portal/spray/ | ピンポイント天気で芝しごと（本番） |
| https://www.turf-tools.jp/portal/rac/ | 楽RAC農薬ローテ（本番） |
| https://www.turf-tools.jp/portal/risk/ | 病害リスク予報（本番） |
| https://www.turf-tools.jp/portal/turfpool/ | 芝しごと・ターフプール（本番） |
| https://www.turf-tools.jp/aihelpdesk/ | 芝しごと・AI相談室（別 Worker・同一ホスト） |
| https://tool-portal-9y2.pages.dev/portal/ | Pages 直接 URL（検証・フォールバック用） |

> `tool-portal-9y2` の `-9y2` は Cloudflare が付与した一意サフィックスで削除できません。  
> `tool-portal.pages.dev` は別プロジェクトの URL なので使用しないでください。

Wix ホームページ（https://www.turf-tools.jp/）は DNS 経由で従来どおり表示されます。Worker が介入するのは `/portal/*` のみです。

## URL 構成

| パス | 内容 |
|------|------|
| `/portal/` | 芝しごとポータル TOP |
| `/portal/spray/` | ピンポイント天気で芝しごと |
| `/portal/rac/` | 楽RAC農薬ローテ（D1 農薬検索 API・案A UI） |
| `/portal/api/pesticides/*` | 農薬検索 API（presets / search / 詳細 / ローテ） |
| `/portal/risk/` | 病害リスク予報（Leaflet 地図・最大4施設） |
| `/portal/diagnosis/` | 病害画像診断AI（ONNX Runtime Web・端末内推論） |
| `/portal/turfpool/` | 芝しごと・ターフプール（5地点撮影・3Dプールビュー・手動ビルド配置） |
| `/portal/api/risk-map` | 病害リスク一括取得 API（地図用） |
| `/portal/api/dashboard` | ポータル TOP 用まとめ取得 API |
| `/portal/api/weather` | 天気予報 API（単体・デバッグ用） |
| `/portal/api/disease-risk` | 病害リスク API（単体・デバッグ用） |
| `/portal/api/growth-potential` | Growth Potential API（単体・デバッグ用） |
| `/portal/api/cbi` | ベント炭素収支（CBI）・体力指数 API（単体・デバッグ用） |
| `/portal/api/google-config` | 芝しごとノート用 Google OAuth クライアント ID 取得 |
| `/portal/api/gdd` | 積算温度（GDD）API |
| `/portal/api/chat` | ローカル用。本番ブラウザは `/aihelpdesk/api/chat` を直接呼ぶ |
| `/portal/api/news` | 芝しごとニュース API（PR TIMES・日本ゴルフ場経営者協会・Google ニュース。D1 に保存） |
| `/portal/api/geocode` | 逆ジオコーディング API |
| `/portal/spray/api/forecast` | 散布予報 API |

## ポータル TOP 機能

`/portal/` では以下を表示します。

### レイアウト

```
[[施設名](地名)] [芝しごと PNG ロゴ]          [⚙ 設定]
[スポーツターフ管理を、もっとシンプルに。 ℹ]
[無料・会員登録不要ですぐ使える（緑）]
[AI質問箱（入力欄・注意4カ条・右端に Gemma 4 26B）]  「AI相談室」→ /aihelpdesk/
[48h 天気予報ウィジェット]  「もっと詳しく」→ /portal/spray/
┌─────────────────┬─────────────────┐
│ 芝しごとニュース │ 施設の評判       │
└─────────────────┴─────────────────┘
┌─────────────────┬─────────────────┐
│ 病害リスク予測   │ ベント炭素収支   │
│                 │ ・体力指数       │
└─────────────────┴─────────────────┘
┌─────────────────┬─────────────────┐
│ PGR適時          │ 発芽予測         │
└─────────────────┴─────────────────┘
┌─────────────────┬─────────────────┐
│ 成長能(Growth   │ 芝生向け農薬検索 │
│  Potential)     │ → /portal/rac/  │
└─────────────────┴─────────────────┘
┌───────────────────────────────────┐
│ 芝しごとノート（Google連携・全幅） │
└───────────────────────────────────┘
[芝しごとシリーズ（2列カードグリッド）]
[PR | ブログ | YouTube バナー（3列）]
[フッター: 気象クレジット / グロウアンドプログレス / v1.10.1]
```

| 機能 | 説明 |
|------|------|
| タイトル | `[施設名](地名)` + **芝しごと PNG ロゴ**（横並び・中央寄せ）。地名は逆ジオコーディング（Nominatim）で取得し Cookie に保存 |
| ブランドメッセージ | ロゴ下に「スポーツターフ管理を、もっとシンプルに。」、2行目に緑色で「無料・会員登録不要ですぐ使える」。1行目右の **ℹ** で「芝しごとについて／設定情報とCookieについて／無料サービスの継続について」を表示（PC: ホバー、スマホ: タップ。狭い画面では画面中央に固定し、長い場合はスクロール）。その下に **公式解説**・ **🆕 新しい解説**（ブログ）・ **▶ 解説動画**（YouTube）リンク |
| タイトルアニメ | PNG ロゴにきらんと光る CSS アニメーション（`prefers-reduced-motion` 時は停止） |
| 設定 | 施設名・緯度経度・芝種・AI回答モードなど（Cookie `portalSettings` に保存） |
| AI質問箱 | タイトル下の入力欄から Gemma 4 による芝管理 Q&A（本番は同一オリジンの `/aihelpdesk/api/chat`、SSE で逐次表示）。書き終わった回答の右下に **▶ 再生** と **声：名前**（この端末の日本語の声。相談室と共用）。入力欄上右に **AI相談室**（`/aihelpdesk/`）。**資料フォルダ**（相談室と同じ。OCR 結果は `OCR_*.md` としてフォルダ内に保存）。入力欄下左に注意、右端に **AIモデル: Gemma 4 26B** |
| 天気予報 | 48h 横スクロールウィジェット。平均湿度と時間ごとの相対湿度は出さない（病害リスクの計算には湿度を使う）。日サマリーに散布判定アイコン（`/portal/spray-status/`）と「散布推奨／散布注意／散布危険」を表示（6:00–18:00 の時間別判定を集計）。「もっと詳しく」から `/portal/spray/` へ（予報データはキャッシュ利用） |
| 芝しごとニュース | 天気予報の下、左。タブはすべて／機器・DX／業界・経営／一般ニュース。当日は最大4件、それ以外は「最近」。PC はホバー、スマホは1回目のタップで要約、もう一度で元記事 |
| 施設の評判 | 天気予報の下、右。設定の施設名で X・Instagram・YouTube を新しいタブで検索。略称は追加でき、ページを開いている間だけ有効。施設名が空なら案内だけ出す |
| 病害リスク予測 | 翌日・明後日 朝6:00 時点の5病害リスク（%）。各病害名横に「判定ロジック」モーダル。パネル内右上に **他地域を見る** → `/portal/risk/` |
| ベント炭素収支（CBI） | 1パネルに炭素収支予測（明日/明後日）と体力指数（過去7日）を統合。**炭素収支とは**（ブログ）リンク・導入文・各項目の **判定ロジック** モーダル。予測セルは色・星・CBI 数値のみのコンパクト表示（行ラベル **炭素収支(CBI)**） |
| 芝しごとノート | 成長能と農薬検索の下に全幅。**Googleで連携** した利用者のみ、マイドライブに `{施設名}作業履歴` スプレッドシート（日付・エリア・メモ）を保存。エリア・メモはマイクで音声入力可（対応ブラウザは下記） |
| PGR適時 | 散布日からの積算で、リバウンドの目安日を表示。バーの 100% は目標℃。各 PGR 名横の **ℹ** でリバウンド説明（GDD 表）を表示 |
| 発芽予測 | 暖地型・寒地型それぞれ、播種日からの積算で発芽の目安日を表示。バーの 100% はその芝種の目標℃日 |
| 成長能(Growth Potential) | 昨年の月平均気温から算出した GP 曲線（暖地型・寒地型・未指定）。右隣に芝生向け農薬検索パネル |
| 芝生向け農薬検索 | 芝／その他（ゴルフ場樹木など・自由記述）を選び、農薬名・病害虫名で検索して `/portal/rac/` へ遷移（`category` / `crop` / `cropText` / `pesticide` / `target`）。見出し右に **全農薬検索** → `/portal/rac/`。各入力欄にマイク（音声入力。対応ブラウザは下記） |
| 芝しごとシリーズ | 見出し下に「スポーツターフ管理に役立つ無料Webアプリをまとめました。」と **🆓無料・📝会員登録不要・🚀すぐ使える** のバッジ、注記「※一部の試験運用を除き、通常の利用に会員登録は必要ありません。」。その下に外部アプリへのリンクカード（2列）。各カード名横の **ℹ** で説明文を表示（PC: ホバー、スマホ: タップ） |
| 関連バナー | PR・ブログ・YouTube を 3 列 1 行（最大幅 720px）でフッター上に表示 |
| フッター | 気象データクレジット・グロウアンドプログレスリンク・**v1.10.1** |

### 音声入力（マイク）

入力欄横のマイクは Web Speech API（`SpeechRecognition` / `webkitSpeechRecognition`）を使います。**PC または Android の Chrome / Edge** で利用できます。iPhone の Safari など非対応ブラウザでは、マイクは残しつつ、ブロックごとに1行だけ案内を出します。Chrome / Edge ではこの行は出しません。**AI利用時の注意4カ条には含めません。**

文言: `音声入力は PC または Android の Chrome / Edge で使えます`

| 場所 | 案内の出し方 |
|------|----------------|
| ポータル TOP・AI質問箱 | 入力欄の直下に1行 |
| ポータル TOP・芝生向け農薬検索 | 2入力欄まとめて1行（検索ボタンの下） |
| ポータル TOP・芝しごとノート | Google 連携後のフォーム直下に1行（エリア・メモまとめて） |
| 楽RAC（`/portal/rac/`） | 検索行の下に1行 |

実装は `public/portal/voice-input.js`。非対応時にマイクを押すと、入力欄下のステータスにも長い案内を出します。

### PGR適時・発芽予測（積算温度 GDD）

散布日は [agromap](https://github.com/hitoshi4148/agromap) と同じ Cookie 名で保存し、同一ドメイン上で共有可能です。

| Cookie 名 | 用途 |
|-----------|------|
| `agromap_primomax_date` | トリネキサパックエチル（プリモマックス）散布日 |
| `agromap_greenfield_date` | グリーンフィールド散布日 |
| `agromap_warm_seeding_date` | 暖地型芝種の播種日 |
| `agromap_cool_seeding_date` | 寒地型芝種の播種日 |

> 注: 上記 Cookie 名は agromap 側の実装に合わせています。プリモマックスの表記は **トリネキサパックエチル**（プロパミド表記から修正済み）。

PGR適時と発芽予測は別カードです。狭い画面では病害リスク、炭素収支、PGR適時、発芽予測、成長能、芝生向け農薬検索、芝しごとノートの順に縦積みになります。

| 項目 | 基準 |
|------|------|
| 積算 | 昨日までは NASA の日平均、当日から予報の終わりまでは MET Norway の毎時気温を日平均、その先は昨年同日の NASA。基準温度を下回った日は 0 |
| プリモマックス | 基準 0℃、目標 200℃。見出しは「リバウンド予測」 |
| グリーンフィールド | 基準 0℃、目標 300℃。350℃は小さい「効果の弱まり」 |
| 発芽 | 芝種ごとの基準温度と目標℃日（`src/gdd/germination-config.ts`）。暖地型は基準 15℃、寒地型は基準 10℃ |

表示は日付です。例: 「10月27日ごろ」「あと6日」「165 / 200℃（82%）」。0日は「きょう」、1日は「あす」。目標を過ぎると日付とカウントは出さず、PGRは「リバウンドの時期に入っています」、発芽は「発芽の目安に達しています」。バーは 100% のまま、目標の超過だけを小さく示します。散布日・播種日が今日以降なら「散布後に積算を開始します」「播種後に積算を開始します」。180日以内に届かない発芽は「この先180日では届きません」。各カードの注記は「昨日までは実績気温。先は天気予報、予報期間を超える分は昨年同日の気温で積算した目安です。」

API: `/portal/api/gdd?outlook=pgr`（`target`、任意の `secondary`、`base_temp`）。dashboard とは独立して、散布日・播種日ごとに呼び出します。

### 芝しごと・AI質問箱

[turf_advisor](https://github.com/hitoshi4148/turf_advisor) のチャット UI を移植したのがポータルトップの入力欄です。本番の回答は相談室 Worker（Gemma 4）で、同一オリジンの `/aihelpdesk/api/chat` を SSE で逐次表示します。Render の旧 AI質問箱は使いません。

- UI: タイトル下に注意4カ条（ℹ ボタンでホバー/フォーカス表示）・入力欄・マイク（音声入力）・「AIに質問」ボタン。初回送信でチャット欄が縦に展開。音声の対応ブラウザと非対応時の1行案内は「音声入力（マイク）」を参照
- 資料フォルダ: 相談室と同じ `sources.js`。Chrome / Edge でフォルダを指定。抽出／OCR 結果は同じフォルダの `OCR_<元ファイル名>.md` に保存し、再指定時は再利用
- 入力欄下: 左に「個人情報・顧客情報は入力しないでください」、同じ行の右端に「AIモデル: Gemma 4 26B」（幅が足りないときは次行の右寄せ）
- 入力欄上右: **AI相談室**（天気欄の「もっと詳しく」と同じピル型。`/aihelpdesk/` へ）
- 設定: ポータル設定（緯度経度・芝種等）＋ AI回答モード（デフォルト「慎重に回答」）をプロンプトに反映
- 履歴: ページを開いている間のみ（リロードで消える）
- 読み上げ: 回答が書き終わると右下に「▶ 再生」と「声：名前」。ブラウザの `speechSynthesis` で、その端末の日本語の声だけを出す。一時停止は続きから。読み終わったあとは最初から。別の回答を再生する、新しい質問を送る、音声入力を始めると止まる。見出しや箇条書きの記号は読まない。選んだ声は `localStorage` の `portalAdvisorVoiceUri` に残り、AI相談室と共用する。クラウドの音声合成は使わない
- API: 本番は同一オリジンの `POST /aihelpdesk/api/chat`（Gemma 4・SSE）。ローカルは `POST /portal/api/chat` が相談室へ中継（SSE 可）

#### 環境変数

| 変数 | 必須 | 説明 |
|------|------|------|
| `GOOGLE_OAUTH_CLIENT_ID` | 芝しごとノート利用時 | Google Cloud OAuth 2.0 Web クライアント ID |
| `HELPDESK_CHAT_URL` | ローカルのみ | Pages Function `/portal/api/chat` が中継する相談室 URL。未設定なら `https://www.turf-tools.jp/aihelpdesk/api/chat` |

**ローカル**: `.dev.vars.example` を `.dev.vars` にコピーしてキーを設定（`wrangler pages dev` が自動読み込み）

**本番**: Cloudflare Pages ダッシュボード → **tool-portal** → Settings → Environment variables → **Production**

### 病害リスク「判定ロジック」

各病害名の右に **判定ロジック** ボタンがあります。クリックするとモーダルで計算方法を表示します。

- 対象: ダラースポット / ブラウンパッチ / ピシウム / 炭疽病 / ラージパッチ
- 内容: [ai_forecast](https://github.com/hitoshi4148/ai_forecast) の「芝しごと・病害リスク予報」と同じ判定ロジック説明
- 閉じ方: ×ボタン、背景クリック、Esc キー

判定ロジックの文言は `public/portal/disease-risk-ui.js` の `DISEASE_LOGIC` に定義しています。

### ベント炭素収支予測・ベント体力指数（CBI）

病害リスク予測と同じコンパクトな2列パネルで、ベントグラス向けの炭素収支を表示します。タイトル横の **炭素収支とは** からブログ記事（Q10則・夜温と炭素収支の解説）を新しいタブで開けます。各パネルタイトル横の **判定ロジック** ボタンから、数式と今回の計算値をモーダルで確認できます（×ボタン・背景クリック・Esc で閉じる）。

#### ベント炭素収支予測

翌日・明後日の朝6:00時点の日次 CBI（Carbon Balance Index）を ★1〜5 で表示します。

| 項目 | 内容 |
|------|------|
| データ源 | MET Norway 96時間予報（気温・雲量） |
| 昼間（光合成） | 6:00–18:00 の気温から Growth Potential を合算し、日射または雲量で光補正 L を掛け合わせる |
| 夜間（呼吸） | 18:00–翌6:00 の気温から Q10 式で呼吸負荷指数 RLI を合算 |
| 基本式 | **CBI = P / RLI**（P = 光合成指数、RLI = 呼吸負荷指数） |
| 星評価 | CBI ≥ 2.0 → ★5（非常に良好）、≥ 1.5 → ★4、≥ 1.0 → ★3、≥ 0.7 → ★2、≥ 0.4 → ★1（危険） |
| 判定ロジック | 明日・明後日それぞれの P / L / RLI / CBI の実測値と星判定を表示 |

光合成指数 P の GP 式（ベントグラス: T<sub>opt</sub>=20℃, σ=10）:

```
GP(T) = exp(−0.5 × ((T − 20) / 10)²)
P = Σ GP(T) × L
```

光補正 L: 日射あり `L = clamp(0.5 + 0.5 × DLI / 20, 0.5, 1.0)`、雲量のみ `L = clamp(1 − 0.5 × 雲量, 0.5, 1.0)`

呼吸負荷 RLI: `RLI = Σ 2^((T − 15) / 10)`（夜間各時間の合計）

#### 表示仕様（v1.6.1〜）

セル内の日本語ラベル（「良好」「注意」など）は非表示とし、**色・星・数値**だけで直感的に読めるようにしています。段階名はスクリーンリーダー向けに `aria-label` に残し、詳細は **判定ロジック** モーダルで確認できます。

| 要素 | 表示内容 | サイズ・備考 |
|------|----------|--------------|
| 行ラベル（左列） | **炭素収支(CBI)** | セル内に「CBI」接頭辞を付けないため、ここで単位を明示 |
| 炭素収支セル | ★1〜5 + CBI 数値（小数2桁） | 72×58px。星 14px、数値 14px。列幅 72px |
| セル背景色 | 星段階に応じた5色 | 緑（良好）→ 黄 → 橙 → 赤（危険） |
| 体力指数セル | % のみ | 幅 72px、16px。日本語ラベルは非表示（色で段階を表現） |
| フッター文 | コメント + 加重平均 CBI | セル外のテキストで補足説明 |

星5個がセル幅に収まるよう `letter-spacing` を調整しています（`public/portal/portal.css` の `.cbi-cell-stars`）。

#### ベント体力指数

NASA POWER の過去7日間の実績気象から日次 CBI を算出し、直近ほど重みを大きくした加重平均を 0〜100% の体力指数に換算します。

| 項目 | 内容 |
|------|------|
| データ源 | NASA POWER hourly（気温・日射 `ALLSKY_SFC_SW_DWN`、過去8日分） |
| 日次 CBI | 炭素収支予測と同じ P / RLI 式（実績気象ベース） |
| 重み（新しい順） | 30%, 25%, 20%, 10%, 7%, 5%, 3% |
| 加重平均 | CBI<sub>加重</sub> = Σ(CBI<sub>i</sub> × w<sub>i</sub>) / Σw<sub>i</sub> |
| 体力指数 | clamp(20 + (CBI<sub>加重</sub> − 0.4) / (2.0 − 0.4) × 80, 0, 100) % |
| 判定ロジック | 過去7日の日次 CBI・重み・寄与の表と、加重平均 → % への換算過程を表示 |

体力指数ラベル: ≥80% 非常に元気、≥60% 良好、≥40% 注意、≥20% かなり弱っている、それ未満 危険

係数（Q10、Topt、DLI 基準、重み、閾値）は `src/cbi/cbi-config.ts` に集約しています。UI は `public/portal/cbi-ui.js`、単体 API は `GET /portal/api/cbi?lat=&lon=` です。

### 芝しごとノート（Google スプレッドシート）

CBI 行の右列に **芝しごとノート** パネルを表示します。メモ機能を使う場合のみ **Googleで連携** ボタンから OAuth 同意を求めます（使わない利用者にはアカウント選択は表示されません）。

| 項目 | 内容 |
|------|------|
| 保存先 | 利用者 Google ドライブ（マイドライブ） |
| ファイル名 | `{施設名}作業履歴`（設定の施設名から自動生成） |
| 列 | A: 日付 / B: エリア / C: メモ |
| UI | 直近履歴を約5行分表示、スクロールで過去分を参照。下部フォームから追記。エリア・メモはマイクで音声入力可（対応ブラウザと非対応時の1行案内は「音声入力（マイク）」を参照） |
| OAuth スコープ | `drive.file`（このアプリが作成したファイルのみ） |
| 設定 | Cloudflare 環境変数 `GOOGLE_OAUTH_CLIENT_ID` |

**Testing モード（100名未満・審査なし）**

Google Cloud Console で OAuth 同意画面を **Testing** のまま運用し、利用者の Google アカウントを **テストユーザー** に登録してください（最大100件）。本番審査なしで利用できます（初回連携時に「未確認アプリ」の警告が出る場合があります）。

**Google Cloud 設定手順（概要）**

1. プロジェクト作成 → **Google Drive API** / **Google Sheets API** を有効化
2. OAuth 同意画面（External・Testing）→ テストユーザーを追加
3. OAuth 2.0 クライアント ID（Web）を作成  
   - 許可 JS オリジン: `https://www.turf-tools.jp` / `http://127.0.0.1:8788`  
4. クライアント ID を `GOOGLE_OAUTH_CLIENT_ID` に設定（`.dev.vars` / Cloudflare Pages）

### 芝しごとシリーズ

外部アプリと同一サイトのアプリを 2 列カードグリッドで表示します。カードにマウスオーバー（またはキーボードフォーカス）すると説明文が重なって表示されます。

| アプリ | カテゴリ | 説明 |
|--------|----------|------|
| ターフプール | データ | 5か所のスマホ写真から緑の被覆率、芝緑度、芝活力度、色均一性、刈込品質を測定し、ピッチのプールビューを3D表示 |
| 楽RAC農薬ローテ | 管理 | 同一サイト `/portal/rac/` へリンク。D1 全農薬検索・案A UI。RACコードでローテーション候補を提案 |
| 施肥設計ナビ | 管理 | 施設の管理方針、気象情報をもとにした成長能、土壌分析値などをもとに、月毎のNPK施肥量計算を支援（起動に30秒必要） |
| 病害リスク予報 | 予報 | 同一サイト `/portal/risk/` へリンク。地図上に翌日・明後日 朝6:00 の5病害リスク（最大4施設） |
| AI相談室 | AI | 同一サイト `/aihelpdesk/` へリンク。資料フォルダと音声入力。ポータルと同じ施設 Cookie |
| 病害画像診断AI | AI | 同一サイト `/portal/diagnosis/` へリンク。病斑写真から11クラスをブラウザ内 ONNX 推論（v1.1.1） |
| ピンポイント天気で芝しごと | 予報 | 同一サイト `/portal/spray/` へリンク。時間毎の芝管理作業アドバイス（v1.1.3） |
| 積算温度追跡マップ | マップ | 積算温度による病害、雑草、害虫発生や生育予察を地図上にアニメーション表示 |
| 温量指数気候区分マップ | マップ | 1981-2025の温量指数による気候区分の変化を地図上にアニメーション表示。地域によって育成しやすい芝種選択を支援 |
| クレームサバイバル | その他 | 選手と上司の板挟みで日々芝管理を行うグリーンキーパーのゲーム。絶対に勝てないのがポイント |

カテゴリラベルを非表示にする場合は `.series-section--no-category` クラスを `series-section` に追加します。

### ピンポイント天気への遷移と予報キャッシュ

ポータル TOP の `/portal/api/dashboard` 取得時に、同じ MET Norway データから **散布予報（sprayForecast）** もサーバー側で生成します。  
ブラウザは `sessionStorage`（キー: `portalSprayForecastCache`）に保存し、「もっと詳しく」や芝しごとシリーズから `/portal/spray/` へ遷移した際、**同一緯度経度・1時間以内** であれば MET Norway への再取得を省略します。

| 条件 | spray ページの動作 |
|------|-------------------|
| ポータル TOP 表示直後に遷移 | キャッシュから即表示 |
| 緯度経度を変更 | 再取得 |
| 1時間超過 | 再取得 |
| spray を直接開く | 再取得（キャッシュなし） |

spray ページは `portalSettings` Cookie の緯度経度を優先して読み込みます。予報表は表示時に **現在時刻以降の最初の時間帯** が先頭に来るよう自動スクロールします（日付ヘッダーは sticky 固定）。1時間ごとの天気マーク右に散布判定アイコンを出し、天気文言の下に「散布推奨／散布注意／散布危険」を表示します（`/portal/spray/` **v1.1.4**）。

### 散布日代表判定（ポータル天気予報）

dashboard の `sprayForecast`（GREEN / YELLOW / RED）から、各日の日本時間 **6:00以上〜18:00未満** を集計し `sprayDayStatus` を返す（`src/spray/day-status.ts`）。

| 条件（上から） | 日代表 |
|----------------|--------|
| RED が昼間の半分以上 | RED（散布危険） |
| GREEN が 3 時間以上 | GREEN（散布推奨） |
| GREEN が 1 以上、または YELLOW が 1 以上 | YELLOW（散布注意） |
| それ以外 | RED（散布危険） |

ポータルの日サマリーでは、平均気温・平均風速の右にアイコン、その下に上記ラベルを出す。

### 関連バナー（フッター上）

| バナー | リンク先 |
|--------|----------|
| PR（農薬・資材メーカー向け） | https://www.turf-tools.jp/services-4 |
| 芝管理技術ブログ | https://www.turf-tools.jp/blog |
| YouTube | https://www.youtube.com/channel/UCSRU0zk4Fj1ETWqMRlJDPJQ |

デスクトップ: 3 列 1 行（最大幅 720px・高さ 64px）。スマホ: 1 列縦積み（最大幅 280px）。

### 芝しごとニュース

天気予報の直下、左。見出しと短い要約、元記事へのリンクだけを保存し、本文は転載しない。取得は日本時間で1日1回、その日の最初のアクセス時。失敗したソースだけ、同じ日の次のアクセスで再試行する。Google ニュースが取得できない日は、その日のうちは再試行しない。画面は全ソース合わせて新しい順120件まで。当日分は最大4件を「今日」、残りを「最近」に出す。日付は当日を含む。

| ソース | 区分 | 取得・表示の範囲 |
|--------|------|------------------|
| PR TIMES | 機器・DX（ロボットモア、自動芝刈機、自動芝刈、ラジコン草刈、緑地管理）、業界・経営（ゴルフ場、芝生、コース管理）。タイトルにその語が含まれるもの | 30日前〜当日 |
| 日本ゴルフ場経営者協会 | 業界・経営。画面上の出典名は NGK | 6か月前の同じ日付〜当日 |
| Google ニュース | 一般ニュース。検索語は「ゴルフ場 OR 芝生管理」。出典名は媒体名。1回の取得は最大30件 | 7日前〜当日 |

### 施設の評判

天気予報の直下、右。Cookie `portalSettings` の施設名で、次の検索ページを開く。投稿は取得しない。

| サービス | 開き方 |
|----------|--------|
| X | 施設名と略称を `OR` で結んだ投稿検索 |
| Instagram | 空白と「・」を除いた名前ごとのハッシュタグ検索 |
| YouTube | X と同じ語での動画検索 |

略称（例: ○○CC）は「施設名の略称」から追加する。保存せず、その画面を開いている間だけ有効。施設名が空のときはリンクを出さず、「設定で施設名を入れてください」と出す。ニュースと施設の評判の高さは同じで、はみ出した一覧は枠の中でスクロールする。

## 変更履歴

### ポータル TOP v1.10.1 / ピンポイント天気 v1.1.4（2026-11）

- 天気予報の日サマリーに散布判定アイコンと「散布推奨／散布注意／散布危険」を追加（6:00–18:00 の時間別判定を集計）
- ピンポイント天気（`/portal/spray/`）の1時間セルにも同じアイコンと文言を表示
- 日サマリー背景を薄い色にし、アイコンは平均気温・平均風速の隣に配置

### ポータル TOP（2026-11・気象取得の安定化）

- MET / NASA の JSON が欠けたときに最大3回取り直す。MET は再試行で座標をわずかにずらし、壊れたキャッシュを踏まないようにする
- 天気・病害リスク・炭素収支などの画面では、JSON 解析エラーの代わりに「気象データの取得に失敗しました。再読み込みしてください。」を出す

### ポータル TOP v1.10.0（2026-10）

- 天気予報の下に **芝しごとニュース** と **施設の評判** を追加
- 芝しごとニュースは PR TIMES（30日）、日本ゴルフ場経営者協会（6か月）、Google ニュース（7日）。日本時間で1日1回取得し、当日は最大4件、残りは「最近」
- 施設の評判は、設定した施設名で X・Instagram・YouTube を検索する。略称はその画面の間だけ追加できる
- 48時間天気から平均湿度と、時間ごとの相対湿度の表示を外した
- タイトルロゴ（施設名あり 72px→56px、なし 84px→64px）と各カードの余白を詰め、ニュースと施設の評判の高さを病害リスク予測カードの 4/5 にした

### ポータル TOP v1.9.0（2026-10）

- PGR適時と発芽予測を別カードにし、日付と「あとN日」、目標までのバーで表示する。ゲージは使わない
- ブロック順を、病害リスクと炭素収支、PGR適時と発芽予測、成長能と農薬検索、全幅の芝しごとノートにする
- AI質問箱の書き終わった回答に、再生・一時停止と、この端末の日本語の声の選択を付ける

### 楽RAC農薬ローテ（`/portal/rac/`） v2.1.3（2026-10）

- ヘッダーの **🆕 新しい解説** のリンク先を「検索対象を拡大しました」記事に更新

### 楽RAC農薬ローテ（`/portal/rac/`） v2.1.2（2026-10）

- 詳細画面の「RAC情報（CropLife）」を **RAC情報** に変更。未収載文言・meta description からも第三者名称を削除

### 楽RAC農薬ローテ（`/portal/rac/`） v2.1.1（2026-10）

- サブタイトルから「CropLife の」表記を外し、「RACコードをもとに…」と簡潔化

### ポータル TOP v1.8.0（2026-10）

**芝生向け農薬検索・楽RAC の D1 連携**

- 農薬検索パネルを **芝生向け農薬検索** に改称。芝／その他のラジオ、その他時のみ樹木などの作物名入力、見出し右の **全農薬検索**（`/portal/rac/`）を追加
- 楽RAC（`/portal/rac/`）を **v2.1.0** に更新（下記）

### 楽RAC農薬ローテ（`/portal/rac/`） v2.1.0（2026-10）

- 検索見出しを **全農薬検索** に変更
- 大分類（芝／果樹／野菜・その他）案A UI。芝では作物行を非表示、果樹ではみかん〜その他、野菜・その他と果樹のその他のみ自由記述
- 静的 JSON から D1 農薬検索 API（`/portal/api/pesticides/*`）へ移行。RAC は CropLife 製品名順を登録番号で付与

### ポータル TOP v1.7.0（2026-10）

**タイトル・サブタイトル・インフォメーション表示のリニューアル**

- タイトルロゴ `portal-title-logo.png` を新デザイン（芝生・若葉・きらめき、透過 PNG 777×256）に差し替え。表示高さを 56px → 72px（施設名あり）、64px → 84px（施設名なし）に変更
- サブタイトルを2行化。2行目に緑色（`#15803d`・太字）で「無料・会員登録不要ですぐ使える」
- ℹ のサイト説明を「芝しごとについて／設定情報とCookieについて／無料サービスの継続について」の見出し付き文面に刷新。ポップオーバーの幅を 340px → 400px に広げ、長い場合はスクロール。幅 600px 以下では画面中央に固定表示
- 芝しごとシリーズの見出し下に、無料・会員登録不要の案内とバッジ（🆓無料 / 📝会員登録不要 / 🚀すぐ使える）を追加

### ポータル TOP v1.6.5（2026-10）

- ヘッダーの **▶ 解説動画** のリンク先を新しい動画（https://youtu.be/3XvJoGCEO5Q）に変更

### ポータル TOP v1.6.4（2026-09）

- ブランドメッセージ下のリンクの左端に **公式解説**（https://www.turf-tools.jp/解説-芝しごとポータル）を追加

### ポータル TOP v1.6.3（2026-09）

- ブランドメッセージ下に **🆕 新しい解説**（ブログ）・ **▶ 解説動画**（YouTube）リンクを追加

### ポータル TOP v1.6.2（2026-09）

- CBI 数値の表示サイズを拡大（12px → 14px）
- 行ラベルを「炭素収支(CBI)」に変更（セル内の CBI 表記を廃止したため）
- README に CBI パネルの表示仕様（セルサイズ・ラベル方針）を追記

### ポータル TOP v1.6.1（2026-09）

- 炭素収支予測セル・体力指数セルから日本語ラベルを非表示化（色と星・数値のみ表示）
- セルサイズ・文字サイズを拡大（炭素収支 72×58px、星 14px、体力指数 % 16px）
- 星表示のはみ出しを修正（列幅 72px の上書き、`letter-spacing` 調整）

### ポータル TOP v1.6.0（2026-09）

- ベント炭素収支・体力指数パネルに **炭素収支とは** リンク（ブログ記事を新しいタブで開く）と導入文を追加

### ポータル TOP v1.5.9（2026-08）

- AI質問箱に資料フォルダを追加（相談室と同じキーワード RAG）。PDF の OCR／抽出結果はフォルダ内の `OCR_*.md` に保存し、次回はそれを使う

### ピンポイント天気で芝しごと（`/portal/spray/`） v1.1.1（2026-08）

- 予報判定の計算量を削減し、Cloudflare Worker のリソース超過（error 1102）による断続的な 503 / HTML 応答を抑制
- API 応答が JSON でない場合のエラーメッセージを明確化し、最大 2 回まで自動再試行

### ポータル TOP v1.5.8（2026-08）

- 上記ピンポイント天気 API 安定化を含む

### ポータル TOP v1.5.7（2026-08）

**Google AdSense**

- 全 Web アプリ HTML の `<head>` に AdSense サイト用コード（`ca-pub-4778292115354884`）を追加（ポータル TOP・病害画像診断AI・楽RAC・病害リスク予報・ピンポイント天気・ルートリダイレクト）

### ポータル TOP v1.5.6（2026-08）

- 音声入力が使えないブラウザだけ、ブロックごとに1行「音声入力は PC または Android の Chrome / Edge で使えます」を表示（AI質問箱・農薬検索・芝しごとノート。注意4カ条には含めない）

### 病害画像診断AI（`/portal/diagnosis/`） v1.1.3（2026-09）

- リード文の下に **【公式解説】** リンクを追加（【公式解説】【新しい解説】【▶解説動画】の並び）

### 病害画像診断AI（`/portal/diagnosis/`） v1.1.2（2026-09）

- リード文の下に **🆕 新しい解説**（ブログ）・ **▶ 解説動画**（YouTube）リンクを追加

### ピンポイント天気で芝しごと（`/portal/spray/`） v1.1.3（2026-09）

- サブタイトルの下に **【公式解説】** リンクを追加（【公式解説】【新しい解説】【▶解説動画】の並び）

### ピンポイント天気で芝しごと（`/portal/spray/`） v1.1.2（2026-09）

- サブタイトルの下に **🆕 新しい解説**（ブログ）・ **▶ 解説動画**（YouTube）リンクを追加

### 病害リスク予報（`/portal/risk/`） v2.2.3（2026-09）

- リード文の下に **【公式解説】** リンクを追加（【公式解説】【新しい解説】【▶解説動画】の並び）

### 病害リスク予報（`/portal/risk/`） v2.2.2（2026-09）

- リード文の下に **🆕 新しい解説**（ブログ）・ **▶ 解説動画**（YouTube）リンクを追加

### 楽RAC農薬ローテ（`/portal/rac/`） v1.2.0（2026-09）

- リード文の下に **公式解説** リンクを追加（公式解説｜新しい解説｜解説動画の並び）

### 楽RAC農薬ローテ（`/portal/rac/`） v1.1.5（2026-09）

- リード文の下に **🆕 新しい解説**（ブログ）・ **▶ 解説動画**（YouTube）リンクを追加

### 楽RAC農薬ローテ（`/portal/rac/`） v1.1.4（2026-08）

- 検索行の下に、非対応ブラウザ向けの音声入力案内を1行追加（Chrome / Edge では非表示）

### ポータル TOP v1.5.5（2026-08）

- 芝しごとノートのエリア・メモ入力欄に音声入力（マイク）を追加

### ポータル TOP v1.5.4（2026-08）

- 農薬検索の2入力欄に、AI質問箱と同じ音声入力（マイク）を追加

### 楽RAC農薬ローテ（`/portal/rac/`） v1.1.3（2026-08）

- 農薬名・適用対象の各入力欄に音声入力（マイク）を追加

### サブページフッタ（2026-08）

- 散布・RAC・病害リスク・診断のフッタから旧 **AI質問箱** リンクを削除（**AI相談室** のみ残す）

### ポータル TOP v1.5.3（2026-08）

- AI質問箱の回答を相談室と同じ SSE で逐次表示する
- 注意文はそのまま（③を含む）

### ポータル TOP v1.5.2（2026-08）

- 芝しごとシリーズのカード名を **AI相談室** に短縮
- 質問入力欄の上右に、天気欄と同じピル型の **AI相談室** リンクを追加（`/aihelpdesk/`）
- 未使用の Gemini 呼び出しコードを削除。Pages 本番の `GEMINI_API_KEY` を削除（`GOOGLE_OAUTH_CLIENT_ID` は残す）
- 本番の AI質問箱は同一オリジンの `/aihelpdesk/api/chat` を直接呼ぶ（Service Binding / workers.dev 中継をやめる）

### ポータル TOP v1.5.1（2026-08）

- 芝しごとシリーズの AI カードを Render の旧質問箱から **芝しごと・AI相談室**（`/aihelpdesk/`）へ変更
- サブページフッタに AI相談室リンクを追加

### ポータル TOP v1.5.0（2026-08）

**芝しごと・AI質問箱**

- 回答生成を Gemini から相談室 Worker（Gemma 4 / `lawn-helpdesk`）へ切替
- 注意4カ条を相談室と揃えた（個人・顧客情報は入力しない／最終判断は現場／入力は回答生成のみ）
- 音声入力を追加（入力欄横のマイク。話して文字にしたあと送信）
- 入力欄下の注意と同じ行の右端に「AIモデル: Gemma 4 26B」を表示

### ポータル TOP v1.4.7（2026-08）

**芝しごと・AI質問箱**

- オーバーシード設定あり時、Gemini へ送るプロンプトの表記を **WOS** から **Winter Over Seed** に変更（LLM の誤解を防止）

### ポータル TOP v1.4.6（2026-08）

**ピンポイント天気で芝しごと（`/portal/spray/`） v1.1.0**

- 保存ボタンを **端末のCookieに保存** に変更
- バナー3つ（PR・ブログ・YouTube）を小さく **1行3列** で表示
- フッター（ロゴ上）に **芝しごとアプリ** へのリンク10件を追加
- フッターにバージョン表示（Version 1.1.0）を追加

### ポータル TOP v1.4.5（2026-08）

**病害画像診断AI（`/portal/diagnosis/`） v1.1.1**

- フッター（ロゴ上）に **芝しごとアプリ** へのリンク10件を追加（ポータル・ターフプール・楽RAC農薬ローテほか）

### ポータル TOP v1.4.4（2026-08）

**病害リスク予報（`/portal/risk/`） v2.2.1**

- フッター（ロゴ上）に **芝しごとアプリ** へのリンク10件を追加（ポータル・ターフプール・楽RAC農薬ローテほか）

### ポータル TOP v1.4.3（2026-08）

**楽RAC農薬ローテ（`/portal/rac/`） v1.1.2**

- フッターに **芝しごとアプリ** へのリンク（ポータル・ターフプール・施肥設計ナビほか9件）と **グロウアンドプログレス** ロゴリンクを追加
- **【ご利用にあたっての注意】** を枠線で囲み、文字サイズ・行間をコンパクトに調整

### ポータル TOP v1.4.2（2026-08）

**Cookie 利用の案内・設定 UI**

- タイトル下 **ℹ** の説明に、Cookie ブロック時は設定保存や気象データ取得が完了しない場合がある旨と、Cookie 許可の案内を追加
- 設定モーダルの保存ボタンを **端末のCookieに保存** に変更（保存完了メッセージも同表記に統一）

### ポータル TOP v1.4.1（2026-08）

**芝しごとノート**

- 履歴行をクリックすると下のフォームに読み込み、**更新**・**キャンセル**・**削除** が可能（Google スプレッドシートの該当行を直接更新・削除）
- 選択行をハイライト表示。キーボード（Enter / Space）でも行選択可能

### ポータル TOP v1.4.0（2026-08）

**芝しごとノート（Google スプレッドシート）**

- CBI 行右列に **芝しごとノート** パネルを追加。**Googleで連携** 後、利用者のマイドライブに `{施設名}作業履歴` スプレッドシート（日付・エリア・メモ）を保存
- OAuth スコープ `drive.file`（このアプリが作成したファイルのみ）。芝しごとポータルのサーバー側ではデータを保持しない
- タイトル横 **ℹ** と初期表示で試験運用・モニター参加案内を表示（Gmail 連絡、個人情報不要）
- API: `GET /portal/api/google-config`（OAuth クライアント ID）。環境変数 `GOOGLE_OAUTH_CLIENT_ID`

**ベント炭素収支（CBI）**

- **ベント炭素収支予測** と **ベント体力指数** を 1 パネルに統合（CBI 行左列）

### v1.0.0（2026-06）

本番公開版。https://www.turf-tools.jp/portal/ で稼働。

**ポータル TOP**

- 48h 天気予報・病害リスク・積算温度（GDD）・Growth Potential を 1 画面に統合
- 設定（施設名・緯度経度・芝種・AI回答モード）を Cookie 保存
- AI質問箱（Gemini / Cloudflare Functions）
- 芝しごとシリーズ（10 アプリ・2 列カード・ホバー説明文）
- タイトルを PNG ロゴ化（施設名・地名と横並び、きらんと光る CSS アニメーション）
- フッター上に PR・ブログ・YouTube バナー（3 列コンパクト配置）
- Google Analytics（`G-68DQJX02K5`）
- フッターにバージョン表示（v1.0.0）

**API・データ**

- `/portal/api/dashboard` で MET Norway / NASA POWER の重複取得を統合
- dashboard 応答に `sprayForecast` を含め、spray ページへの遷移時キャッシュ利用
- 積算温度 API（`/portal/api/gdd`）、逆ジオコーディング API

**インフラ**

- Cloudflare Pages デプロイ（GitHub 連携）
- `turf-tools.jp/portal/*` を Cloudflare Worker（`turf-tools-router`）で Pages に振り分け
- DNS を Cloudflare に移行（レジストラ: お名前.com）、Wix ホームページは維持

**散布予報（`/portal/spray/`）**

- [spray-forecast](https://github.com/hitoshi4148/spray-forecast) を TypeScript 移植
- ポータル設定の緯度経度を優先読み込み
- ポータル TOP からの遷移時は sessionStorage キャッシュを利用

**楽RAC農薬ローテ（`/portal/rac/`）**

- [racrac](https://github.com/hitoshi4148/racrac) をクライアント完結型に移植（案A）
- FAMIC 由来 JSON（約 5.4 MB）を静的配信し、ブラウザ内で検索・RAC・ローテーション判定
- Render コールドスタート（約30秒）を解消。ポータルシリーズから `/portal/rac/` へ内部リンク

**楽RAC農薬ローテ v1.1.1（2026-07）**

- フッター表記を `Version 1.1.1 ｜ 2026.07` に更新
- 関連バナーをポータル TOP と同じレイアウトに統一（3 列グリッド・最大幅 720px・高さ 76px。スマホは 1 列・最大幅 280px）

**病害リスク予報（`/portal/risk/`）**

- [ai_forecast](https://github.com/hitoshi4148/ai_forecast) を Cloudflare Pages に移植
- Leaflet 地図 + 施設設定（CSV 最大3件 + 手動1件、`userFacilities` Cookie）
- `/portal/api/risk-map` で最大4施設の病害リスクを一括取得（既存 `fetchDiseaseRiskForecast` 再利用）
- 施設クリック時の Popup はポータル TOP と同じ2列表示（翌日・明後日 6:00）+ 判定ロジックモーダル（`disease-risk-ui.js` 共有）
- Render コールドスタート（約30秒）を解消

**病害リスク予報 v2.2.0（2026-07）**

- フッター表記を `Version 2.2.0 ｜ 2026.07` に更新
- 地図コンテナの高さをラッパー構造で修正（Leaflet タイルが表示されない問題）
- `portal.css` の紫グラデーション背景が残る問題を修正（ページ背景を薄いグレーに統一）
- ポータル TOP の `portalSettings` を初期施設表示に連携
- 施設設定パネルの JavaScript 構文エラーを修正
- 病害リスク UI を `disease-risk-ui.js` に共通化（ポータル TOP / risk ページ）

### ポータル TOP v1.1.0（2026-07）

**レイアウト・見出し**

- インサイト行の見出しを **病害リスク予測** / **PGR適時・発芽予測** に変更
- **成長能(Growth Potential)** と **農薬検索** を2列配置（GP 左・農薬検索右）
- GP グラフを横長化し高さを抑制。農薬検索パネルと高さを揃える flex レイアウト
- GP グラフの「今日」縦線アノテーション（日付ラベル）の見切れを修正

**農薬検索（ポータル TOP → `/portal/rac/`）**

- 農薬名・メーカー名 × 病害虫・雑草名（かつ）の検索欄と「検索」ボタン。各欄のマイクで音声入力（対応ブラウザと非対応時の1行案内は「音声入力（マイク）」を参照）
- バリデーション（2文字以上）後、`/portal/rac/?pesticide=…&target=…` へ遷移
- rac ページ側で URL パラメータを読み取り、データ読込後に自動検索

**UX**

- 緯度経度未設定時の4パネル表示を「右上の ⚙ 設定 から入力してください」に変更
- 未設定プレースホルダーの文字サイズを他の補助文言に合わせて調整

**楽RAC農薬ローテ v1.2.0（2026-07）**

- UI をポータル系列に統一（Bootstrap 削除、`portal.css` + 独自 `style.css`、薄グレー背景 `#f3f4f6`）
- 詳細画面で「同一グループを含む農薬」実行後、結果セクションまで自動スクロール
- ポータル TOP の農薬検索からの URL クエリ自動検索に対応

### ポータル TOP v1.1.1（2026-07）

**ブランディング**

- サイトタイトル PNG を「芝しごと」ロゴに差し替え（上下余白トリミング・黒背景を透過化）
- ロゴ下にブランドメッセージ「スポーツターフ管理を、もっとシンプルに。」を追加
- メッセージ横の **ℹ** ボタンでサイト説明を表示（PC: マウスオーバー、スマホ: タップ）。末尾に代表署名を表示

### ポータル TOP v1.1.2（2026-07）

**PGR適時・発芽予測**

- プリモマックス表記を **トリネキサパックエチル　200℃リバウンド** に変更。行末 **ℹ** でリバウンド現象と GDD 別の効果状態表を表示
- グリーンフィールド表記を **フルルプリミドール　300℃リバウンド** に変更。同様に **ℹ** でリバウンド説明を表示
- PGR 説明ポップオーバーの位置を調整（右カラムで画面右端が見切れないよう右寄せ）

**発芽積算温度**

- 芝種ラベルの「目標」を **発芽積算** に変更（例: `基準 10℃ / 発芽積算 50℃日`）

**農薬検索**

- 検索欄の「かつ(AND)」表記を **かつ** に統一（ポータル TOP・`/portal/rac/`）

**芝しごとシリーズ**

- カード全体ホバーでの説明表示をやめ、タイトル横 **ℹ** のポップオーバーに統一（他 UI と同パターン）
- カテゴリ名を変更: **データ** → **データ分析**、**その他** → **ゲーム**

**その他 UI**

- AI質問箱セクション下の区切り横線を削除

### ポータル TOP v1.3.2（2026-07）

**病害リスク予測**

- パネル内右上に **他地域を見る** リンクを追加（天気欄「もっと詳しく」と同デザイン）→ `/portal/risk/`

**ピンポイント天気で芝しごと（`/portal/spray/`）**

- 散布予報表の表示位置を、現在時刻以降の最初の時間帯が先頭に来るよう自動スクロール
- 予報表コンテナに縦スクロール（最大高さ 70vh）と sticky 日付ヘッダーを追加

### ポータル TOP v1.3.1（2026-07）

**AI質問箱**

- 回答表示時、長文でも先頭から読めるようスクロール位置を調整（チャット欄は回答の先頭を表示、入力欄フォーカス時のページスクロールを抑制）

### ポータル TOP v1.3.0（2026-07）

**ベント炭素収支（CBI）UI 改善**

- **ベント炭素収支予測**・**ベント体力指数**を病害リスク予測と同じコンパクト表形式に変更（明日/明後日 2列・色付きセル）
- 各パネルに **判定ロジック** ボタンを追加。モーダルで数式と今回の計算値（P / RLI / CBI、過去7日の加重内訳など）を表示
- UI: `public/portal/cbi-ui.js`（病害リスクと同じ `#disease-logic-modal` を共有）

### ポータル TOP v1.2.0（2026-07）

**ベント炭素収支（CBI）Version 1**

- **ベント炭素収支予測**: 明日・明後日各朝6:00時点の日次 CBI を ★1〜5 で表示（昼間 GP×日射補正 ÷ 夜間 Q10 呼吸負荷）
- **ベント体力指数**: 過去7日分の CBI を加重平均し、0〜100% で表示
- 気象: 予報は MET Norway（気温・雲量）、履歴は NASA POWER（気温・日射 `ALLSKY_SFC_SW_DWN`）
- 係数（Q10、Topt、DLI 基準、重み、閾値）は `src/cbi/cbi-config.ts` に集約（後からキャリブレーション可能）
- 単体 API: `GET /portal/api/cbi?lat=&lon=`

### ポータル TOP v1.1.5（2026-07）

**Google Analytics**

- ページタイトル（`document.title`）を常に「芝しごとポータル」に固定し、施設名・地名ごとに GA4 のページとスクリーンが分割されないように変更
- gtag `config` に `page_title: '芝しごとポータル'` を明示。画面上の施設名表示（ヘッダー prefix）は従来どおり

### ポータル TOP v1.1.4（2026-07）

**ダッシュボード API の安定性**

- キャッシュ失効時の同時リクエストを **single-flight** で1本に集約（同一 Worker 内の in-flight 共有 + Cache API ロック + 最大30秒ポーリング）
- ブックマーク起動時など、他ユーザーとタイミングが重なっても NASA/MET 取得の重複実行を抑制
- クライアント側のインフラエラー（502/503/524 や HTML 応答）リトライを **最大5回・指数バックオフ（2秒起点）** に延長。処理中アニメーション表示中は長めに待って再試行

### 病害画像診断AI v1.1.0 / ポータル v1.1.3（2026-07）

**新規: `/portal/diagnosis/`**

- Streamlit（Render）版を Cloudflare Pages 向けに移植。推論は **ONNX Runtime Web（WASM）** で端末内完結（画像はサーバー非送信）
- MobileNetV3-Small 単一モデル + 芝種・症状チェックによる確率補正（従来ロジック踏襲）
- 初回のみ `model.onnx`（約 6 MB）を Cache API で保存。推論中は経過秒数を表示
- Google Analytics **`G-FT1B3ZCT2B`**（診断ページ専用・現行 Render 版と同一 ID）
- `portalSettings` Cookie の **芝種（greenType）** から暖地型/寒地型の初期値を設定
- 診断結果から `/portal/rac/?target=...` へ農薬検索を連携
- PC 推奨。スマートフォンでは動作が遅い場合があります

**学習リポジトリ:** `turf-disease-app`（`export_onnx.py` → 成果物を本リポジトリへコピー）

## npm スクリプト

| コマンド | 内容 |
|----------|------|
| `npm run dev` | ローカル開発サーバー（`http://127.0.0.1:8788`） |
| `npm run deploy` | Pages へ手動デプロイ（通常は Git push で自動デプロイ） |
| `npm run deploy:router` | `turf-tools.jp/portal*` 用 Worker ルートをデプロイ |

## ローカル開発

```powershell
npm install
npm run dev
```

ブラウザで以下を開いてください:

- http://127.0.0.1:8788/portal/
- http://127.0.0.1:8788/portal/spray/
- http://127.0.0.1:8788/portal/rac/
- http://127.0.0.1:8788/portal/risk/

AI質問箱をローカルで試す場合、`.dev.vars` の `HELPDESK_CHAT_URL`（未設定なら本番の `/aihelpdesk/api/chat`）へ Pages Function が中継します。ブラウザが `Accept: text/event-stream` なら Function は SSE をそのまま流します。

### wrangler レジストリエラー（Windows）

`ENOENT` が出る場合:

```powershell
New-Item -ItemType Directory -Force -Path "$env:APPDATA\xdg.config\.wrangler\registry\tool-portal"
```

## Cloudflare Pages へのデプロイ

GitHub リポジトリ: https://github.com/hitoshi4148/tool-portal

`main` ブランチへの push で Cloudflare Pages が自動デプロイされます。

### 初回セットアップ（済）

1. GitHub リポジトリ `tool-portal` を Cloudflare Pages に接続
2. ビルド設定:
   - **Framework preset**: None
   - **Build command**: （空欄）
   - **Build output directory**: `public`
3. 芝しごとノートを使う場合だけ `GOOGLE_OAUTH_CLIENT_ID` を Pages の本番変数に入れる

## 本番ドメイン接続（`turf-tools.jp/portal/`）

Wix で `turf-tools.jp` 全体をホストしているため、**パス `/portal/` だけ** Cloudflare Pages に載せる構成です。DNS を Cloudflare に移し、Worker で `/portal/*` のみ Pages に振り分けます。

### 構成（稼働中）

```
ユーザー → Cloudflare DNS
            ├─ /portal/*  → Worker (turf-tools-router) → tool-portal-9y2.pages.dev
            └─ それ以外    → Cloudflare DNS → Wix（ホームページ・ブログ等）
```

- ホームページ・ブログは Worker を通さず、Cloudflare DNS レコード経由で Wix に直接届きます
- Worker ルートは `/portal*` のみ（`/*` 全体ではない）
- Worker ソース: `workers/turf-tools-router/`

### セットアップ手順

#### Step A: Cloudflare にドメインを追加

1. [Cloudflare Dashboard](https://dash.cloudflare.com/) → **+ Add** → **Connect a domain**
2. `turf-tools.jp` を入力 → **Free** プラン → Continue

#### Step B: ネームサーバーを Cloudflare に変更（レジストラ側）

`turf-tools.jp` のレジストラは **お名前.com** です（`.jp` ドメインは [JPRS WHOIS](https://whois.jprs.jp/) で確認。ICANN Lookup は `.jp` 非対応）。

お名前.com の **ネームサーバー設定** で Wix NS を Cloudflare NS に差し替えます:

| 削除 | 追加（Cloudflare ダッシュボードに表示された値） |
|------|------------------------------------------------|
| `ns12.wixdns.net` | 例: `coco.ns.cloudflare.com` |
| `ns13.wixdns.net` | 例: `rene.ns.cloudflare.com` |

> **Wix 側で NS を削除する操作は不要**です。レジストラ（お名前.com）での差し替えだけで切り替わります。  
> Wix 管理画面に「ドメインが正しく接続されていない」等の警告が出ることがありますが、Cloudflare DNS で Wix 向けレコードを設定していればサイトは表示されます。

反映まで数時間〜最大 48 時間。Cloudflare Domains 画面で **Active** になれば OK です。DNSSEC が ON の場合はレジストラ側で OFF にしてください。

#### Step C: Cloudflare DNS レコード（Wix 本体用）

Cloudflare → **Domains** → `turf-tools.jp` → **DNS** → **Records**（**プロキシ ON = オレンジ雲**）:

| Type | Name | Content |
|------|------|---------|
| A | `@` | `185.230.63.107` |
| A | `@` | `185.230.63.186` |
| A | `@` | `185.230.63.171` |
| CNAME | `www` | `cdn1.wixdns.net`（Wix 管理画面の表示値を優先） |

#### Step D: Worker ルートをデプロイ

DNS が Active になったら:

```powershell
cd C:\Users\hitos\tool-portal
npm run deploy:router
```

成功時の出力例:

```
Deployed turf-tools-router triggers
  turf-tools.jp/portal*
  www.turf-tools.jp/portal*
```

## 外部 API の利用方針

ポータル TOP は **1 回の `/portal/api/dashboard` 呼び出し** で天気・病害リスク・GP をまとめて取得します。  
Met Norway / NASA POWER への重複アクセスを避けるため、サーバー側でデータを共有しています。

### MET Norway（Locationforecast 2.0）

| 利用箇所 | 呼び出し回数（1リクエストあたり） | 用途 |
|----------|-----------------------------------|------|
| ポータル TOP（`/portal/api/dashboard`） | **1 回** | 48h 天気ウィジェット + 72h 病害リスク予測 + spray 用キャッシュ生成 |
| 散布予報（`/portal/spray/`） | 0〜1 回 | キャッシュがあれば省略。なければ散布タイミング判定 |

`fetchMet` は dashboard 内で **1 回だけ** 実行し、返却データから天気（48h）・病害用 forecast（72h）・散布予報（`judge`）を切り出します。

**欠落 JSON への耐性（2026-11）**

- MET / NASA の本文は `response.text()` のあと `JSON.parse` する。欠けた JSON・空本文・5xx などは最大3回取り直す（`src/shared/fetch-json-with-retry.ts`）
- MET は再試行のたびに緯度経度を約 0.0001°（十数メートル）ずらす。丸い座標（例: 35, 135）で CDN 側の欠けた応答が残っていても、同じ URL を繰り返さない
- MET 取得時は Cloudflare のサブリクエストキャッシュを使わない（`cacheTtl: 0`）
- 利用者には `Unterminated ... in JSON` などの生エラーを出さず、「気象データの取得に失敗しました。再読み込みしてください。」と表示する

### NASA POWER

| 利用箇所 | 呼び出し回数 | 期間 | 用途 |
|----------|--------------|------|------|
| Daily（統合） | **1 回** | 昨年 1/1 〜 昨日 | GP 用の昨年月平均気温 + 病害用の過去日次 |
| Hourly | **1 回** | 過去 7 日 〜 昨日 | 病害リスク計算用の時間別気温・湿度 |
| Daily（GDD） | 散布日・播種日ごと | 散布日 〜 昨日 | 積算温度ゲージ（`/portal/api/gdd`） |

### その他

| サービス | 利用箇所 | 備考 |
|----------|----------|------|
| Nominatim (OSM) | `/portal/api/geocode` | 設定保存時・現在地取得時のみ |
| Workers AI Gemma 4 | 本番 `/aihelpdesk/api/chat`（同一オリジン）。ローカルは `/portal/api/chat` が中継 |

### データフロー（ポータル TOP）

```
ブラウザ
  └─ GET /portal/api/dashboard?lat=&lon=&warmGrass=&coolGrass=
       ├─ MET Norway ............... 1 回 → 天気 + 病害 forecast + sprayForecast + CBI 予測
       ├─ NASA POWER daily ......... 1 回 → GP + 病害 daily
       └─ NASA POWER hourly ........ 1 回 → 病害 hourly + CBI 履歴（過去8日）

  └─ GET /portal/api/gdd?... ....... 散布日・播種日ごと → GDD ゲージ

  └─ /portal/spray/ 遷移時 ........ sessionStorage キャッシュ → MET 再取得省略（条件付き）
```

## プロジェクト構成

```
tool-portal/
├── public/
│   ├── index.html                # / → /portal/ リダイレクト
│   └── portal/
│       ├── index.html            # ポータル TOP
│       ├── portal.js / portal.css
│       ├── voice-input.js        # マイク音声入力（Web Speech API）と非対応時の1行案内
│       ├── cbi-ui.js             # ベント炭素収支・体力指数表示・判定ロジック
│       ├── work-memo-ui.js       # 芝しごとノート（Google Sheets / drive.file）
│       ├── portal-title-logo.png # タイトル PNG ロゴ
│       ├── banner_*.png / bloglink.png / youtubelink.png
│       ├── spray/                # ピンポイント天気 UI
│       ├── rac/                  # 楽RAC農薬ローテ（D1 API・案A UI）
│       ├── risk/                 # 病害リスク予報（Leaflet 地図）
│       └── disease-risk-ui.js    # 病害リスク表示・判定ロジック（TOP/risk 共有）
├── functions/portal/
│   ├── api/                      # Pages Functions（API）
│   │   ├── dashboard.ts
│   │   ├── weather.ts
│   │   ├── disease-risk.ts
│   │   ├── risk-map.ts
│   │   ├── growth-potential.ts
│   │   ├── cbi.ts
│   │   ├── google-config.ts
│   │   ├── gdd.ts
│   │   ├── chat.ts
│   │   ├── geocode.ts
│   │   └── pesticides/           # 農薬検索 API（D1）
│   │       ├── search.ts
│   │       ├── presets.ts
│   │       └── [regNo]/...
│   └── spray/api/forecast.ts
├── src/
│   ├── portal/fetch-dashboard.ts
│   ├── pesticides/               # 作物ルール・検索ロジック
│   ├── advisor/                  # AI質問箱（相談室 Worker へ中継）
│   ├── weather/
│   ├── disease/
│   ├── growth-potential/
│   ├── cbi/                      # ベント炭素収支（CBI）計算
│   ├── gdd/
│   ├── geocode/
│   └── spray/
├── workers/turf-tools-router/    # turf-tools.jp/portal* 用 Worker
│   ├── src/index.ts
│   └── wrangler.toml
├── migrations/
│   └── 0001_pesticides.sql       # 農薬検索 D1 スキーマ（FAMIC + CropLife RAC）
├── scripts/pesticides/
│   ├── import_to_d1.py           # FAMIC xls + CropLife xlsx → SQLite / D1 取込
│   ├── requirements.txt
│   └── README.md
├── data/pesticides/              # 取込生成物（gitignore。local.sqlite 等）
├── wrangler.toml                 # Pages 設定 + PESTICIDES_DB (D1)
├── .dev.vars.example
└── package.json
```

### 農薬データ取込（作業範囲B）

FAMIC の登録基本部・適用部一・二と CropLife の RAC 製品名順表を、ローカル SQLite（および任意で D1）へ投入できます。詳細は `scripts/pesticides/README.md`。

```bash
pip install -r scripts/pesticides/requirements.txt
npm run pesticides:import -- --input-dir "（FAMIC/CropLife を置いたフォルダ）"
```

### 農薬検索 API（作業範囲C）

ローカル D1 投入後、`npm run dev` で Pages Functions から参照します。

| エンドポイント | 内容 |
|---|---|
| `GET /portal/api/pesticides/presets` | 作物プリセット |
| `GET /portal/api/pesticides/search?category=turf&crop=shiba&pesticide=&target=` | 検索（作物ルール適用） |
| `GET /portal/api/pesticides/:regNo` | 詳細 |
| `GET /portal/api/pesticides/:regNo/rotation?category=&crop=` | 同一 RAC / ローテ候補 |

楽RAC（`/portal/rac/`）は案A UI（大分類→作物）から上記 API を呼び出します。


## 元アプリ・関連リポジトリ

| リポジトリ | 関係 |
|------------|------|
| [spray-forecast](https://github.com/hitoshi4148/spray-forecast) | `/portal/spray/` の元。リポジトリ自体は未変更 |
| [racrac](https://github.com/hitoshi4148/racrac) | `/portal/rac/` の元。Render 版から移植後、D1 検索 API 連携に拡張 |
| [ai_forecast](https://github.com/hitoshi4148/ai_forecast) | `/portal/risk/` の元。Render 版から Cloudflare に移植 |
| [turf_advisor](https://github.com/hitoshi4148/turf_advisor) | ポータル入力欄の移植元。本番では未使用 |
| [agromap](https://github.com/hitoshi4148/agromap) | 散布日・播種日 Cookie 名を共有 |

ロジックは Python 版から TypeScript に移植済みです。芝しごとシリーズの外部アプリは Render 等で個別稼働し、ポータルからリンクします。

## ライセンス

MIT
