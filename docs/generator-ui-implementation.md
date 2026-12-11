# 画像ジェネレーター：UI・情報設計の実装記録（Claude Code）

2026-09-07。担当範囲はページ遷移・情報設計・操作導線・レスポンシブ・ビジュアルデザイン。同日、引き継ぎ後のCodexによる機能契約の確認・補修と、初回プレビュー受入の指摘対応を追記した。
**機能契約・API・DB・認証・Supabase・適用済みマイグレーションは変更していない。**
操作仕様の正本は[仕様書](./generator-specification.md)、保存契約は[共有保存の実装状況](./generator-shared-storage.md)。

## 1. 画面構成

利用者の指示により、プレゼンテーション編集ソフトに近い形へ再構成した。主操作は「文章を直す」ではなく「字間・行送りを詰める」である、という前提に合わせている。

```
PC（1280px以上）                              iPad横・iPad縦・iPhone
┌────┬──────────────┬─────────┐   ┌──────────────────┐
│▣ 2 │              │ 画像編集│共通 │   │ 画像 2･3･4 …  [並び順]│ ← 横1行
│▣ 3 │  画像 2 採用  │─────────│   ├──────────────────┤
│▣ 4 │  （大・固定） │ 情報修正│背景  │   │ 画像 2（固定）        │
│▣ 5 │              │═════════│   │                    │
│    │              │ 調整対象:本文│   ├──────────────────┤
│並び │              │ 字間 / 行送り│   │ 画像編集│共通設定       │
│順  │  [PNGを保存] │─────────│   │ 調整対象 / 字間 / 行送り│
│変更 │              │ 文字要素 ↓ │   │ 文字要素 ↓          │
└────┴──────────────┴─────────┘   └──────────────────┘
```

- **1280px以上**：ページ一覧（サムネイル縦列）／大きなプレビュー／編集パネルの3カラム。グリッド全体を画面の高さに収め、各カラムが内部でスクロールする。ページ全体はスクロールしない。
- **1280px未満**：プレビューを `position: sticky` で画面上部に留め、その下を編集パネルがスクロールする。行送りを操作している間もプレビューが見えたままになる。
- ページの切り替えはサムネイルのクリック。並び順は一覧末尾の「並び順を変更」から**モーダル**で行う（編集パネルのタブを増やさないため）。
- 編集パネルは「画像編集」「共通設定」の2タブ。画像編集はさらに「情報修正」「背景設定」。掲載ページでは情報修正に「上段／下段」が出る。

### 情報修正の中身

- 上部に**固定の調整パネル**：調整対象（8項目のセレクト）／範囲／字間(%)／行送り。スクロールせずに主操作が完結する。取り消し・やり直しもここに置いた。
- 下部は**読み取り専用の文字要素リスト**。Release Master由来で修正が稀なため、既定では要素名と現在値だけを並べる。行をクリックすると調整対象になり、「文字を修正」を押したときだけ入力欄が開く。表示チェック（仕様書§2の13px角）は各要素の見出し右に置いた。

## 2. 変更・追加したファイル

Claude CodeによるUI再構成はすべて `app/generator/` 配下。引き継ぎ後、Codexが `app/globals.css` と `tools/generator-lab/model.mjs` を含む機能補修を追加した。`lib/generator/`、`app/api/`、`supabase/`、`lib/auth*`、`app/layout.tsx` は変更していない。

| ファイル | 変更 |
| --- | --- |
| `app/generator/runtime.tsx` | 新規。描画コア・書体・Release Master・画像の読み込みを1か所に集約し、サムネイルと大プレビューで共有する。画像は同一URLをキャッシュする |
| `app/generator/PageNavigator.tsx` | 新規。実際の描画コアで描いたサムネイル一覧と「並び順を変更」 |
| `app/generator/GeneratorPreview.tsx` | 選択中1枚の大きなプレビューとPNG出力。クリック・ドラッグでの調整対象と範囲の指定、選択範囲のオーバーレイ、行送り診断、準備が終わらない状態の検出とやり直し |
| `app/generator/hit-test.ts` | 新規。プレビューの座標 → 編集対象・原稿の文字位置・選択範囲の矩形（§6） |
| `app/generator/StickyScope.tsx` / `layout.tsx` | 当初の画面限定対策。Codex引き継ぎ後に全体の恒久修正へ切り替えたため削除 |
| `app/globals.css` | `body` の `overflow-x` を `hidden` から `clip` に変更し、ルートヘッダーを含む `sticky` を本来の指定どおり有効化 |
| `tools/generator-lab/model.mjs` | `image.decode()` と `load` の早い方を採用し、非表示タブで画像準備が止まる問題を統合画面と同じ方式で修正 |
| `app/generator/ui.tsx` | 新規。Chip／StatusBanner／Panel／SegmentedControl／Modal／入力部品／`useMediaQuery` |
| `app/generator/[id]/GeneratorWorkspace.tsx` | 3カラムの土台、タブ、状態表示、ロック・保存・復元の呼び出し |
| `app/generator/[id]/ItemInspector.tsx` | 新規。固定の調整パネルと読み取り専用の要素リスト |
| `app/generator/[id]/Inspectors.tsx` | 新規。共通の操作列（TargetActions）、背景設定、共通設定、並び順モーダル |
| `app/generator/[id]/workspace-types.ts` | 新規。ロック関連の型 |
| `app/generator/GeneratorHub.tsx` | 一覧・作成を再構成。文書カードに更新日時・更新者を追加 |
| `app/generator/[id]/history/page.tsx` | 対象名の解決、現在版の明示、戻り先の追加 |

> **`app/generator/uipreview-temp/page.tsx` は見た目確認用の一時ファイル**。固定データで実際のワークスペースを描画し、共有DBには触れない。2026-09-09の利用者指示により、Claude側のモバイル再設計と受入が終わるまでは残し、その後の最終公開前に削除する。

## 3. 維持した機能契約

描画・保存・履歴・互換性はいずれも既存の実装をそのまま呼んでいる。UIは値の入れ物と表示だけを変えた。

- レビュー本文は `bodyLeadMode: "auto"` が既定。UIのチェックを外したときだけ `"custom"` にし、`bodyMaxLead` は 28〜84px にクランプする（`model.ts` の検証範囲と同じ）。
- 自動時に `bodyMaxLead` をUIから書き換えない。`bodyLeadMode` を持たない旧文書は `parseItemContent` の既定どおり `auto` として扱う。DB移行は不要のまま。
- 天地25px・先頭行と最終行の整列・1行の天地中央・下限28pxは `layout.mjs` の `bodyLayoutFor` / `bodyFits` がそのまま担当。UIはこれらを**読み取るだけ**で、描画経路には手を入れていない。サムネイルは同じ `drawPage` を座標変換だけで縮小して描く。
- 出力不可の判定は従来どおり `Render.inspectPage` の警告と、文書全体の未保存判定による。UIは理由を並べるだけで条件を緩めていない。
- 保存・ロック・履歴・復元・画像アップロードのリクエスト内容（`requestId` / `expectedVersion` / ロックの `clientId`・`token`・`generation`、30秒heartbeat、離脱時のrelease）は維持した。結果不明の保存を同じ内容で再試行するときは、契約どおり同じ `requestId` を再利用する。
- 作品と背景は画面を開いた時点で編集ロックを自動取得する。通常時の「作品を編集」「背景を編集」は廃止したが、ロック・競合・保存契約は変えず、保存ボタンは従来どおり対象単位で新しいversionを作る。共通設定と並び順は明示的な編集開始を維持する。
- ローカル復旧保存のキー `ryuryu_generator_recovery:v1:<actor>:<documentId>`、`schemaVersion: 1`、600msデバウンス、拒否条件も変更していない。
- 既存versionで `duration` が空の場合、表示時に最新のRelease MasterをUID、No.、タイトル＋アーティストの順で照合し、空欄だけをローカル下書きへ補完する。共有DBは自動更新せず、各作品の保存でversionに確定する。

## 4. 自動行送りとFigma実測の照合（確定事項）

本文セルは `y:616, h:454`、`bodyPad:25`、`bodyAscent:23.25`、`bodyDescent:2.25`。有効帯は `first 664.25 / last 1042.75`、ベースラインに使える幅は 378.5px。自動時の行送りは `378.5 / (n-1)`。

| 行数 | 自動の行送り | Figma実測 | ブロック天地（自動） | ブロック天地（実測） | 差 |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 7 | 63.08 | 60 | 404.0 | 385.5 | **+18.5** |
| 8 | 54.07 | 54 | 404.0 | 403.5 | +0.5 |
| 9 | 47.31 | 48 | 404.0 | 409.5 | **−5.5** |
| 14 | 29.12 | — | 404.0 | — | 出力可（下限28px） |
| 15 | 27.04 | — | — | — | 出力不可 |

**保たれている不変条件**：本文ブロックの中心は自動・1行・手動上限の3分岐すべてで厳密に 843（＝セル中心 616+227）。実測の「全14ページで842.75〜843.00」と一致する。左右余白25pxも変更していない。8行は実測とほぼ同一（0.07px/行）。

**乖離**：7行は1行あたり+3.08px（ブロック天地が18.5px広がる）、9行は0.69px/行縮む（Figma版は下側の25px余白を5.5px割っていた）。元のFigma版が単一の規則に従っておらず、天地ぴったりだったのは8行だけ、というのが原因。

**利用者の判断（2026-09-07）**：行数によらず同じ天地マージン25pxを取り、その中で行送りを最大化する。7行が実測60→63.08に広がることは受け入れる。**＝現在の実装のとおりで、コード変更はしていない。**

参考：7行だけ以前の見た目に戻したい場合は、手動（`bodyMaxLead: 60`）にすると lead 60 / 天地385.5 / 中心843 で実測と完全に一致する。9行の実測48は天地25pxを割る値のため、手動上限では再現できない。

## 5. プレビュー上での対象指定と範囲選択

文字要素を既定で読み取り専用にした結果、**評価文の字間を範囲指定で調整する面が画面から消えていた**（ロジックは残っていたが `<textarea>` が「文字を修正」を押すまで存在しなかった）。利用者の指摘で判明し、プレビュー側から指定する方式に組み替えて解消した。

- **セルのクリックで調整対象が切り替わる**。作品名／アーティスト／曲数・総尺・ジャンル・国／おすすめ曲番号・おすすめ曲名／評価文。作品名とアーティストは `titleBaselines`、情報帯とおすすめ曲帯は描画コアの `bandLayout` が返す各文字列の実位置を使い、クリックに最も近い項目を選ぶ。
- **評価文はドラッグで範囲選択**できる。選択範囲は**canvasに重ねたDOMのオーバーレイ**で青く塗る。DOM側なのでPNGにも保存データにも入らず（仕様書§5）、入力欄からフォーカスが外れても消えない。
- 選んだ範囲は**下の入力欄へ同期**する。プレビューから選ばれたときだけ対応する欄が開き、マウス・ペンのときだけフォーカスまで移す（タッチでキーボードを出さないため）。
- **タッチはタップのみ**扱い、ドラッグは奪わない。canvas上でドラッグを取るとページのスクロールが止まるため。タッチで範囲を指定したい場合は入力欄の中で選ぶ。

座標の逆算は描画コアを**読むだけ**で行う。`Render.bodyLines()` が返す行の `clusters`（`at` ＝原稿の文字位置、`adv` ＝送り幅）、`Layout.bodyLayoutFor()` の行送りとベースライン、`drawParagraph` と同じ均等割り付けの式 `extra = (bodyW − 行幅) / 文字間の数`（段落の最終行は0）を使う。**描画が使っている値そのものなので、近似ではなく一致する。**

字間・行送りは数値入力として扱う。入力途中の空欄・符号・小数点を許容し、範囲内の有効値は即時プレビュー、Blur／Enter時は許容範囲へ丸める。既存値を選択してそのまま入力すれば置換でき、ダブルクリックでも数値全体を選択できる。選択範囲に複数の字間が混在するときは入力値を空にして `Mixed` を表示する。

### iPhoneでの制限（利用者の指示・2026-09-07）

iPhoneでは**字間の調整を出さない**。範囲選択がページのスクロールと両立しないため。行送りだけ調整できる（本文＝自動／手動px、その他＝%）。行送りは仕様書§4のとおり文字欄全体に効くので、範囲選択の面を必要としない。

- 判定：`(max-width: 639px)` または `(pointer: coarse) かつ (max-height: 500px)`。iPhoneの縦横どちらも対象、iPad（縦834／横1024）とiPad Miniの縦744は対象外。
- **保存済みの `tracking` と文字別 `kerns` はそのまま描画・保存される。** iPhoneでは変えられないだけで、消えたり0になったりしない。パネルにその旨を1行出す。

## 6. 途中で見つけた不具合と対応

### 6-1. `position: sticky` がアプリ全体で効いていない（恒久対応済み）

`app/globals.css` の

```css
html, body { overflow-x: hidden; }
```

のうち **body 側**が body をスクロールコンテナにするため、配下の `position: sticky` が一切機能していない。ルートの `app/layout.tsx` にある `<header className="sticky top-0 z-50">` も**固定されていない**（実測：`scrollY=600` のときヘッダーの `top` が `-600`）。ジェネレーター以外のページにも同じことが起きている。

Codex引き継ぎ後、宣言済みのルートヘッダーの `sticky` も含めて本来の挙動へ戻す不具合修正と判断し、`body` の `overflow-x` を `clip` にした。`html` は横はみ出し防止の `hidden` を維持する。画面限定の `StickyScope.tsx` とジェネレーター用 `layout.tsx` は削除した。対象端末のSafari 16以降では `clip` を利用できる。

### 6-2. 画像の読み込みがタブ非表示中に止まる（対応済み）

`image.decode()` の解決だけを待っていたため、`visibilityState: "hidden"` の間に読み込みが永久に完了せず「描画を準備しています…」から進まない状態を再現した（画像自体は `complete: true` / `naturalWidth: 2400` で取得済み）。`decode()` と `load` イベントのどちらか早いほうを採用するよう変更した。`drawImage` は必要に応じて同期的にデコードするため描画結果は変わらない。併せて15秒で「準備が終わらない」ことを表示し、やり直せるようにした。

Codex引き継ぎ後、`tools/generator-lab/model.mjs` の同じ依存も横展開した。`decode()` が拒否された場合も `load` の結果を待つため、読み込み可能な画像を早期に失敗扱いしない。

## 7. 検証結果

- `npx tsc --noEmit`：成功。
- `npm run lint`（リポジトリ全体）：成功。
- `npm test`：15ファイル・270件成功。情報帯・おすすめ曲帯の項目選択テストを追加した。
- `npm run build`：成功。
- ブラウザ実測（一時ページで実際の `GeneratorWorkspace` を描画）：
  - 本文14行 → 実効行送り 29.1px（下限28px）、PNGボタン有効。
  - 本文15行 → 実効行送り 27px、PNGボタン無効、理由に「評価文が枠に収まりません」を表示。仕様書§4の「14行まで成立、15行以上は不成立」と一致。
  - ロックAPIが401を返す状態で「作品を編集」を押し、エラー配色のステータスに切り替わることを確認。
  - **プレビューの座標逆算**：本文1行目を x=200→620px でドラッグし、原稿の文字位置 5〜20 が選ばれること、青いオーバーレイが1つ出ること、評価文の入力欄が開いて同じ範囲 `[5, 20]` が選択されることを確認。手計算（`bodyX 74.25` ＋ 1文字あたり約27.44px）と一致する。
  - **セル判定**：作品名／アーティスト／曲数・総尺の帯／おすすめ曲の帯／評価文の各領域をクリックし、「調整対象」がそれぞれ `title` / `artist` / `duration` / `trackNo` / `text` に切り替わることを確認。キャレット（範囲なし）ではオーバーレイが出ないことも確認。
  - **入力欄で選び直しても、プレビューから開いた欄が閉じない**ことを確認。
  - **iPhone幅（390×844）で字間欄と「範囲：」行が消え、行送りと注記だけが残る**こと、iPad縦（834×1112）では字間欄が出ることを確認。
  - 4つの画面幅で横スクロール0px、かつ**プレビューと調整パネルが同時に見える位置が存在する**ことを、座標と `elementFromPoint`（前面に出ているか）の両方で確認：

| 幅×高 | 想定 | 段組 | キャンバス | 同時表示 |
| --- | --- | --- | ---: | --- |
| 1440×900 | PC | 3カラム・ページスクロールなし | 402px | 横並び |
| 1024×768 | iPad横 | 2カラム | 344px | 横並び |
| 834×1112 | iPad縦 | 縦積み・プレビュー固定 | 498px | scrollY 450 で両立 |
| 390×844 | iPhone | 縦積み・プレビュー固定 | 322px | scrollY 700 で両立 |

### Codex引き継ぎ後の再検証（2026-09-07）

- `npx next typegen`、`npx tsc --noEmit --incremental false`、`npm run lint`：成功。
- `npm test`：14ファイル・267件成功。
- `npm run build`：成功。サンドボックス内の初回だけTurbopackの内部ポート制約で失敗し、権限付きの同一コマンドで再実行した。コード起因のビルドエラーではない。
- 固定データ画面：掲載ページの調整対象が7項目になり、評価文は読み取り専用・「掲載画像には描画されません。値は保存されます。」の表示になったことを確認。
- 固定データ画面：広幅時の大プレビューは約502px、編集ワークスペースは最大1600px内に収まり、横オーバーフローなし。
- 固定データ画面：ページを約556pxスクロールした状態でもルートヘッダーの `top` は0pxで、`sticky` が有効。ブラウザのconsole警告・エラーなし。
- 既存のGoogle認証セッションで共有企画一覧を読み取り、2026年8月Monthlyの実文書（9画像）を開いた。9サムネイル＋大プレビューの計10 canvasが描画され、横オーバーフローとconsole警告・エラーはなかった。共有DBを変更しない範囲に限定し、ロック取得・保存・復元は実行していない。

### 初回プレビュー指摘対応後の再検証（2026-09-07）

- `npx tsc --noEmit --incremental false`、`npm run lint`、`npm run build`：成功。
- `npm test`：15ファイル・270件成功。
- 数値入力は一時的に未確定な文字列を保持し、選択中の既存値を直接置換できる実装へ変更。`selectedSpacing` の既存テストで、選択範囲に複数の字間があれば `null`（UIでは `Mixed`）になることを再確認した。
- おすすめ曲帯は描画と同じ `bandLayout` を当たり判定にも使い、おすすめ曲番号と曲名を個別に選択できる。固定セグメント・区切りは編集対象にしないテストを追加した。
- localhostの本番モードで実Monthly文書を再確認。空だったTime 11件が補完され、先頭作品に `11songs, 41min 15sec` が表示された。作品と背景はいずれも開始ボタンなしでロックを取得し、入力欄／背景色が操作可能になった。
- プレビュー内の `Canyons` をクリックすると調整対象が「おすすめ曲名」に切り替わった。行送りの既存値 `120` をダブルクリック選択後、そのまま `145` へ置換できた。
- 評価文の先頭5文字だけ字間7%、続く文字を含む1〜8文字目を再選択すると、字間欄が空になりplaceholder `Mixed` を表示した。確認用の変更は保存せず再読込で破棄した。
- 情報修正→背景設定→情報修正と切り替え、次の直接編集ロックを取る際に前の作品／背景ロックを解放すること、背景設定に「背景を編集」ボタンが存在しないことを確認した。

## 8. Codexへ確認したいこと

2026-09-07に確認し、次のとおり決定・反映した。

1. **sticky**：全体で恒久対応した。ルートヘッダーの既存指定も有効になる。
2. **`decode()`**：旧ラボへ横展開した。
3. **PNG出力ゲート**：仕様書§7の安全側の解釈を維持し、文書全体に未保存があれば出力を止める。対象単位には緩めない。
4. **表示単位**：字間は%小数1桁で表示し、保存時はem小数3桁へ丸める。行送りは従来どおり本文px、他項目は整数%。
5. **掲載の評価文**：保存値を失わないため一覧へ読み取り専用で残すが、調整対象・編集欄には出さず、画像にも描画しない。
6. **復元セレクト**：全versionを表示し、対象を変更した版に ● を付ける。変更されなかった版時点への復元も可能なため、対象変更版だけには絞らない。
7. **横幅**：ルートの `app/layout.tsx` は変更せず、編集ワークスペースだけ最大1600pxでビューポート幅へ広げた。一覧・履歴・他画面は従来幅のまま。
8. **ロック残り時間**：カウントダウンは出さない。30秒heartbeatが成功している間は残り時間が利用者の操作判断にならず、失敗時は即座に編集不可とエラー表示へ切り替える現行方針を維持する。

追加で、ローカル復旧時に保存済みだった並び順も戻すよう補修した。現在の共有DBと作品ID・ページID・種別が一致しない復旧データは部分適用せず拒否する。また、遅れて届いたheartbeatの成功・失敗応答が、解放・引き継ぎ後の新しいロック状態を上書きしないよう世代・トークンを照合する。

## 9. 未確認

- 実Googleログイン下での書き込みを伴う通し確認（ロック取得 → 編集 → 保存 → 履歴復元 → PNG出力）。既存セッションで一覧・実文書の読み取りと描画までは確認したが、共有DB変更は許可範囲外のため実行していない。
- **入力欄の中で範囲を選び直したときに「範囲：」表示が追従すること**は未確認。ロックが無いと入力欄が `disabled` になり、`disabled` な要素では選択も `onSelect` も発生しないため、この環境では再現できなかった。実装はCodexの元コードと同じ `onSelect` の配線で、プレビュー側からの範囲指定は上記のとおり確認済み。
- **iPhone横向き（844×390）での字間の非表示**は未確認。この環境のエミュレーションが `pointer: coarse` を報告しないため、幅の条件（639px）から外れて字間が出る。実機のSafariは `coarse` を報告するので非表示になる想定。
- 3人・別端末での同時編集、失効、引き継ぎ。
- iPhone／iPad実機Safariでの日本語IME、範囲選択、写真入力、画面回転、スリープ復帰、連続PNG生成。特に `overflow-x: clip` と `dvh` の実機挙動。
- Chrome以外（Safari／Edge／Brave）での最終受入。`overflow: clip` は Safari 16 以降。未対応環境では固定されないだけで、レイアウトは崩れない。
- 実データ（2026年8月Monthly・9画像）で初回の全サムネイル描画は確認済み。長時間編集・連続更新時の負荷は未確認。
- commit・push・デプロイ・共有DBの変更はしていない。

## 10. 2026-09-07（第2セッション）：引き継ぎの整合性確認と作業環境の保全

Claude Code担当。**コードは1行も変更していない。** 文書とGitの状態だけを現在地へ合わせた。

### 10-1. 経緯

漂流音楽ワークスペース（`/Users/koheifukuda/Documents/Claude/Projects/漂流音楽`）側の入口が旧スタンドアロン版を指したままだったため、Claude Codeが `tools/monthly-generator/` を現在地と誤認して着手しかけた。Codexの指摘で判明。誤りの原因は個別の読み違いではなく入口ファイルの記述なので、同じ誤りが再発しないよう入口を修正した。

### 10-2. 実行した検証（Codexの受入報告の再現確認）

| 確認 | 結果 |
| --- | --- |
| `npm test` | 15ファイル・270件成功。報告と一致 |
| `npx tsc --noEmit --incremental false` | 成功 |
| `npm run lint` | 成功 |
| `npm run build` | 成功 |
| `StickyScope.tsx` / `app/generator/layout.tsx` | 記録どおり存在しない（削除済み） |
| `app/generator/uipreview-temp/page.tsx` | 記録どおり残存 |

文書の記載と実装の食い違いは見つからなかった。

### 10-3. Gitの状態を変更した（重要）

ジェネレーター一式が `main` 直上の未コミット・未追跡（変更17＋未追跡98）のまま置かれており、`git checkout .` や `git clean -fd` 一回で消える状態だった。利用者の指示で保全した。

- ブランチ `wip/generator-integration`、コミット `7453325`。115ファイルをそのまま退避。
- **ファイルの内容・配置・動作は変更していない。** `main` は `a9ae701` のまま。統合・push はしていない。
- 秘密情報の混入がないことを、追加対象ファイルのパスと内容の両方で確認した（`.env*`・`.local/`・`.vercel` は `.gitignore` 済み）。
- `uipreview-temp/page.tsx` は作業中に必要なため保全対象に含めた。現在はモバイル再設計用に意図して残し、再設計と受入後の最終公開前に削除する。
- 副作用：以後 `git status` が空でも「作業が無い」意味にはならない。現在地は `git log --oneline main..HEAD` と `git show --stat 7453325` で確認する。両引き継ぎ文書へも追記済み。

### 10-4. 認証情報の是正（Codexへの申し送り事項）

`origin` のURLにGitHub Personal Access Token（`ghp_` で始まる値）が平文で埋め込まれており、`git remote -v` を実行するあらゆるAIセッション・ログへ露出する状態だった。利用者の承認を得て是正した。

- `gh auth setup-git` で github.com の credential helper を `gh` に設定（既存の `gh` ログインは `fvku`、scope に `repo` を含む）。
- `git remote set-url origin https://github.com/fvku/ryuryu-music-app.git` へ変更。
- `git ls-remote origin HEAD` が成功し、認証が維持されていることを確認。
- 他リポジトリのGit設定・グローバル設定に同種の埋め込みが無いことも確認した。

> **未完了：旧トークン自体はGitHub上でまだ有効。** URLから外しただけでは失効しない。利用者による失効（revoke）が必要。値はこの文書にも会話にも残していない。

### 10-5. 文書の修正

コードに触れない文書修正のみ。

| ファイル | 変更 |
| --- | --- |
| 漂流音楽 `CLAUDE.md` / `AGENTS.md` | ジェネレーターの正本が別リポジトリであることを明示。旧フォルダから続けない旨を追加 |
| 漂流音楽 `docs/AI_WORKFLOW.md` | 設定表を更新し、「投稿画像ジェネレーターの所在」節（リポジトリ・ローカルパス・デプロイ先・認証の責務・読む順）を追加 |
| 漂流音楽 `tools/monthly-generator/` の `HANDOFF.md` / `SPEC.md` / `README.md` | 冒頭に凍結の告知を追加。「次に行うこと」「レビュー待ち」等が現在地ではないことを明記 |
| `docs/claude-generator-ui-handoff.md` / `docs/codex-generator-handoff.md` | コミット状態の変化を追記し、「未コミット・未追跡」の記述を現在地へ修正 |

### 10-6. 積み残し

- 旧トークンの失効（利用者）。
- ローカル `main` は `origin/main` より**6コミット遅れている**。`wip/generator-integration` は遅れた `main` から分岐しているため、統合時は最新 `main` との差分解消が必要（`docs/generator-shared-storage.md` §5-5 の手順と同じ論点）。
- 文書間でテスト件数が267（09-05時点）と270（09-07時点）で混在している。現在の基準は**270**。
- `docs/generator-specification.md` §1 の「現在の統合画面：localhost:3000/generator」は、実際の起動ポート3456（`.claude/launch.json`）と不一致。仕様書はCodex側と共通の正本のため、こちらでは変更していない。
- UI・情報設計の改善提案はこのセッションでは未着手。実画面（`localhost:3456`）の確認から続ける。

## 11. 2026-09-07（第3セッション）：縦の予算と情報設計の見直し

Claude Code担当。利用者の承認を得て、提示した改善候補1〜6をすべて実装した。
**機能契約・API・DB・認証・Supabase・適用済みマイグレーションは変更していない。**
`app/generator/hit-test.ts` と `tools/generator-lab/core/textEngine.mjs` にも触れていない。

### 11-1. 起点になった実測

主作業は1200px原寸に対する字間・行送りの詰めなので、プレビューの縮尺が判断の精度をそのまま決める。
1440×900で測ったところ、**編集に使えない縦が696px**あり、大プレビューは402×402（＝33.5%縮小）だった。

| 帯 | 高さ | 性質 |
| --- | ---: | --- |
| ルートヘッダー（sticky） | 61 | アプリ共通 |
| タイトル帯（企画名／version／未保存件数／変更履歴・再読込） | 84 | ジェネレーター |
| Time補完のお知らせ（StatusBanner） | 46 | ジェネレーター |
| ロック＋ローカル復旧帯 | 45 | ジェネレーター |
| ボトムナビ（fixed） | 75 | アプリ共通 |
| `main` の下余白（`pb-36`） | 144 | アプリ共通 |
| フッター | 241 | アプリ共通 |

編集UIの実体は y=896 で終わるのに、その下に下余白＋フッターで385pxが続き、**ページが445pxスクロール**していた。
「1280px以上ではページ全体をスクロールしない」という§1の設計意図が、実機では成立していなかった。

### 11-2. 変更したファイルとUI

| ファイル | 変更 |
| --- | --- |
| `lib/app-chrome.ts` | 新規。`isImmersiveRoute()`。`/generator/<id>` だけを対象にする1関数 |
| `components/AppFrame.tsx` | 新規。`main` とフッター。編集画面ではフッターと `pb-36` を外し、上下余白を `py-4` にする |
| `components/BottomNav.tsx` | 編集画面では描画しない（フックをすべて呼んだあとに `return null`） |
| `app/layout.tsx` | `main` とフッターを `AppFrame` へ移した。ヘッダー・幅・その他の画面の見え方は変えていない |
| `app/generator/GeneratorPreview.tsx` | キャンバスの高さ予算を実測に合わせ直した。案内・状態・背景色の断りを1行へ。出力できない理由を出力ボタンと同じ行へ |
| `app/generator/PageNavigator.tsx` | サムネイルに画像ごとの状態（未保存／他が編集中／背景なし）を出す |
| `app/generator/[id]/GeneratorWorkspace.tsx` | 見出しを1行へ。状態・編集者・復旧保存を1本の帯へ。タブを1段（情報修正／背景設定／共通設定）へ。対象の操作列をタブの次の行へ集約 |
| `app/generator/[id]/Inspectors.tsx` | `TargetActions` を `TargetStatus` と `RestoreControl` に分割。`TargetStatus` に `trailing`、`RestoreControl` に `compact` を追加 |
| `app/generator/[id]/ItemInspector.tsx` | 操作列を上位へ移した。文字要素の1行あたりの操作面を3つから2つへ（見出しと現在値を1つの選択面に、「文字を修正」を✎の小ボタンに） |
| `app/generator/[id]/workspace-types.ts` | 新規 `derivePageBadges()`。画像ごとの状態を画面から切り離した純関数 |
| `app/generator/ui.tsx` | `StatusBanner` に `dense`、`Panel` に `padding="tight"` |
| `lib/generator/__tests__/page-badges.test.ts` | 新規。`derivePageBadges` の6件 |
| `.claude/launch.json` | 検証用に `generator-ui-check-3457`（`npx next start -p 3457`）を追加 |

### 11-3. 結果（実測）

| 画面幅 | 大プレビュー（前） | 大プレビュー（後） | 変化 |
| --- | ---: | ---: | ---: |
| 1440×900 | 402 | **522** | +30% |
| 1024×768（iPad横） | 344 | **397** | +15% |
| 834×1112（iPad縦） | 498 | **576** | +16% |
| 390×844（iPhone） | 322 | **330** | +2%（この幅では横が制約） |

「前」は§7の実測値。1440×900では**ページの縦スクロールが445px→0**になり、横スクロールは0のまま。
主操作（調整対象）までの段は、右パネルで**4段→2段**（1段目＝編集する対象、2段目＝その対象の状態・保存・復元）。

編集画面以外（`/`、`/generator`、`/generator/<id>/history`）では、ボトムナビ・フッター・`pb-36` が
従来どおり出ることを実測で確認した。判定は `isImmersiveRoute()` の1か所だけ。

### 11-4. 維持した機能契約

UIの入れ物と配置だけを変えた。次はいずれも変更していない。

- 本文の自動行送り（天地25px・最大化・下限28px・14行まで成立）と `bodyLeadMode` / `bodyMaxLead` の保存契約。
- PNG出力ゲートは従来どおり文書全体の未保存で止める。**理由の表示位置を変えただけで、条件は緩めていない。**
- 保存・ロック・履歴・復元・画像アップロードのリクエスト内容、30秒heartbeat、離脱時のrelease、`requestId` の再利用。
- 作品・背景の自動ロック取得。**取得の範囲も変えていない**（表示中の対象の分だけ走る）。「作品を編集」「背景を編集」の開始ボタンは再追加していない。
- 対象切替時に以前の自動取得ロックを解放する挙動。
- ローカル復旧のキー・`schemaVersion: 1`・600msデバウンス・拒否条件。表示文は短くしたが、「共有保存なし」の併記は仕様書§9のとおり残した。
- iPhoneでの字間非表示（判定式そのまま）。保存済みの `tracking` / `kerns` は描画・保存され続ける。
- 掲載ページの評価文は読み取り専用のまま。調整対象にも画像にも出さない。
- プレビューからの対象選択（作品名・アーティスト・情報帯・おすすめ曲番号／曲名・評価文）と範囲選択。

### 11-5. 検証

- `npx tsc --noEmit --incremental false`：成功。
- `npm run lint`（リポジトリ全体）：成功。
- `npm test`：**16ファイル・276件成功**（`page-badges.test.ts` の6件を追加）。
- `npm run build`：成功。
- ブラウザ実測（`npx next start -p 3457` の本番モード、固定データ画面 `/generator/uipreview-temp`）：
  - 1440×900：大プレビュー522px、ページ縦スクロール0、横スクロール0、ボトムナビ・フッターなし。
  - プレビューのクリックで調整対象が `artist` / `text` / `track` へ切り替わることを確認（おすすめ曲名の個別選択は維持）。
  - 文字要素リストの行クリックで調整対象が `artist` になることを確認（見出しと現在値を1つの選択面にした後も同じ）。
  - タブ3つ（情報修正／背景設定／共通設定）がそれぞれ正しい内容を出すことを確認。
  - 390×844で読み込むと、字間欄と「範囲：」行が消え、注記だけが残ることを確認。
  - 編集画面以外の3経路でボトムナビ・フッター・`pb-36` が残ることを確認。

### 11-6. 未確認

- **実Googleログイン下の実データでの通し確認。** ロックを取得した状態でしか出ない要素（文字要素の✎ボタン、`TargetStatus` の保存ボタン、サムネイルの「未保存」「他が編集中」バッジ）は、固定データ画面では描画されない。`derivePageBadges` は単体テストで6件確認したが、画面での見え方は未確認。
- 検証用のローカル本番プレビューを認証迂回つきで起動する設定は、この環境の安全確認で拒否されたため使えていない。実データでの確認には、利用者のブラウザか、Codex側で起動しているプレビューが要る。
- iPhone／iPad実機Safari、複数端末での同時編集、Chrome以外のブラウザ。
- consoleには認証由来のエラー（AuthError／401／500）が出るが、これは3457のプレビューにセッションが無いことによるもの。UI由来のエラーは出ていない。**セッションのある状態でのconsole確認は未実施。**

### 11-7. Codexへの申し送り

- **`.next` を再ビルドした。** 3456で動いている本番プレビューは別プロセス（Codex側の起動）で、そのプロセスの `.next` を差し替えている。3456の画面が古い／不安定に見える場合は、再ビルド後に起動し直してほしい。**プロセスは止めていない。**
- `components/BottomNav.tsx` と `app/layout.tsx` に手を入れた。UIの担当範囲の外に見えるが、編集画面の縦を確保するために必要だった変更で、**利用者の承認を得ている**（2026-09-07）。影響は `isImmersiveRoute()` が真になる `/generator/<id>` だけに閉じている。
- `TargetActions` は残してあるが、使っているのは `StructureDialog`（並び順モーダル）だけになった。編集画面は `TargetStatus` ＋ `RestoreControl` を直接使う。

## 12. 2026-09-07（第3セッション・続き）：全ページのPNG一括書き出し

### 12-1. 見つかった抜け

**統合版には全ページの一括書き出しがない。** 書き出しの入口は `GeneratorPreview` の「PNGを保存」「共有」だけで、
どちらも表示中の1枚が対象。`app/generator/`・`lib/generator/`・`tools/generator-lab/` のどこにも
ZIP生成のコードがなく、仕様書§7にも複数枚をまとめる記述がない。

**旧スタンドアロン版からの後退。** 旧版には「全部書き出す」ボタン（`tools/monthly-generator/editor/index.html:237`）と
`editor/js/zip.js`（無圧縮stored のみ）があった。統合時にこの機能だけが引き継がれていない。
現状ではMonthly 1か月ぶん9〜14枚を、サムネイルで選び直して9〜14回押すことになる。

利用者の指示により、**UI・逐次描画・進捗・中止までをClaude Code側で用意し、ZIPのまとめ役をCodexが実装した。**

### 12-2. 用意したもの

| ファイル | 内容 |
| --- | --- |
| `app/generator/bulk-export.ts` | 新規。`buildArchiveEntries()`（検査→描画の2段、1枚ごとに `releaseCanvas`、中止対応）、`pngFileName()` / `archiveFileName()`、`BulkExportBlocked` / `BulkExportAborted`、`getArchivePacker()`（ZIP32・stored・UTF-8名・CRC32） |
| `app/generator/BulkExportButton.tsx` | 新規。見出し行の「全ページを書き出す」。進捗と結果は既存の状態帯へ流し、実行中は同じボタンが「書き出しを中止」になる |
| `app/generator/[id]/GeneratorWorkspace.tsx` | 見出し行へボタンを追加（文書単位の操作なので、ページ単位の出力ボタンとは分けた） |
| `app/generator/GeneratorPreview.tsx` | 1枚書き出しのファイル名を `pngFileName()` に寄せ、一括と規則を1か所にした |
| `lib/generator/__tests__/bulk-export.test.ts` | 新規7件 |

`buildArchiveEntries()` は描画コアを直接持たず、`prepare` / `inspect` / `render` / `toBlob` / `release` を
呼び出し側から受け取る。画面なしでテストできるようにするためで、`app/generator/` の外は変更していない。

### 12-3. 決めたこと・守ったこと

- **出力ゲートは1枚書き出しと同じ。** 文書全体に未保存があればボタンを押せない（§8-3の判断を一括にも同じく適用）。
- **はみ出しがあるページの扱い**：全ページを先に検査し、**1枚でも警告があれば何も作らずに止め、対象の画像番号と理由をまとめて出す**。
  部分的に書き出して「9枚のはずが7枚」になる方が危険なため、この判断を採用し、仕様書§7へ明記した。
- **メモリ**：2400pxのキャンバスを持ち続けると落ちるため、1枚ごとに `releaseCanvas` する。失敗時も `finally` で解放する（テストで確認）。
- **中止**は各段の区切りで効く。描画中の1枚は最後まで進む。中止した場合はファイルを作らない。
- ファイル名は1枚書き出しと同じ規則（`monthly_26_08_02.png`）。まとめたものは `monthly_26_08.zip`。

### 12-4. 現在の見え方

見出し行の右端、「最新版を再読込」の隣に置く。文書単位の操作なので、ページ単位の
「PNGを保存」「共有」とは列を分ける。

**色は「PNGを保存」と同じ紫（violet-600）**にして、出力の操作だと分かるようにした。
大きさと形は見出し行のほかのボタンに合わせる（`min-h-9` / `px-3` / `text-xs` / 角丸12px）。

`getArchivePacker()` が `null` の間は押せない状態にし、理由を `title` に出す。
**このとき `opacity` で薄くしない。** 当初は無効時に不透明度0.4にしていたが、暗い背景では
ボタンの存在ごと見えなくなり、利用者が見つけられなかった。背景色だけを45%へ落として文字は読める
濃さを残し、「準備中」を隣の小さなラベルで添える形に直した。ラベル自体は常に「全ページを書き出す」で変えない。

まとめ役の実装後は値が返るため、「準備中」は消えて既存ボタンがそのまま動く。

### 12-5. Codexでの完了内容

1. **`getArchivePacker()` を実装。** 外部ライブラリなしで、ZIP32のstored形式、UTF-8ファイル名、CRC32に対応した。CRC計算は各Blobをストリームで読み、完成ZIPもヘッダーと元BlobをBlob partsで結合するため、PNG全体の追加コピーを避ける。
2. **はみ出しページは全体中止に決定。** 欠けたページを含むZIPを正常な一式と誤認させないことを優先し、仕様書§7へ追記した。
3. **Mac実機で2400px×14枚を受入。** Codex内ブラウザで約6.2〜6.3秒、対象レンダラー約337MBから最大410MB（増分約73MB）で完了し、クラッシュ・停止はなかった。iPhone実機Safariでの上限は引き続き未確認。

### 12-6. 検証

- `npx tsc --noEmit --incremental false`、`npm run lint`：成功。
- `npm test`：**17ファイル・283件成功**（`bulk-export.test.ts` の7件を追加）。命名規則、描画順、1枚ごとの解放、
  失敗時の解放、はみ出し時に何も描かずに止まること、中止、進捗の段階を確認した。
- ブラウザ実測（`/generator/uipreview-temp`、localhost:3457の本番モード）：

| 画面幅 | 見出し行 | 大プレビュー | ボタンのはみ出し | 横スクロール |
| --- | ---: | ---: | --- | ---: |
| 1440×900 | 36px（1行） | 522px | なし | 0 |
| 1280×800 | 36px（1行） | 422px | なし | 0 |
| 1024×768 | 72px（2行） | 397px | なし | 0 |
| 390×844 | 137px（3行） | 330px | なし | 0 |

  ボタンは押せない状態で、`title` に理由が出ること、背景色が「PNGを保存」と同じ色相
  （`rgb(124,58,237)` の45%）で `opacity` が1のまま読めること、隣に「準備中」ラベルが出ることを確認した。
  高さ36px・文字12px・角丸12pxで、見出し行のほかのボタンと揃っている。

- **途中で見つけて直した不具合**：ボタン群に `shrink-0` が付いていたため、3つ目を足した時点で
  390px幅ではボタンが画面外へはみ出し、押せなくなっていた（`overflow-x: clip` のため横スクロールも出ず、
  気づきにくい）。`shrink-0` を外して折り返すようにした。1440／1280では1行のままで変化はない。
- Codex内ブラウザの固定データで、2400px×2枚と最大想定の14枚を実際に一括書き出しし、いずれも完了表示を確認した。14枚は3回計測して約6.1〜6.3秒。OS側で特定した対象レンダラーを実行中に1秒間隔で採取し、約337MBから最大410MB（増分約73MB）だった。逐次解放後もクラッシュ・停止はない。これはMac実機上のChromium系ブラウザでの結果で、iPhone実機Safariの確認を代替するものではない。
- 実Monthly文書のRelease Master由来Time 10件をversion 4〜13として共有保存し、画像2〜10の9枚を4.8秒で一括書き出しした。ダウンロードされたZIPは67,754,850バイト。`unzip -t`で全9件のCRCが正常、ファイル名は`monthly_26_08_02.png`〜`monthly_26_08_10.png`、全画像が2400×2400だった。3×3一覧の目視でも欠落・空白・明らかな文字切れはなかった。
- `bulk-export.test.ts` は7件のまま、旧「未実装」テストをstored形式、CRC32、UTF-8名、中央ディレクトリを確認するテストへ置き換えた。

---

## 13. 2026-09-08：Weekly（NEW RELEASE WEEK）の設計

利用者の依頼で、毎週金曜の新譜紹介をジェネレーターに載せるための設計を起こした。**コードは1行も変えていない。**
追加したのは `docs/generator-weekly-design.md`（設計の正本）と、`docs/codex-generator-handoff.md` への依頼1節のみ。

### 利用者の決定（2026-09-08）

1. データ源は**Release Masterの日付でその週を全件読み、メイン5枚とその他は画面で振り分ける**。シートに週用の列は追加しない。
2. **表紙を含めて7枚**すべてツールで作る（Monthly／Japanは表紙を作っていないが、Weeklyは作る）。
3. 機能契約（`model.ts`・取り込みAPI）の実装は**Codex**。UI・描画はそのあとClaude Code。

### 設計上の要点

- **DBのマイグレーションは不要。** `series`の`check`は既にweeklyを許容し、`unique (series, period_start, period_end)`が
  同一週の二重作成を防ぐ。ページ種別を検証しているSQLは無い。
- **`generator_structure_save` は「各ページの`itemIds`件数が変わらない」ことを要求している。**
  そのため「その他→メイン5枚へ**移す**」操作は現行APIでは必ず`INVALID_INPUT`になる。
  選定を**入れ替え（swap）**として定義すれば件数が動かず、**APIもマイグレーションも無改造で成立する**。
  UI側も「枠へドロップ＝その枠にいた作品がリストへ戻る」という見た目にする。
- `ItemContent`・`GeneratorTheme`は**変更不要**。評価文は空文字、おすすめ曲は`show.track: false`、波は`useWave: false`で作る。
  → Monthly側の保存・復元・ローカル復旧の契約に触らずに済む。
- `canvas-preview.ts` の `no: pageIndex + 2` はMonthlyの「表紙を作らない」前提が焼き込まれた箇所で、weeklyでは`+0`にする必要がある。
- 書き出し名は `weekly_26_W35_00.png` ／ `weekly_26_W35.zip` を提案（現行規則だと同じ月の各週が区別できない）。**Monthly側の命名は変えない。**

### 維持した機能契約

コードを変更していないため、本文の自動行送り、`bodyLeadMode`の互換、iPhoneの字間UI非表示、
保存・ロック・履歴・復元・ローカル復旧の不変条件はすべて現行のまま。

### 未確認・止まっている点

- **表紙の書体`Alternate Gothic No2 D`がGoogle Fontsに無い。** 現行`fonts.mjs`はOswaldとNoto Sans JPだけを読み、
  Oswaldが当たらなければ例外で描画を止める設計。セルフホストか代替書体かの判断が要る。
- **版面の実測値が足りない。** ジャケットのy・各行のベースライン・表紙の`Strip_1`〜`_5`の座標・
  Other Releasesの段組が未実測。Figma接続の認証がこのセッションになく、実測できなかった。
- 自動テスト・ビルドは実行していない（コード変更が無いため）。

### 2026-09-08 追記：Figmaで版面を実測

`Post-images`（`fPJXS1TvmBhHCX9E2zme4i`）の`Weekly`ページを実測し、設計文書 §6.1〜6.3を推測から実測値へ差し替えた。

- **作品面（`2026_W-1`）は全数値が確定。** 内枠(200,50)800×1100／ジャケ(200,50)800×800／
  `Album`(224,880)752×240・gap44／作品名 Oswald Regular 54・字間−1.08px(−2%)・行送り72・y904／
  アーティスト Oswald ExtraLight 42・行送り48・y980／メタ帯 Oswald Light 32・UPPER・要素間16px・y1064。
  区切りは **`・`（中黒）**で、Monthlyと同じだった。罫・パネル塗りは無い。
- **表紙（`2026_W-0`）の構成が確定。** 縦帯は各240×1200が5本で、左から `4 2 1 3 5`（1位が中央）。
  ロゴは(450,1023)300×176.66＝**下端0**で、docs/10の「下端0」を裏付けた。週タイトルの枠は(408,499)383×217。
- **Other Releases（`2026_W-6`）は1段組。** 内枠は作品面と同じ(200,50)800×1100、見出し枠(200,50)800×172、
  本文枠(240,222)**720×897**に1テキスト。2段組ではない。
- **前提の訂正：Weeklyも`Backwave`を敷いている。** 当初「波は使わない（`useWave: false`）」と書いたのは誤りで、
  取り込みは`useWave: true`にする。設計文書と`docs/codex-generator-handoff.md`の該当箇所を直した。
- **未取得：** 表紙`overlay`の塗り、週タイトルの実書体指定、Other Releasesの`Rectangle 12`の塗り・角丸、
  見出しと本文の行送り。FigmaのStarterプランのツール呼び出し上限に当たったため。上限回復後に4回ほどで埋まる。

## 14. 2026-09-08：Weekly UI実装の着手、WEEK列の発見、実装方針の確認

Koheiの依頼でWeekly UI実装に着手。着手直後にFigma MCPを試したがStarterプランのレート上限は未回復（Codexが§13で当たったのと同じ）。

### Koheiに確認・回答した4点

1. **表紙書体 `Alternate Gothic No2 D`**：セルフホスト方針で合意。Koheiから「自分で所有しているフォントファイルを使う形か」と質問があり、そのとおりと回答。ただし商用書体のためWeb埋め込み権がデスクトップ用ライセンスに含まれるとは限らない旨を伝え、Figma側の提供元（Adobe Fonts経由なら別解あり）の確認を依頼中。**フォントファイルの到着待ち。**
2. **洋楽4＋邦楽1の強制**：不要と決定。理由はKoheiの回答から後述のWEEK列発見につながった。
3. **長い作品名（内枠800pxに入らない場合）**：**字間を自動で詰める**で決定。実装時は下限を設け、それでも収まらない場合ははみ出し警告でPNG生成を止める（§6.4の方針を踏襲）。
4. **表紙背景写真の運用**：Koheiの回答から「その週の金曜日が属する暦月の背景を使う」と解釈して進める（未確定なら要修正）。

### 重要な発見：Release Masterに`WEEK`列が実在した

「洋4邦1を強制するか」への回答（「release masterで該当週にWEEK列が採用となっているものです」）から判明。`scripts/check-headers.ts`でO列（index 14）が`"WEEK"`であることを確認し、実データ1218行を確認したところ値は`採用`／`掲載`／`不採用`の3種（`M/J採用`と同じ語彙）。

設計文書（`generator-weekly-design.md` §3・§9-4）の「Weeklyの採用概念はシートに無い」という前提が誤りだった。現行の`lib/generator/source.ts`の`selectWeeklyAlbums()`（洋4邦1ヒューリスティック、Codex未コミット）はこの列を知らずに書かれており、`不採用`の除外もしていない。

詳細・修正案は[Weeklyの設計 §12](./generator-weekly-design.md#12-2026-09-08追記week列の発見設計の前提が変わった)、Codexへの依頼は`docs/codex-generator-handoff.md`へ記録した。**Koheiの指示で、この修正はCodexへ差し戻す（従来の分担どおり）。**

### 実装したもの（安全に確定できる範囲のみ）

- `tools/generator-lab/core/pages.mjs`：`toWeeklyDrawData(slot)`を追加。Weeklyの作品面には評価文・RECOMMEND帯が無い（設計書§1・§6.1）ため、既存`toDrawData`から`body`／`rec`／`bodyLeadMode`／`bodyMaxLead`を落とした最小形。`meta`はMonthlyの`metaBand()`をそのまま流用（曲数・総尺・ジャンル・国、区切り「・」、UPPER、要素別show/typography対応まで同一と設計書§6.1で確認済み）。`[EP]`は落とさない（取り込み時点で保持済みの前提）。
- テスト4件を`tools/generator-lab/test/pages-check.mjs`へ追加（body/rec不在の形、metaBand共用、EP保持、show非表示時の空文字化）。`node --test tools/generator-lab/test/*.mjs`は全件成功。

### あえて実装しなかったもの・理由

- **`Layout`への`weekly-v1`のセル・書体定数、`Render.drawWeeklyFeature()`は未実装。** 設計書§6.1のy座標（作品名904・アーティスト980・メタ帯1064）はFigma上の「箱の上端＋高さ」の生データで、キャンバスの`fillText`ベースラインへ変換するには縦方向トリム設定（cap-height基準か等）の確認が要る。参照画像なしで変換式を推測して実装すると、Monthly／掲載枠のときに実施した「figma.pngを実測してベースラインを確定する」方法（`measure/layout_of.js`）を経ずに版面を作ることになり、必須条件（画面と書き出しの一致）を満たせないまま進むリスクが高い。**Koheiに`2026_W-1`の2倍PNG書き出しを依頼済み**（`tools/generator-lab/reference/weekly-feature.png`を想定）。到着後、同じ実測方法で確定させる。
- `lib/generator/canvas-preview.ts`のweekly対応も見送った。Codexの現行スタブ（weekly kindはnullを返す）は、`Render.drawWeeklyFeature()`が無い状態で`feature`/`cover`/`others`を通してしまうと、`render.mjs`の`drawPage()`が未知kindを`drawListed`（Monthlyの掲載枠2面レイアウト）として誤描画してしまう安全弁になっている。描画関数ができるまでこのスタブは維持する。

### 未確認・次の担当者が行うこと

- `Layout.WEEKLY`のセル・書体定数と`Render.drawWeeklyFeature()`：参照画像到着後、`measure/layout_of.js`と同じ方法で実測してから実装する。
- 表紙・Other Releasesの実装：Figmaレート上限の回復待ち（overlay塗り、週タイトル書体、Other Releasesの塗り・角丸・行送り）。フォントファイルの到着も必要。
- `lib/generator/source.ts`のWEEK列対応：Codexへ依頼済み（`codex-generator-handoff.md`参照）。この修正が終わるまで、実データでのWeekly取り込み・選定UIの実装は本格着手しない（データの前提が変わるため）。
- 本ターンでは`npx tsc --noEmit --incremental false`／`npm run lint`／`node --test tools/generator-lab/test/*.mjs`（全件成功）／`npm test -- --reporter=dot`（19ファイル・314件成功）／`npm run build`（成功）を実行。

## 15. 2026-09-08（続き）：実物投稿7枚を受領、feature版面をpixel検証で確定・実装

Koheiから実物投稿7枚（2026 WEEK 36、`tools/generator-lab/reference/2026#36/2026_W-0.png`〜`_6.png`、
すべて2400×2400）と、表紙書体`Alternate Gothic No2 D`のフォントファイルを受領した。

### 重要な訂正：罫・パネル塗りは「無い」ではなく「ある」

設計文書§6.1は「罫・パネル塗りは無い」としていたが、実物5枚（`W-1`〜`_5`）を画素単位で実測すると、
**Monthlyとまったく同じ規則**（各セルの外側6px白罫、黒系60%パネル。パネル色は投稿ごとに色相が違う＝
背景に応じた「黒を乗算」方式）が使われていた。原因はFigmaのノード検査が親フレームの効果を辿れていなかったと見られる。
実測値は`generator-weekly-design.md` §6.1・§12に記録した。

### 実装したもの

- `tools/generator-lab/core/layout.mjs`：`Layout.WEEKLY`を追加（セル・ベースライン・字体・シャドウの実測値一式）。
- `tools/generator-lab/core/render.mjs`：`Render.drawWeeklyFeature()`（作品面の描画）と`Render.fitWeeklyTitle()`
  （内枠752pxに収まらない作品名を字間で自動的に詰める。Koheiの決定）を追加。
- `tools/generator-lab/test/weekly-check.mjs`（新規）：8件。`Layout.WEEKLY`の値、`fitWeeklyTitle`の3分岐
  （収まる／詰めて収める／下限でも収まらずoverflow）、`toWeeklyDrawData`の形を検証。

### 検証方法と結果

Ellie Goulding／I Know Too Muchのデータで`Render.drawWeeklyFeature()`を実際に描画し、実物`2026_W-1.png`と
同じ手法（白インクの画素プロファイル）で測定・比較した。

- インク位置は1px以内で一致（作品名y948→950、アーティストy1025→1026、メタ帯x335→335など）。
- 赤＝実物／緑＝自作の重ね合わせで、罫・タイトル・アーティスト・メタ帯がほぼ完全に一致（縁の色滲みのみ、通常のアンチエイリアス差）。

### 実装中に見つけて直した不具合

`fitWeeklyTitle`の二分探索が逆向きだった（収まる側に収束すべきところ、baseTrackingに向かって収束していた）。
最初のテストで「明らかに752pxを超える53文字のタイトルが字間据え置きで“収まる”」と出たため発覚。
`lo`（収まる側）と`hi`（収まらない側）の更新方向を入れ替え、返り値も`hi`から`lo`へ修正した。
修正後、テストで「返ってきたtrackingで実際に収まり、それより少し緩めると収まらない」という境界性まで検算している
（この検算が無いと同種の回帰は再発しても気づけない）。

### あえて実装しなかったもの・理由

- **`lib/generator/canvas-preview.ts`のweekly対応は見送った。** `drawWeeklyFeature`は動くが、これをアプリの
  プレビュー・サムネイル・一括書き出し（`GeneratorPreview.tsx`／`PageNavigator.tsx`／`BulkExportButton.tsx`／
  `runtime.tsx`の4箇所）へ配線する作業がまだ残っている。`cover`／`others`の描画が無い状態で配線すると、
  weekly文書の一部ページだけ描画できて一部できない、という中途半端な状態を作り込むことになるため、
  表紙・Other Releasesの目処が立ってからまとめて配線する方が事故が少ないと判断した。
- 表紙・Other Releasesの実装は引き続き保留。表紙はフォントの入手経路確認待ち（`generator-weekly-design.md` §9-1）、
  Other Releasesは行送り等の書体詳細がFigmaレート上限で未取得（§9-2）。

### 検証コマンド

`node --test tools/generator-lab/test/*.mjs`（44件成功）／`npx eslint tools/generator-lab`（成功）／
`npx tsc --noEmit --incremental false`（成功）。`npm run build`は今回の変更が`.mjs`のみのため未実行
（前回セッションで成功確認済み、コード変更なし）。

### 次の担当者が行うこと

1. `lib/generator/canvas-preview.ts`の`feature`対応（`no: pageIndex`のweekly分岐含む）と、上記4ファイルへの配線。
2. 表紙の書体：入手経路の確認結果を受けて`fonts.mjs`の読み込み経路を拡張するか、Adobe Fonts埋め込みへ切り替える。
3. 表紙・Other Releasesの実測（Figmaレート上限の回復を待つか、実物投稿PNGでの実測を試す。今回の`feature`と同じ方法が使える見込み）。
4. `lib/generator/source.ts`のWEEK列対応（Codexへ依頼済み、`docs/codex-generator-handoff.md`参照）が終わるまで、
   実データでの通し受入（作成→取り込み→編集→保存→書き出し）は本格着手しない。

## 16. 2026-09-08（Codex継続）：Weeklyを統合画面へ接続

週間上限で中断したClaude Codeの作業を引き継ぎ、Weeklyを取り込みから7枚書き出しまで統合画面へ接続した。

### 実装したもの

- Release Masterの`#`列を週番号の正本として読み、対象金曜までの土曜〜金曜にある`WEEK=採用`をfeature、`WEEK=掲載`をOthersへ取り込む。空欄・`不採用`は除外し、対象行の`#`が欠損・不正・複数番号の混在なら取り込みエラーにする。文書の識別期間は選択金曜〜翌金曜のまま保持する。
- `cover`／`feature`／`others`をプレビュー、サムネイル、クリック判定、はみ出し検査、単枚PNG、全ページZIPへ接続した。未知kindのMonthly掲載面フォールバックは廃止した。
- 表紙の5ジャケットはfeatureページ順から導出し、選定・並び順の変更へ自動追従させた。Release Masterの`#`列を見出し・表紙・PNG／ZIP名に使い、年だけは対象金曜のISO週年を使う。
- ハブへWeeklyと金曜入力を追加し、`weekly_YY_Www_00.png`／`weekly_YY_Www.zip`の名前で書き出す。
- 情報修正はfeatureで作品名・アーティスト・曲数／総尺・ジャンル・国、Othersで作品名・アーティストだけを表示する。Othersは最大30タブを並べず作品選択ドロップダウンにした。
- 並び替え画面でfeatureの順序変更、Othersの順序変更、featureとOthersのswapを行える。ページごとの件数は変えず、既存の`generator_structure_save`契約を維持する。
- カバー画像は文書に保存されたURLを正本として読み、Release Master再取得は旧文書の補完に限定した。再取得に失敗しても文書内URLで描画を継続する。

### 検証

- 固定Weekly文書を一時プレビュールートで開き、表紙、feature 5枚、Others、ページ番号0〜6、ページ別編集項目、swap候補を実ブラウザで確認した。横スクロールとbrowser consoleのwarning／errorは無かった。一時ルートは確認後に削除した。
- 共有DBを変更する操作はしていない。固定文書のためロックAPIの404表示は想定内で、編集操作と保存は実行していない。
- 自動テストではWEEK列の振り分け、空欄・不採用除外、`#`の欠損・不正・混在拒否、重複除去、上限、ISO週年、表紙とfeatureの連動、swapの件数不変、Weekly描画と警告、ZIP名を追加確認した。
- 2026-09-09に週境界をNew Music Fridayの運用どおり土曜〜金曜へ確定し、`#`列を型・API・文書の`period.weekNumber`・表紙・見出し・ファイル名へ接続した。境界テストは直前金曜と翌土曜を除外し、土曜と対象金曜を含む。
- 同日の実Release Master読み取りではW35がfeature 5件＋Others 26件、W36がfeature 5件＋Others 30件で、全件のジャケットURLを取得できた。最新検証はアプリ19ファイル319件、描画コア58件、型検査、lint、本番ビルドが成功した。
- 実共有W36文書を作成し、swap保存・構成復元・作品保存・作品復元をversion 1〜5として確認した。並び順のHTTP入力検証をWeeklyの表紙0件／Others最大60件へ対応し、DB側の「ページ件数不変」検証は維持した。
- `weekly_26_W36.zip`（48,342,938 bytes）を実ブラウザで生成し、全7枚のCRCと2400×2400寸法を確認した。表紙・メイン・Othersも目視した。
- iPhone 17 Pro／iOS 26.3 Simulatorで縦画面を確認し、日本語システムフォントが無い環境向けに描画用Noto Sans JPを編集UIでも使用した。狭幅で警告帯が1文字ずつ折り返す問題も縦積みへ補修した。横向き相当844×390・coarse pointerでは字間UI非表示と横オーバーフローなしを確認した。
- 最新検証はアプリ19ファイル320件、描画コア59件、型検査、lint、本番ビルドが成功した。

### 残件

- 接続された物理iPhoneが無かったため、実機Safariでのスリープ復帰、連続PNG／ZIP、メモリ負荷は未確認。Simulatorとタッチ対応ブラウザエミュレーションは確認済み。
- commit、push、デプロイを行い、公開環境でGoogleログイン後にW36文書を開けることを確認する。

## 17. 2026-09-08（利用制限からの復帰）：表紙・Other Releasesの実測を完了、Codexの統合作業を検証

§15の続き。中断中にCodexが週間上限で止まった作業を引き継ぎ、統合（`canvas-preview.ts`・`runtime.tsx`・ハブ・プレビュー・ナビゲーション・一括書き出し）まで完了させていた（`docs/generator-ui-implementation.md` §16「Codex継続」）。復帰後、自分の担当だった表紙・Other Releasesの実測を完了させ、Codexの統合結果を検証した。

### 完了させたもの（自分の担当分）

- 表紙・Other Releasesを実物投稿（`tools/generator-lab/reference/2026#36/2026_W-0.png`・`_6.png`）で画素単位実測し、`Layout.WEEKLY.COVER`・`Layout.WEEKLY.OTHERS`・`Render.drawWeeklyCover`・`Render.drawWeeklyOthers`を実装（中断前に着手済みだったものを完成）。
  - 表紙: 帯オーバーレイの色（🟡単一投稿からの推定）以外はすべて実測値。週タイトルは中央揃え（設計時の左寄せ座標は誤り、§12参照）。ロゴは既存アセットを画像として描画。
  - Other Releases: 見出し・本文フォントサイズを実測（71px／29px）。**行送りをKoheiの指示どおり件数に応じて自動的に詰める／広げる**実装（`Layout.WEEKLY.OTHERS.layoutFor`、Monthlyの本文と同型）。
  - 表紙書体`Alternate Gothic No2 D`をセルフホストで統合（`tools/generator-lab/assets/`、`fonts.mjs`にMonthly/Japanを巻き込まない設計で追加）。
- テスト21件を`tools/generator-lab/test/weekly-check.mjs`へ追加。
- `docs/generator-weekly-design.md` §6.2・§6.3・§9を実測値で更新。

### Codexの統合結果の検証

- `npx tsc --noEmit`／`npm run lint`／`node --test tools/generator-lab/test/*.mjs`（58件）／`npm run build`：すべて成功。
- `render.mjs`の`drawPage()`が`cover`／`feature`／`others`を自分の担当した各関数へ正しく振り分けていること、未知kindは例外を投げる（Monthlyの掲載枠へ誤フォールバックしない）ことを確認した。
- `runtime.tsx`がロゴアセットを正しく読み込み、`images.logo`として渡していることを確認した。

### 見つけた不具合（2026-09-09にCodexで解消）

- `source.test.ts`の境界fixtureを土曜〜金曜へ揃え、失敗を解消した。
- Koheiの説明に基づき、週の抽出窓をNew Music Fridayの土曜〜金曜へ確定した。Release Masterの`#`列を週番号の正本として取り込み・保存・表示・命名へ接続し、説明文も統一した。

いずれも`lib/generator/`は変更していない（担当領域の外のため）。

### 検証コマンド

復帰時点の検証は`npx tsc --noEmit --incremental false`／`npm run lint`／`node --test tools/generator-lab/test/*.mjs`（58件成功）／`npm run build`（成功）。その後のCodex修正を含む最新結果は§16の検証追記を正とする。

## 18. 2026-09-09：表紙オーバーレイ色の確定（Codexと並行、描画側のみ）

Codexが機能側（取り込み・テスト）を進めている間に、干渉しない描画側の残件を1つ片づけた。
変更したのは`tools/generator-lab/`だけで、`lib/generator/`・`app/`・API・DBには触れていない。

### 背景

`docs/generator-weekly-design.md` §6.2のオーバーレイ色は、実物投稿1枚の白背景部分からの逆算で
`rgba(0,63,198,0.6)`とし「🟡他週の実物で検算要」のまま残っていた。

### 確定した値

**`#0040C7` の不透明度60%（＝`rgba(0,64,199,0.6)`、通常の重ね方で乗算ではない）。** KoheiからFigmaの原本値を受け取り、
実物投稿でも独立に裏付けた。当初の逆算値は各成分が1ずれていた。

裏付けは画素回帰による。表紙の帯は各ジャケットを240×1200へcover-fitしたものだが、同じジャケットが
作品面（`2026_W-1`〜`W-5`）のセル(200,50)800×800に無加工で写っているため、両者で`dst = (1-a)·src + a·C`を
立てて最小二乗で解ける。週タイトル2行と毛筆ロゴはオーバーレイの上に描かれるので除外し、再標本化のずれを
避けるため原寸側が平坦な画素だけを使った。

- 5本中4本が**α=0.599〜0.602、C=(0, 63.5〜64.1, 198.6〜199.2)**＝`#0040C7`@60%に一致。
  285,461画素／チャンネルでの平均残差**1.2階調**。
- 残る1本（帯index1＝2位の作品）は縦位置`v0=0.000`・倍率`1.000`と完全一致のまま、**横の切り出しだけ中央40%ではなく18.4%**。
  実物投稿が手作業で作られたことによるトリミング差で、オーバーレイの値とは無関係と判断した。

### 変更したファイル

| ファイル | 変更 |
| --- | --- |
| `tools/generator-lab/core/layout.mjs` | `WEEKLY.COVER.OVERLAY.color`を`rgba(0,64,199,0.6)`へ。出典と裏付けをコメントに記録 |
| `tools/generator-lab/measure/overlay-of.mjs` | 新規。検算スクリプト（PNGデコード＋画素回帰）。`node tools/generator-lab/measure/overlay-of.mjs [参照フォルダ]` |
| `tools/generator-lab/test/weekly-check.mjs` | 定数の回帰テストを1件追加（58→59件） |
| `tools/generator-lab/reference/README.md` | 受領済みファイルの一覧と、存在しないスクリプトを指していた実測手順を差し替え |
| `docs/generator-weekly-design.md` | §6.2の表と🟡注記、§9-2、更新履歴 |

`app/generator/runtime.tsx`は`layout.mjs`を直接importしているため、アプリ側の描画にも追加変更なしで反映される
（オーバーレイ色の定義はこの1か所だけで、複製は無い）。

### 検証

`node --test tools/generator-lab/test/*.mjs`（59件成功）、`npx tsc --noEmit --incremental false`、`npm run lint`：いずれも成功。
`node tools/generator-lab/measure/overlay-of.mjs`で上記の回帰結果を再現できる。

### 未確認・Codexへの引き継ぎ

- 実ブラウザでの表紙の目視確認は未実施（1階調の色差なので画面での識別は困難、数値と回帰テストで担保している）。
- `npm test`／`npm run build`は、Codexが`lib/generator/`を編集中のため実行していない。区切りのついた時点で通してほしい。
- 設計文書§9-3「表紙の背景写真は金曜日が属する暦月の背景を使う」は**Koheiの最終確認待ちのまま**。

## 19. 2026-09-09：背景の合成をLuminosity・不透明度50%へ（実物一致を確認）

Weeklyのwaveが実物投稿と合わない件を追い、**waveが月替わりの素材**であること（同梱`wave.png`は2026年8月版、
参照画像は9月版）と、**合成がLuminosity・不透明度50%**であることをKoheiの説明で確定し、実測で裏付けた。

### 経緯と根拠

1. 参照画像7枚の背景の明暗パターンは互いに相関1.00だが、同梱`wave.png`とは0.13しかなかった。
2. Koheiから9〜12月のwaveを受領。9月版で解き直すと相関0.9994へ。ただし**チャンネルごとの実効不透明度が
   0.25/0.68/0.45とばらけ**、「色のまま50%」では説明できなかった。
3. Rec.601の重み（0.3/0.59/0.11＝W3CのLum）でグレー化すると3チャンネルとも**0.497〜0.500**。
   Koheiの回答「waveにLuminosityがかかっている」と一致した。
4. W3C Compositing 1のLuminosityで合成し直すと、作品面5枚は残差**平均0.34階調・最大2**。

### 変更したファイル

| ファイル | 変更 |
| --- | --- |
| `tools/generator-lab/core/layout.mjs` | `BACKGROUND`を`{ waveOpacity: 0.5, waveBlend: 'luminosity' }`へ。旧コメント（「50%は波PNGのαに焼き込み済み」）を差し替え、月替わり素材であることを明記 |
| `tools/generator-lab/core/render.mjs` | `drawBackground()`で`globalCompositeOperation`を設定。素材のαを測って不透明度を補正する`waveAlphaOf()`を追加。表紙のオーバーレイに残っていた🟡コメントも解消済みへ更新 |
| `tools/generator-lab/background-check.html` | 新規。実物投稿と`Render.drawBackground()`の出力を画素比較する検証ページ |
| `tools/generator-lab/test/layout-check.mjs` | 定数の期待値を更新 |
| `docs/generator-weekly-design.md` | §6.1の背景行、§6.5（新規）、§9-3の書き換え、更新履歴 |
| `docs/codex-generator-handoff.md` | 月別waveの管理・自動適用の依頼を追加 |

### 検証

- 実ブラウザ（`generator-lab`サーバ8778、`background-check.html`）で作品面5枚**平均0.24〜0.26階調・最大2〜4**、
  Other Releasesのみ平均1.85・最大11。
- `node --test tools/generator-lab/test/*.mjs`（59件成功）、`npx tsc --noEmit --incremental false`、`npm run lint`。

### 未確認・引き継ぎ

- 素材の世代差（カラー原版α=255／旧方式α=128焼き込み）は`Render.drawBackground()`のα補正で吸収した。
  実ブラウザで両世代とも実効50%との差は平均0.27階調。8月のカラー原版をもらう必要はなくなった。
- **🟡 Monthly／Japanの見た目は変わる。** 通常合成では地の色の彩度が半分に薄まっていたのが、
  Luminosityでは保たれる。くすんだ色はほぼ同じ、鮮やかな色ほど差が大きい
  （波の明度100で`#475569`→わずか、`#B21555`は`#8b3d5d`→`#be2161`）。Monthly実物との見比べはKoheiの確認待ち。
- Other Releases面の残差1.85は、地の色でも不透明度でも説明できない差が残っている（§6.5の🟡）。
- 月別waveの保管・自動適用は機能側の設計。`docs/codex-generator-handoff.md`へ依頼を書いた。
- `npm test`／`npm run build`は、Codexが`lib/generator/`を編集中のため未実行。

## 20. 2026-09-09：月別waveの保管と自動適用

Koheiの決定（waveは月替わり、原版は未加工で渡す、投稿に応じて正しい波が出るようにする）を実装した。

### 決めた形

**原版は加工せずに受け取り、こちら側でグレースケールへ変換してリポジトリに置く。**
背景の合成はLuminosityで波の輝度しか使わないため、色を落としても出力は変わらない
（実測：変換後とカラー原版の差は平均0.18階調・最大1）。容量は約1/3（9.1MB→2.86MB）になる。
半分の解像度も試したが、背景に平均1.4階調の差が出るため2400pxのまま維持した。

| ファイル | 変更 |
| --- | --- |
| `tools/generator-lab/make-wave.mjs` | 新規。原版→8bitグレースケールPNG（`assets/waves/wave26MM.png`）。PNGの読み書きは自前（依存を増やさない） |
| `tools/generator-lab/assets/waves/` | 新規。2026-08〜12。8月は同梱の旧`wave.png`から変換した |
| `app/generator/runtime.tsx` | `BUNDLED_WAVES`／`waveForMonth()`。`period.start`の月で自動選択。未登録月は直近の月へ寄せて`runtime.wave.exact=false`を返す |
| `app/generator/[id]/GeneratorWorkspace.tsx` | `GeneratorRuntimeProvider`へ`period`を渡す |
| `app/generator/[id]/Inspectors.tsx` | 共通設定に使用中の月を表示。未登録月は警告色で知らせる |
| `.gitignore` ／ `reference/README.md` | 参照画像と原版をGit管理外へ。READMEだけ追跡し、受け取ってからの手順を書いた |
| `tools/generator-lab/background-check.html` | 新規。実物との一致・素材のα吸収・変換前後の同一性を1ページで検証 |
| `tools/generator-lab/wave-blend-compare.html` | 新規。通常合成とLuminosityを並べて見るページ（Monthlyの見た目確認用） |

### 維持した機能契約

- `theme`のスキーマ、`generator_check_assets`、マイグレーションは変更していない。
- `theme.waveAssetId`（アップロードによる差し替え）は従来どおり優先される。
- 波を出すかどうかの`useWave`、合成済み背景画像`backgroundAssetId`の優先順も変えていない。

### 検証

- 実ブラウザ（8778番、`background-check.html`）：実物投稿との差は作品面5枚が平均0.24〜0.29階調、
  素材のα吸収は旧方式・変換後・カラー原版のいずれも実効50%との差0.26〜0.27階調、
  グレースケール変換の前後で平均0.18階調。
- `node --test tools/generator-lab/test/*.mjs`（59件成功）、`npx tsc --noEmit --incremental false`、
  `npm run lint`、`npm run build`：すべて成功。

### 未確認・引き継ぎ

- **Monthly／Japanの見た目の最終確認はKoheiが実施予定**（通常合成→Luminosityで地の色の彩度が保たれる）。
  `wave-blend-compare.html`で並べて見られるようにした。
- 実アプリでの月別自動選択の目視確認は未実施（共有文書が要るため）。ビルドと型検査は通っている。
- 月別waveをSupabaseへ移すか、「この文書はこの月」を保存できるようにするかは`docs/codex-generator-handoff.md`へ。
- `npm test`はCodexが`lib/generator/`を編集中のため未実行。

### 20-2. 同日追記：2026年1〜12月の原版を受領

- 全12か月を変換して`assets/waves/`へ（約32MB。原版は約98MB）。`BUNDLED_WAVES`も12か月ぶんに。
- **旧`assets/wave.png`を退役。** 8月の原版と比べると別加工版（平均輝度88.4／sd47.5、原版は112.8／39.6、
  相関0.9855）だったため、原版を正本とした。標準の波を使う`app.mjs`・`checks.mjs`・`recovery-checks.mjs`と
  検証ページはすべて`waves/wave2608.png`を見る。**8月のMonthlyは背景がわずかに明るく・柔らかくなる。**
- 9月の原版も受領し直したもので、実物投稿との残差は0.24〜0.29→**0.66〜0.71階調**に変わった（再書き出しの差）。
- αを焼き込んだ旧方式の素材は同梱をやめたので、`background-check.html`は検証用にその場で作って補正を試す。
- 再検証：テスト59件、`tsc`、`lint`、`npm run build`、`background-check.html`すべて成功。

## 21. 2026-09-09（Codex継続）：月別waveの実共有受入

Claude Codeの§19〜20を、実共有DBと統合画面で通し確認した。機能契約・スキーマ・API・DB・マイグレーションは
変更していない。

### 実共有文書

- W36 Weekly（`e5f18e71-e2c0-4d2c-98fb-d32f65292582`）は共通設定に
  「2026年09月の波を使っています」と表示された。出力サイズを一時的に1200pxへ変更してversion 7へ保存し、
  version 6の共通設定をversion 8として復元した。最終値は2400px、未保存0件、ロック0件。
- 2026年8月Monthly（`93df6cb5-6c42-41fb-9a53-07dff061aafa`）は
  「2026年08月の波を使っています」と表示された。同じ手順でversion 14へ保存し、version 13からversion 15として
  復元した。最終値は2400px、未保存0件、ロック0件。
- ブラウザの一時的な復旧コピーは両文書とも破棄し、検証用ロックも明示的に解放した。

### PNG／ZIP

- `weekly_26_W36.zip`：7枚、47,377,064 bytes。`00`〜`06`のCRCはすべて正常、全画像2400×2400。
  featureとOther Releasesを目視し、9月のwave、ジャケット、文字に欠落や明らかな切れがないことを確認した。
- `monthly_26_08.zip`：9枚、59,578,423 bytes。`02`〜`10`のCRCはすべて正常、全画像2400×2400。
  代表の採用面を目視し、8月のwave、ジャケット、本文、日本語に欠落や明らかな切れがないことを確認した。

### 設計判断と検証

- 月別waveは当面リポジトリ同梱を維持する。対象月の1枚だけをブラウザが取得でき、認証・共有Storage障害へ
  新たに依存しない。容量増加は今後の年次運用を見て再評価する。
- 使用月は`period.start`から導出する現行設計を維持する。意図的な別素材は既存の`theme.waveAssetId`で
  差し替えられるため、文書へ月を重複保存しない。
- `npm test -- --reporter=dot`：19ファイル320件成功。
- `node --test tools/generator-lab/test/*.mjs`：59件成功。
- `npx tsc --noEmit --incremental false`、`npm run lint`、`npm run build`：成功。
- 物理iPhone実機のスリープ復帰・反復PNG／ZIP負荷、3人・別端末の同時編集は未確認のまま。

## 21. 2026-09-09：和文書体をNoto Sans JPへ、Other Releasesの太さを補正

Koheiの2つの依頼（①Zen Kaku→Noto Sansの再吟味、②Other Releasesが太く感じる）に対して、
和文タイトルを含む実物投稿を受領して画素で照合し、両方を実装した。

### 「Oswaldで和文を打つと何が出るのか」への答え

- **このツール**：`family`が`'Oswald", "Noto Sans JP'`というスタックなので、和文グリフは**Noto Sans JP**が出る
  （メタ帯・RECOMMEND帯は300、Other Releases本文は400）。ただし作品名とアーティスト名だけは
  `TextEngine.isMixed`／`prepareMixed`で別指定（`titleJP`／`artistJP`）に切り替わる経路がある。
- **Figma**：Oswaldに和文グリフが無いのでOS側がフォールバックする。過去の検証では**YuGothic Bold**だった
  （`layout.mjs`の`TYPE.titleJP`コメント、docs/08 §4）。誰かが選んだものではない。
  今回の実測でも、実物のアーティスト名はYuGothic 400が+3.4%と最も近く、この記録と整合している。

### 測ったこと

`jp-font-check.html`（新規、`generator-lab`サーバ8778番）。実物の行を切り出し、候補で組んだものと
**インクの幅**と**塗りの量**で比べる。候補は本番と同じ4倍描画→縮小を通し、比較するウェイトは
すべて明示的に読み込む（読み込まないとブラウザが近い面や合成ボールドで代用し、測定が無意味になる）。

- **幅はどの候補も±1px以内で一致**。つまり版面・サイズは正しく、違うのは太さと字形だけ。
- 作品名：Noto Sans JP 400が**+0.4%**（Weekly）、**−4.3%**（Japan）。旧`Zen Kaku 700`は**+48.1%**（太すぎ）。
- アーティスト：Noto Sans JP 300が**−0.8%**（Weekly）、**+1.0%**（Japan）。旧`Zen Kaku 300`は**−25.4%**（細すぎ）。
- Other Releases：**欧文だけの行でも+21.6%**濃い。和文まじりの行も+19.7〜20.1%と同程度。
  → 和文固有の問題ではなく、SPEC §9.5のChrome由来のインクの濃さ。

**測り方でつまずいた点（次に測る人向け）**：インクの量は「地に対する明るさの合計」で数えるが、
地の明るさを切り出し全体で1つの値にすると、パネルの下の写真の明暗差で**地そのものをインクとして数えてしまう**。
Monthlyのサンプルでは実物の値が2倍近くに膨らみ、どの候補も−50%という嘘の結果になった。
**文字のまわりだけに絞ってから地を推定する**（`measureTight`）ようにして解決した。
候補側の箱を小さく取って和文の上下が切れているのにも同じ症状が出る。

### 変更したファイル

| ファイル | 変更 |
| --- | --- |
| `tools/generator-lab/core/layout.mjs` | `TYPE.titleJP/artistJP`と`WEEKLY.TYPE.titleJP/artistJP`を`Noto Sans JP` 400／300へ。`WEEKLY.OTHERS.TYPE.body`に`renderWeight: 350` |
| `tools/generator-lab/core/fonts.mjs` | `withRenderWeights()`が**Weeklyの書体指定も見る**ように。フォールバックスタックの**すべての書体**に、測る太さと描く太さの両方を要求する。和文の適用確認をZen Kaku→`TYPE.titleJP`基準へ |
| `tools/generator-lab/jp-font-check.html` | 新規。数値の照合と、実物と候補を並べた見た目の比較 |

`fonts.mjs`の修正がないと`renderWeight: 350`のNoto Sans JPが読み込まれず、ブラウザが近い面で
代用したまま静かに違う太さで描かれる（Weeklyの指定はもともと`withRenderWeights()`の対象外だった）。

### 維持した機能契約

- `renderWeight`は**描く太さだけ**を変える。字送り・折り返し・はみ出し判定は`weight`の測定のままで変わらない。
- 版面の座標、サイズ、字間、textCaseはいずれも変更していない。

### 検証

- `jp-font-check.html`で、Other Releasesの4行が補正前**+19.7〜+21.6%**→`renderWeight: 350`適用後**+4.5〜+8.0%**。
- 同じページで、Weeklyの作品面（`2026_W-5.png`）とJapanの採用枠（`Japan_2026_1-2.png`）の
  作品名・アーティストが**4か所すべて±4.3%以内**に収まることを確認。
- `checks.html`（`Fonts.loadAll()`を通る）が「比較できます」まで到達することを確認。
- `node --test tools/generator-lab/test/*.mjs`（59件）、`npx tsc --noEmit`、`npm run lint`、`npm run build`：すべて成功。
- 実共有W36文書のOther Releases 30件を統合画面で確認し、全行が枠内に収まり、折り返し・欠落・行数変化がないこと、
  最終行の`働くサバたち。 / サバシスター`が正常に描画されることを確認した。
- 実共有2026年8月Japan文書で、採用枠の`一張羅 / 小袋成彬, 5lack`、掲載枠の`祝おう`、
  別掲載枠の`°pbdb, 梅井美咲, 北村蕗`を確認した。はみ出し・欠落・コンソール警告はなく、version 12のまま、ロック0件へ戻した。

### 未確認・Koheiへの確認事項

- ウェイトは**作品名400／アーティスト300でKoheiが確定**（2026-09-09）。Monthlyの和文サンプルも受領し、
  Weekly・Japanの両方で裏付けが取れた（当初は「300か400か」を残していたが解消）。
- 実アプリでの採用枠・掲載枠・Other Releasesの和文目視は完了した。
- Monthly／Japanの**掲載枠**の和文（`Japan_2026_2-2.png`の`°pbdb, 梅井美咲, 北村蕗`）は実アプリで目視済みだが、
  参照画像との数値測定はまだ行っていない。採用枠と同じ`TYPE.artistJP`を使うため、必要なら追加で画素比較する。

## 22. 2026-09-09：対象月の波が無いときは書き出しを止める

レビューで挙げた指摘（未登録月の波でも黙ってPNGが出る）をKoheiの了承のうえ修正した。

### なぜ直したか

`BUNDLED_WAVES`は2026年の12か月だけで、2027年ぶんはまだ無い。この状態で2027年1月の文書を作ると、
`waveForMonth()`が直近の2026年12月の波を返して描く。**作品名もジャケットも正しく、背景の波だけが違う**ので、
出来上がりを見ても破綻していない。知らせていたのは共通設定タブの1行だけで、サムネイルのバッジにも
書き出しのゲートにも出ていなかった。この企画では作品名のはみ出し・行数超過・未保存はいずれも
「PNGを作らせない」で揃っているのに、ここだけ例外だった。毎年12月末が実質の期限になる構造でもある。

### 変更したファイル

| ファイル | 変更 |
| --- | --- |
| `app/generator/wave-month.ts` | 新規。`pickWaveMonth()`／`waveMonthWarning()`／`waveMonthLabel()`。**画像を持たない純粋なロジック**にして自動テストできるようにした |
| `app/generator/runtime.tsx` | `waveForMonth()`を`wave-month.ts`の薄い包みへ。`runtime.wave`に「本来使うべき月」を追加し、`waveWarnings()`を公開 |
| `app/generator/GeneratorPreview.tsx` | 警告一覧の先頭へ追加。既存の`blocked = !canExport || warnings.length > 0`にそのまま乗るので、**単枚PNGも止まる** |
| `app/generator/BulkExportButton.tsx` | 書き出しボタンの`reason`に追加。押せなくなり、理由がそのままtitleに出る |
| `lib/generator/__tests__/wave-month.test.ts` | 新規8件。対象月あり／未登録は直近の月／登録済みより前ならいちばん古い月／一覧が空／並び順が崩れた一覧／警告文の中身 |

警告文は「2027年1月の波がまだ登録されていません（いまは2026年12月の波で描いています）。
その月の原版を受け取って登録するまで書き出せません。」

### 維持した機能契約

- `theme.waveAssetId`（アップロードによる差し替え）があるときは警告を出さない。人が明示的に選んだ画像なので対象外。
- 既存のゲート（未保存・描画準備・ページ0件・描画警告）はそのまま。順序も変えていない。
- 波を出さない設定（`useWave: false`）のときも対象外。

### 検証

- `npm test`：**20ファイル・328件成功**（wave-month の8件を追加）。`npx tsc --noEmit`、`npm run lint`、`npm run build`すべて成功。
- 2026-09-09、共有DBを変更せず固定データ画面の対象月だけを一時的に2027年1月へ変えて実画面を確認した。
  警告文が表示され、単枚PNG・共有・一括ZIPがすべて無効になり、一括ZIPのtitleにも同じ理由が入った。
  確認後に固定データを2026年8月へ戻した。境界の挙動は単体テストでも固定してある。

## 23. 2026-09-09：レビューで残っていた3件を修正

いずれも「黙って違う絵が出る」類だったため、Koheiの了承のうえ3件とも直した。

| 直したもの | 何が起きていたか | どう直したか |
| --- | --- | --- |
| `render.mjs` の`waveAlphaOf()` | 画像全体を1×1へ縮めてαの平均を取っていたため、**一部だけ透明な波**（周囲を抜いた素材など）でも平均が下がり、その分だけ不透明度を上げてしまう＝全体が仕様より濃く出る | 8×8で見て、**全画素が同じαのときだけ**焼き込みαとして補正する。均一でなければ素材の透明をそのまま活かす意図とみなし、0.5をそのまま掛ける |
| `render.mjs` の`drawBackground()` | `globalCompositeOperation`は未対応の値を代入しても例外にならず黙って通常合成へ落ちる。エラーも警告も出ないまま、彩度の薄い旧来の見た目でPNGが出る | 代入後に読み返して、違っていたら日本語のエラーで止める |
| `make-wave.mjs` | アルファを読まずRGBだけをグレー化していたため、**透明部分を持つ原版**は透明だった場所が輝度0の黒い面になる。警告も出ない | αの最小・最大を見て、**場所によって違えば変換を中止**して書き出し直しを促す。全画素同じα（旧方式の焼き込み）なら、これまでどおり落として続行し、その旨を出す |

### 検証

- `background-check.html`：実物との一致（0.66〜0.71階調）、αの吸収（旧方式を模した素材で0.25階調）、
  グレースケール変換の前後（0.181階調）のいずれも修正前と同じ結果。合成モードの検査でも止まらない。
- `make-wave.mjs`を実データで再実行し、これまでどおり変換できることを確認。
- `npm test` 20ファイル・328件、`npx tsc --noEmit`、`npm run lint`、`npm run build`：すべて成功。

## 24. 物理iPhone実機の最終受入手順

> **2026-09-09 利用者判断：実施を保留。** モバイル版は現行UIの合否確認を先に行わず、
> UIと提供機能の範囲からClaude側で再検討する。再設計の承認・実装後に、この手順を更新して実施する。

Simulatorとデスクトップブラウザでは確認済みだが、物理iPhoneのSafariだけは端末上で確認する。
共有文書を変更しないよう、まず本番の固定データ画面
`https://ryuryu-music-app.vercel.app/generator/uipreview-temp` を使う。
この画面の確認が完了したら、一時ルートは削除する。

### 端末情報

- 機種：iPhone 17 Pro
- iOS：＿＿＿＿
- Safari：＿＿＿＿
- 実施日：＿＿＿＿

### 合否チェック

- [ ] 縦向きでプレビューと操作欄をスクロールでき、横スクロールが発生しない。
- [ ] 横向きでもプレビューと操作欄へ到達でき、字間の調整UIが表示されず、行送りだけ操作できる。
- [ ] 日本語IMEで変換・確定・削除・取り消しができ、プレビューへ反映される。
- [ ] テキストの選択ハンドルを動かしても、ページスクロールや入力操作が止まらない。
- [ ] 写真ライブラリから画像を選択でき、向きとトリミングが正しくプレビューへ反映される。
- [ ] 編集途中で画面をロックし、30秒後に復帰しても画像と編集内容が表示される。
- [ ] 編集途中で別アプリへ切り替え、30秒後にSafariへ戻っても画像と編集内容が表示される。
- [ ] 2400pxの単枚PNGを3回続けて生成でき、各画像を写真またはファイルへ保存できる。
- [ ] 2400pxの一括ZIPを2回続けて生成でき、Safariが落ちず、完了表示が出る。
- [ ] 生成中に共有シートを開いてキャンセルしても、元画面へ戻って再度生成できる。
- [ ] 操作中に画面を縦横へ2往復しても、プレビューの欠落・固定位置のずれ・操作不能が起きない。

失敗した場合は、該当項目、発生直前の操作、表示された文言、スクリーンショットまたは画面収録を残す。
特にSafariの再読み込みで直るかどうかを区別する。

## 25. 2026-09-11：運用整理と最終受入の現在地

- 旧Vercel `fvkus-projects/prototype`は`paused:true`。残っていた`/api/cron/resolve`（毎日03:00 UTC）はCron Jobs画面で無効化し、APIの`disabledAt`も確認した。
- Supabase project ref `jmgpepnycyyjujkrrvwy`の表示名`hyoryu-tools`は、管理画面がサインインを要求したため未確認。データ・設定は変更していない。
- Chromeでは、実共有W36文書を3 actorで開き、別対象の同時保存、他者ロック表示、同一人物の端末引き継ぎ、旧クライアントの保存拒否を確認した。検証後は元内容へ復元し、version 14、未保存0件、ロック0件に戻した。
- ProductionはGoogle再ログイン要求まで確認した。認証後の通しスモークはユーザー操作待ち。
- Safari／Edgeはこの実行環境の操作対象に無く、BraveはComputer Useの利用許可が得られなかったため最終受入できていない。Chrome以外を合格扱いにはしない。
- 物理iPhoneは§24どおり、Claude側のモバイルUI・提供機能の再検討と合意後に受入する。`app/generator/uipreview-temp/page.tsx`はそれまで残す。

## 26. 2026-09-11：Weeklyの作品名字間を0へ、Release Masterの再取得導線を追加

利用者の依頼2件。「weeklyの作品名の字間はデフォルトで0」「Release Masterでジャンルなどを直したときに、最新の文字情報を読み直す導線が無ければ作る」。

### 変更したファイルとUI

- `lib/generator/source.ts`：Weekly取り込みの`typography.title.tracking`を`-0.02`から`0`にした。`leading: 72 / 54`と`kerns: {}`は変えていない。描画側の既定（`Layout.WEEKLY.TYPE.title.tracking`）は元から0なので、取り込み値だけで完結する。
- `app/generator/[id]/source-refresh.ts`（新規）：Release Masterの最新行と現在の下書きを比べる純関数。照合はUID → No. → 作品名＋アーティスト（既存のTime補完と同じ順）。
- `app/generator/[id]/SourceRefreshDialog.tsx`（新規）：差分を画像ごとに並べ、項目単位で選んで下書きへ入れるモーダル。
- `app/generator/[id]/GeneratorWorkspace.tsx`：ヘッダーに「Release Masterから再取得」を追加（「最新版を再読込」の隣）。取得・差分計算・下書きへの反映・状態表示を持つ。
- `app/generator/ui.tsx`：`Modal`を`createPortal`で`body`へ出した（下記「ついでに直した不具合」）。
- `lib/generator/__tests__/source-refresh.test.ts`（新規、9件）。

### 再取得の決めごと

- 比べるのは**その画像に描かれる項目だけ**。採用＝全項目、掲載＝評価文を除く、Weeklyメイン＝作品名・アーティスト・曲数・ジャンル・国、Other Releases＝作品名・アーティストのみ。`show`を外した項目も比べない。画面に出ない項目まで書き換えると、気づけない未保存が増えてPNGの書き出しが止まるため。利用者は「その画像に出る項目だけ」を選択した。
- 既定でチェックが入るのは、取り込み時の値のままの項目だけ。手で直した項目は「手で修正済み」を出してチェックを外しておく。
- 反映先は**ローカル下書きだけ**。共有DB・ロック・履歴・保存APIには触っていない。確定はこれまでどおり作品ごとの「保存」で、対象別ロックと`expectedVersion`もそのまま。
- 文字が変わると文字別字間の位置がずれるため、`ItemInspector`の入力欄と同じ`rebaseKerns`を通す。
- 手で足した作品（`source.kind === "manual"`）は対象外。Release Masterに元の行が無く、直しようがないため。
- Release Masterで照合できない作品は、差分ではなく「見つかりません」として別枠に並べる。

### 維持した機能契約

- Timeの空欄補完（画面表示時に空欄だけ埋め、共有DBは自動更新しない）はそのまま。再取得はその上位互換ではなく別操作。
- `item.source.fields`は取り込み時の原稿として据え置き。差分の基準として読むだけで、書き換えていない。
- 掲載画像の評価文は描画も調整もしないという扱いを守り、再取得の対象からも外した。
- 保存・ロック・履歴・復旧の不変条件（`requestId`、`expectedVersion`、`clientId`／`token`／`generation`、対象別ロック、ローカル復旧キー）は変更なし。

### ついでに直した不具合（`Modal`）

編集画面の外枠は`-translate-x-1/2`で全幅にしている。transformのある祖先の中では`position: fixed`が画面ではなくその要素基準になるため、狭い画面ではモーダルがページのずっと下（実測：viewport 812pxに対して`y = 1592`）に出ていた。`createPortal`で`body`へ出して画面基準に戻した。日本語書体を保つため、ポータル側のルートにも`generator-workspace`クラスを付けている。これは新しい再取得ダイアログだけでなく、既存の「並び順を変更」にも効く。

### 実行した確認

- `npx tsc --noEmit --incremental false`、`npm run lint`、`npm test`（21ファイル・337件）、`npm run build`：すべて成功。
- ブラウザ実機確認は`/generator/uipreview-temp`（共有DBを変更しない固定データ画面）で実施。ローカルプレビュー認証迂回の`next dev`を3458で起動し、`window.fetch`を差し替えてRelease Masterの応答を模した。確認後、固定データ画面の一時変更は`git checkout`で戻し、`.claude/launch.json`の一時エントリも削除した。
  - 差分ダイアログ：画像番号・区分・作品名の見出し、項目ごとの現在値とRelease Master値、既定チェック、「すべて選ぶ／すべて外す」、件数表示。
  - 反映後：プレビューの帯が`11SONGS, 41MIN 15SEC · JAZZ / FUSION / SOUL`へ、本文が新しい行数へ更新。ヘッダーが「未保存 2件」、サムネイルに未保存、PNGは未保存のため書き出し不可のまま。
  - 照合できない作品が「Release Masterに見つかりません」に並ぶこと。
  - 375×812（iPhone相当）でモーダルが画面内のシートとして出て、横スクロールが出ないこと。
  - consoleのエラーは固定データ画面由来（存在しない文書IDのロック401・404など）のみ。

### 未確認事項

- 実共有DBの文書での再取得・保存は未実施（共有DBを変更する操作のため、依頼待ち）。
- 実Release Masterの応答での照合は未実施。ブラウザ確認は模擬応答で行った。
- 既存のWeekly文書（保存済みの`tracking: -0.02`）は変わらない。0にするには各作品で字間を0へ直して保存する必要がある。

### Codexへ確認・引き継ぐ事項

`docs/codex-generator-handoff.md`の該当節に3件を追記した。`/api/release-master`の60秒キャッシュ、`source.fields`とカバー画像を再取得で更新できないこと、Weekly既定字間の変更。

## 27. 2026-09-11：Weeklyの白罫、Other Releasesの並び、week37の取りこぼしの原因

利用者からの追加3件。

### (1) ジャケット下の白罫が半透明に見える

`tools/generator-lab/core/layout.mjs` の `WEEKLY.CELLS.panel` を `(200,850) 800×300` から **`(200,856) 800×294`** へ。

原因は塗りと罫の重なり。罫は「各セルの外側6px」に描くので、ジャケット(200,50,800,800)の下罫は y850–856 に来る。ところがパネルのセルが y850 から始まっていたため、あとから描くパネルの塗り（`PANEL_FILL` ＝ 黒60%）がその罫の上に重なり、この1本だけ白が40%まで沈んでいた。上側（y844–850）にはパネルの上罫が描かれていたが、こちらはジャケット画像が上書きするので見えていなかった。Monthlyは隣り合うセルを罫の太さぶん離してあるため同じ問題は起きない。

実物投稿4枚（`reference/2026#36` の W-1・W-2・W-3・W-5、2400×2400）を幅方向の全画素で測り、**白罫は y850–856 の6px1本、パネルの塗りは y856 から**であることを確認して確定した。設計文書§6.1の「罫の実測位置 … y850–856」とも一致する（セル座標の側だけが罫の太さぶんずれていた）。

修正後の描画をブラウザのcanvasで実測し、y850–855が幅方向100%で純白、y856からパネルの塗りになることを確認した。修正前の座標で描くと y850–855 は `102,102,102`（白40%）になる。

### (2) Other Releasesの並び

`lib/generator/source.ts` に `sortWeeklyOthers()` を追加し、`selectWeeklyAlbums` のothers側だけ差し替えた。

- **アルバム（洋楽→邦楽）→ EP（洋楽→邦楽）**、各区分の中は**アーティスト名のa-z順**。実運用のEPは邦楽なので、見た目は利用者の指示どおり「洋楽アルバム→邦楽アルバム→邦楽EP」になる。
- 日付は見ない。洋邦は`洋邦`列で判定し、空欄・想定外の値はその区分の末尾。アーティスト名は小文字のコードポイント比較（記号・数字が先、和文はA-Zの後）。
- featureの並び（`sortAlbums`）は変更していない。

設計文書§1は当初から「洋楽→邦楽」と書いていたが、実装はfeatureと同じ`sortAlbums`（EP→**日付**→アーティスト）を共用していたため、実際には発売日順に並んでいた。これが今回の並び違いの原因。

**この並びが効くのは新しく取り込む文書から。** 既存の文書の並びは`itemIds`に固定されているので変わらない。

### (3) week37で「掲載」が読み込まれない理由

**原因は取り込みが一度きりのスナップショットであること。** 対象週の文書を作った後にRelease Masterの`WEEK`列を変えても、既存の文書へは反映されない。

実データで確認した内容は次のとおり。

- 共有DBのweekly文書 `c3f67801-8f91-4418-8475-802c622d4815`（#37、2026-09-11〜2026-09-18）は **2026-09-10 17:41 UTC に作成され、version 1 のまま**（作成後に一度も保存されていない）。中身は feature 4件、others **7件**。
- いまのRelease Masterで同じ週（2026-09-05〜2026-09-11）を取り込み直すと、`採用` 4件・`掲載` **19件**。差の12件はすべて2026-09-11発売の洋楽で、文書作成後に`掲載`へ変えた行。
- 取り込み側の不具合ではない。`selectWeeklyAlbums`は19件すべてを拾う。日付範囲、`#`列（全行37）、重複除去、60件上限のいずれにも引っかかっていない。

**現状、アプリ側に回復手段が無い。** 取り込みのやり直しは`unique (series, period_start, period_end)`で弾かれ、削除APIも無い。作品の追加は`generator_structure_save`が「各ページの`itemIds`の件数不変」を要求するため、構成保存でも入れられない。§26で追加した「Release Masterから再取得」は既存作品の文字情報を直すだけで、作品を増やせない。

対処案は2つ。どちらも利用者の指示待ち。

1. **その文書を消して作り直す**（共有DBの行を直接削除）。version 1で編集も画像アップロードも無いので失われるものは無い。今週の投稿を出すための最短手。
2. **取り込みのやり直し／作品の追加をAPIとして用意する**（Codex）。恒久策。`WEEK`列の変更を既存文書へ反映できるようにする。

### 実行した確認

- `npx tsc --noEmit --incremental false`、`npm run lint`、`npm test`（21ファイル・338件）、`node tools/generator-lab/test/weekly-check.mjs`（24件）：すべて成功。
- 実Release Masterで2026-09-11の週を取り込むと、othersが洋楽13件（アーティストa-z）→邦楽6件（同）の順になることを確認した。
- 罫は上記のとおりcanvasの画素で実測。共有DBは変更していない。

## 28. 2026-09-12：制作フローとUIの再定義（v2）を実装

利用者の指摘「下書きと保存のしくみが複雑」「途中変更ができない」に対する再構成。
仕様は[制作フローとUIの再定義（v2）](./generator-flow-v2.md)、Codexへの依頼と回答は[Codex向け引き継ぎ](./codex-generator-handoff.md)。
ブランチは`feat/generator-flow-v2`。

### 利用者の決定（2026-09-12）

| 論点 | 決定 |
| --- | --- |
| 背景色 | カバーから自動抽出し、初期値として入れる |
| 編集の開始 | 画像ごとの「編集」ボタンを押してから編集する |
| 保存の粒度 | 画像ごとに1つの保存ボタンへ束ねる |
| 並び順 | Monthly／Japanは取り込み規則。Weeklyは採用が行順、Other Releasesは従来規則 |

上2件は既存文書に「変えない」と書かれていた決定で、利用者の承認を得て書き換えた。
対象は本書と[引き継ぎプロンプト](./claude-generator-ui-handoff.md)の自動ロック、
[操作仕様 §7](./generator-specification.md)と`tools/generator-lab/core/colors.mjs`の自動抽出。

### 変更したファイルとUI

| ファイル | 変更 |
| --- | --- |
| `app/generator/[id]/session.ts` | 新規。スナップショット・対象別ロック・対象別保存・画像アップロード・履歴を1か所へ。編集画面と共通設定画面で共有する |
| `app/generator/[id]/recovery.ts` | 新規。ローカル復旧の読み書き。キー・`schemaVersion`・拒否条件は従来どおりで、両画面が同じ入れ物を使う |
| `app/generator/[id]/settings/` | 新規。共通設定（波・合成背景・PNGサイズ）の画面。全画像のサムネイルで効き方が見える |
| `app/generator/[id]/GeneratorWorkspace.tsx` | タブを2つに、編集開始ボタン、画像ごとの保存、画像単位の版表示、更新導線の統合 |
| `app/generator/[id]/SourceUpdateDialog.tsx` | 新規。作品の増減と文字情報を1つのダイアログの2節にする |
| `app/generator/[id]/ReimportDialog.tsx` / `SourceRefreshDialog.tsx` | Modalを持つダイアログから、上のダイアログへ入る節へ作り替えた |
| `app/generator/[id]/source-payload.ts` | 新規。Release Masterの行から取り込み基準を組み直す純関数 |
| `lib/generator/cover-color.ts` | 新規。カバーから背景色の候補を出す純関数 |
| `app/generator/cover-color-client.ts` | 新規。ジャケットの画素を読んで候補を出す。描画コアと同じ画像キャッシュを使う |
| `app/generator/runtime.tsx` | `jacketSource` / `loadJacket` を公開。ページ全体を組まずにジャケット1枚を読む |
| `app/generator/PageNavigator.tsx` | `onReorder` を任意にした。共通設定画面では並び順ボタンを出さない |
| `app/generator/[id]/Inspectors.tsx` | 背景設定に候補のスウォッチ。並び順の復元候補が限られる理由を出す |

### 決めたこと・守ったこと

- **保存の粒度はUIだけの変更。** 画像ごとの「保存」は、内部では対象別PATCHを順に呼ぶ。
  ロック・`expectedVersion`・`requestId`・履歴の粒度は変えていない。
- 保存が途中で失敗したときは、Codexの回答（v2 §8-2）に合わせた。対象別の競合はその対象だけ失敗として
  残りを続け、認証の失敗と結果不明（通信断・5xx）はそこで列を止める。
- **更新の実行順序は固定**：作品の増減を新しいversionとして確定 → 文字情報と取り込み基準を下書きへ。
  逆順にはできない。下書きがあると取り込み直しがDB側で止まるため。未保存があるときはダイアログを開かない。
- 取り込み基準（`item.source`）を進めるのは、利用者が項目を選んだ作品と、カバー画像が変わった作品だけ。
  手を入れた作品まで黙って進めると、次の更新で差分が出なくなる。
- 背景色の抽出は、実物投稿7枚を画素で測って決めた。合成後の背景は彩度12〜33%・明度55〜78%だったので、
  色の面は彩度25〜60%・明度45〜75%へ寄せる。**人が選んだ色相がジャケットの主要色と160°以上離れた画像が
  7枚中3枚あった**ため、単一の推定値ではなく候補を並べる。
- 未設定の画像で「編集」を押したときだけ初期値を入れる。見て回っただけで未保存が増え、
  PNGの書き出しが止まるのを避けるため。
- 別の画像へ移るとき、直していない画像のロックは返す。未保存があるときだけ残す。

### 実行した確認

- `npx tsc --noEmit --incremental false`、`npm run lint`、`npm test`（25ファイル・374件）、`npm run build`：すべて成功。
- 背景色の実測は`tools/generator-lab/reference`の投稿7枚。`sharp`で背景帯とジャケットの画素を読んだ。
- 新しい純関数にテストを書いた。`imageSaveTargets`（5件）、`cover-color`（9件）、`source-payload`（10件）。

### 実ブラウザで確認したこと（2026-09-12、固定データ画面）

`/generator/uipreview-temp`（共有DBを変更しない固定データ画面）を、ローカルプレビューの認証迂回で
`localhost:3458`に起動して確認した。起動設定は`.claude/launch.json`の`generator-preview-3458`。
**共有DBへは何も書いていない。**

- ヘッダーが「共通設定／変更履歴／最新版に更新／Release Master 再読込／全ページを書き出す」の5つになり、
  Release Master系が1本になっていること。
- 画像ごとの操作列（画像 2 ／ 共有DBと一致 ／ この画像を編集）と、その下の「この画像は取り込み後まだ
  保存されていません。」が出ること。編集パネルのタブが「情報修正／背景設定」の2つであること。
- **自動ロックが走らないこと。** 「この画像を編集」を押すまでロックを取りにいかない。押したときは
  固定データの文書IDが共有DBに無いため「対象が見つかりません。」で止まり、編集状態にならない。
- `/generator/<id>/settings`が独立した画面として解決すること（固定データでは文書が無いのでエラー面）。
- 統合した差分ダイアログ。`window.fetch`を差し替えてロックと取り込み差分の応答を模し、
  「作品の増減・区分（実行するとversionに確定）」と「文字情報（下書きへ入り、画像の保存で確定）」の
  2節、既定チェック（追加ON・手で修正済みの削除OFF）、件数、並べ直しのチェック、注記の文言を確認した。
  確認後に`fetch`を戻して再読み込みした。
- 375×812で横スクロールが出ないこと（`scrollWidth === clientWidth === 375`）。
- consoleのエラーは固定データ由来の通信失敗（400／401／404）だけで、描画・Reactのエラーは無い。

### 実共有文書での受入（2026-09-12、weekly W37）

`c3f67801-8f91-4418-8475-802c622d4815`（2026 WEEK 37、表紙＋メイン5＋Others）で確認した。
`202609120001_generator_item_source.sql`は同日、利用者がSQL Editorで適用済み。

- **背景色の候補が実ジャケットから出る。** 画像1（Bloc Party / Anatomy of a Brief Romance）で
  `#735554` `#823439` `#733b3d` `#bf4d58` の4色。いずれも白文字が乗る明るさに収まっている。
- **未設定の画像で「編集」を押すと、候補の先頭が初期値に入る**（`#735554`）。プレビューとサムネイルが
  その場で変わり、ヘッダーが「未保存 1件」、背景設定タブに未保存の印が付く。
- **画像ごとの保存が通る。** 「保存」1つで背景色が確定し、`この画像を保存しました（背景色）。`、
  ヘッダーが「すべて保存済み」、サムネイルの「背」が消えた。
- **画像単位の版表示が実履歴で出る。** `最終保存 version 7 · kohei.fuku0926@gmail.com · 2026/09/12 23:54`。
- **共通設定画面が実文書で動く。** 7枚のサムネイル、当月の波の表示、明示的な編集開始と編集終了。
- **「Release Master 再読込」を実行した**（2026-09-12、利用者の承認を得て）。差分は5件（メインへ2件追加、
  Othersから1件削除、メイン→Othersへ2件移動）で、承認時に見せたものと一致することを実行前に確かめた。
  結果は version 8、7枚・作品32件、メイン5/5・Others27/60。メインの5作品、Othersの末尾へ移った2作品、
  消えた1作品のすべてが意図どおり。履歴に`並び順 / Release Masterから作品構成を取り込み直し`が1行積まれた。

### 背景色は作品が入れ替わった画像では残らない（実測、2026-09-12）

取り込み直しの前に画像1（Bloc Party）へ背景色`#735554`を保存しておいた。取り込み直しでこの作品が
Othersへ移った結果、**その画像のページごと作り直され、背景色は残らなかった**。履歴でもversion 7の行が
`背景を保存（削除された画像）`と表示される。

これはCodexの決定（v2 §8-1以降の「削除・区分移動で不要になったページは落とし、追加で必要なページは
新しいID・背景色未設定で作る」）どおりの動作で、不具合ではない。背景色はその画像のジャケットに合わせて
選ぶものなので、別の作品の画像へ引き継ぐほうが誤りになる。

ただし実行後の案内が「既存作品の修正内容と背景設定は保持されています」と言い切っていたため、
**作品が入れ替わった画像は背景色を設定し直す必要がある**と伝える文面へ直した。

### 実文書で見つけて直した不具合

1. **文字情報が読めないと全体が止まっていた。** 作品の増減はサーバーがRelease Masterを読んで返すのに、
   ブラウザ側の`/api/release-master`が失敗しただけでダイアログを開けなかった。2つを分け、
   取れたほうだけで判断できるようにした。シートの一時的な失敗やレート制限でも同じことが起きる。
   （ローカルプレビューの認証迂回はジェネレーターのAPIにしか効かないため、`/api/release-master`は401になる。）
2. **失効していないのに「編集ロックを失いました」と出ることがあった。** 解放済みのロックへ届いた
   古い応答でも状態表示だけ更新していた。実際に持っていたロックを失ったときだけ知らせる。
3. 共通設定画面の最初の案内が編集画面の文面だった。

### 未確認事項

- 作品（文字情報）の保存は未確認。`source`を載せた保存もまだ一度も通していない。
  ローカルプレビューでは`/api/release-master`が401になり、文字情報の差分そのものを出せないため。
  実環境でGoogleログインした状態なら通る見込みだが、確認はできていない。
- 掲載ページ（作品2件）とOther Releases（最大60件）をまたぐ保存は未確認。
- PNG／ZIPの書き出しは実文書で未実施。
- `202609120001_generator_item_source.sql`（Codex）は共有DBへ未適用。適用前は作品の保存に`source`を載せると失敗する。
- 掲載画像（作品2件）とOther Releases（最大60件）での画像ごとの保存は、実データで未確認。
- 背景色の候補が実際に使えるかは、実ジャケットで未確認。

### Codexへ確認・引き継ぐ事項

- `source`付きの保存は、マイグレーション適用まで本番で使えない。適用の順番を合わせたい。
- Other Releasesで60作品を続けて保存する場合の所要時間は未計測。


## 29. 2026-09-13：文言の変更、ジャケットの取得元、書き出しの条件、ロックの不具合

利用者の指示3件と、実文書での確認で見つけた不具合5件。Codexは同日、
URL取り込みと描画のサーバー経由取得を実装した（`71f2bad`）。

### 利用者の指示

| 指示 | 対応 |
| --- | --- |
| ボタン名を「最新版に更新」「Release Master 再読込」へ | 文言と、それを指す案内文・見出し・文書をまとめて変更 |
| ジャケットは`画像リンク変換`のURLからも取得する | 取得元の優先順を`releaseMasterCover()`へ集約し、Apple Music由来かを問わない |
| 無ければアップロードとURL貼り付けを可能に | ジャケット欄にURL入力を追加。取得はCodexのサーバー経由へ |
| 未保存でも書き出しと読み直しを可能に | 下記 |

### 書き出しと読み直しの条件を変えた

きっかけは「最新版に更新の直後なのに未保存と出て、何も編集していない」という報告。
**原因はTimeの空欄補完**で、読み込み直しのたびに下書きを作るため、編集していなくても未保存になる。
補完自体は意図した機能なので、止める側を変えた。

- PNGとZIPは、画像が壊れる理由（はみ出し・行送り不成立・対象月の波が無い）だけで止める。
  未保存では止めず、「いま画面に出ている内容で書き出します」と添える。
- Release Master 再読込は未保存でも開けて実行できる。既存作品の内容は取り込み直しで変わらないので、
  生き残る作品の下書きはそのまま引き継ぎ、外れる作品のぶんだけ破棄する。
  破棄する下書きがあるときは、削除の行に「未保存あり」を出す。
- ヘッダーの未保存チップに内訳を出す（何が未保存か分からなかったため）。

### 実文書で見つけて直した不具合

1. **状態帯の文が1文字ずつ縦に折り返す。** 操作側を`shrink-0`にしていたため、編集者の表示と
   引き継ぎボタンが並ぶと本文の幅が0まで潰れていた。本文に下限を持たせ、操作側は折り返す。
2. **画像のロックを持ったままでは読み直せない。** DBの規則（`generator_lock`）で`page`と`structure`は
   同時に持てない。読み直しの前に自分のロックを解放し、自分の別端末の分は引き取ってから解放する。
   **他の人のロックには触れない。**
3. **取得した直後のロックを解放できない。** ロックの正本である参照をstateの更新関数の中で
   書き換えていたため、引き取った直後に解放しようとしても「持っていない」と判断され、
   解放の要求が飛ばないまま持ち続けていた。参照を同期的に進めてから描画用のstateへ反映する。
   この1件が2の回避を効かなくしていた。
4. **自分が持っているロックが見えない。** 未保存の画像から離れるとロックを持ったままにする設計なので、
   表示していない画像の分は画面のどこにも出なかった。サムネイルに「編集中」の印を出す。
5. **文字情報が読めないと全体が止まる**（§28に記載済み）。

### 実行した確認

- `npx tsc --noEmit --incremental false`、`npm run lint`、`npm test`、`npm run build`：すべて成功。
- 実共有文書 W37（version 12）で確認した。**この確認では共有DBへ保存していない。**
  - Bandcampの画像URL（`https://f4.bcbits.com/img/a0712120107_10.jpg`）が取り込め、ジャケットが差し替わること。
    確認後に「Release Masterの画像へ戻す」で戻し、保存はしていない。
  - 未保存のままPNGのボタンが押せ、「いま画面に出ている内容で書き出します」と出ること。
  - Release Master 再読込のダイアログが開き、増減0件・文字情報は読み込み不可（401）と出ること。
  - キャンセル後にロックが残らないこと（`locks: []`を確認）。

### 未確認事項

- 文字情報の節に差分が並ぶところ。ローカルプレビューでは`/api/release-master`が401になるため。
- URLから取り込んだジャケットを保存して版に確定するところ。
- 複数人が同時に編集しているときの**実行**（POST）。確認（GET）は2026-09-13のCodex実装で
  ロック不要になり、画像を編集したまま差分を開けることを実文書で確認した。
  実行時は従来どおり他の人のpageロックがあると待たされる。
- **画面を離れてもロックがすぐ返らないことがある。** 実文書で、編集中の画像から一覧へ移動したあとも
  pageロックが残り、heartbeatが止まって3分の期限切れで消えた。解放は送っているはずなので、
  競合か拒否のどちらかが起きている。契約どおり期限切れで自然に解消するため運用上は止まらないが、
  他の人はその間その画像を編集できない。原因の特定は未了。


### 2026-09-13 追記：確認（GET）をロック不要にした（Codex実装、`5f1cc47`）

相談していたpageとstructureの排他について、Codexが案1を採った。`GET /reimport`は元から
`generator_read`とRelease Masterの読み取りだけでロックを要求していなかったため、
UI側が差分を開く前に行っていた画像ロックの解放・別端末ロックの引き取り・`structure`ロック取得を外した。

- **差分の確認中も画像の編集を続けられる。** 実文書W37で、画像0を編集中のまま
  「Release Master 再読込」を開けること、そのとき`structure`ロックが作られないこと（`locks: ["page"]`）を確認した。
- 作品の増減・並べ直しが選ばれた場合だけ、確定直前に自分のitem/pageロックを解放し、
  同じ利用者の別端末のロックを引き取って返してから`structure`ロックを取る。
- 文字情報・カバー差分を下書きへ入れるだけなら`structure`ロックを取らない。
- DB側の排他は維持した。残るページでも並べ直しで`itemIds`が変わり得るため、
  旧構成を見て選んだ背景色を新しい構成へ保存できてしまう、というのがCodexの理由。

## 30. 2026-09-14：W37目視差分の修正（太さ・位置・並び順・表紙の顔検出クロップ）

利用者からの2件の指摘（表紙のジャケット切り取りを顔中心にできるか、Other Releasesが太い）をきっかけに、
`tools/generator-lab/reference/2026#37`（実物投稿7枚）を新設の検証ツールで測り直し、
指摘の2件を含む5件の差分を修正した。詳細な実測根拠は`docs/generator-weekly-design.md`の
2026-09-14追記、Codexへの相談は`docs/codex-generator-handoff.md`の同日追記を参照。

### 変更したファイル

| ファイル | 変更 |
| --- | --- |
| `tools/generator-lab/core/layout.mjs` | `OTHERS.TYPE.body`（weight 300・size 31・renderWeight廃止）、`TYPE.heading.size`（72）、`OTHERS.MIN_LEAD`新設（fits()の下限をsizeから独立）、`META_BASELINE`（1092.5）、`META_CELL.y`（1063.5） |
| `tools/generator-lab/core/render.mjs` | `drawCover(ctx, img, c, focusX=0.5)`、`drawWeeklyCover`・`drawPage`が`slot.jacket.focusX`を読む経路 |
| `tools/generator-lab/core/face-crop.mjs`（新規） | MediaPipe Tasks Visionをesm動的import（CDN）で読み、顔の水平中心を返す`detectFocusX()` |
| `app/generator/runtime.tsx` | `LegacySlot.jacket.focusX`、`preparePage()`が表紙ページだけ顔検出を実行（4秒タイムアウト・srcごとキャッシュ・失敗時undefined） |
| `lib/generator/source.ts` | `sortWeeklyOthers`のアーティスト比較を`Intl.Collator('ja')`へ（`byArtistJa`新設。`sortAlbums`は変更なし） |
| `tools/generator-lab/weekly-weight-check.html`（新規） | 実物投稿とPNG書き出し経路の候補をインク幅・塗り量・ベースライン位置で照合する検証ツール |
| `tools/generator-lab/face-crop-check.html`（新規） | 顔検出の結果と実物の切り抜き位置を並べて見る検証ツール |

### 維持した機能契約

- `GeneratorTheme`・DBスキーマ・ロック・保存契約は無変更。顔検出の結果は今回は**保存しない**
  （毎回の描画で検出し直す。キャッシュはブラウザのメモリ内のみ、リロードで消える）。
- `focusX`の既定値0.5は、従来の中央切り出し（`c.x + (c.w - w) / 2`）と数学的に完全に同一。
  検出に失敗した作品・表紙以外のページは、これまでと1pxも変わらない。
- `Layout.WEEKLY.OTHERS.fits()`の実際の閾値（29px）はこれまでと変えていない
  （`TYPE.body.size`から独立させただけ）。既存の警告・出力可否の挙動は変わらない。

### 実行した自動テスト

`node --test tools/generator-lab/test/*.mjs`（61件）・`npx vitest run`（407件、新規2件含む）・
`npx tsc --noEmit --incremental false`・`npm run lint`・`npm run build`、すべて成功。

### 実ブラウザ確認

`generator-preview-3458`（ローカル本番プレビュー、Google認証迂回）で実共有文書「2026 WEEK 37」
（`c3f67801-8f91-4418-8475-802c622d4815`）を開いて確認した。**共有DBへの保存は行っていない（閲覧のみ）。**

- コンソールに`Graph successfully started running`・`Created TensorFlow Lite XNNPACK delegate for CPU`
  が出て、MediaPipeの検出器が実際に初期化・動作したことを確認した。
- 表紙プレビューのcanvasを直接切り出し、2位（Ezra Collective）・1位（Tyber/FKJ）の帯で、
  実物投稿と近い位置に顔が寄っていることを画素で確認した。
- Other Releasesページで、文字が明らかに細くなったこと（weight 300）、既存の並び順で
  クラッシュせず描画されることを確認した（この文書はversion 16のまま＝**旧ロジックで確定済みの並び**を
  表示しているだけなので、並び順修正そのものの確認は下記のvitestに依る）。
- ネットワークログでPATCH/POSTが一切発生していないこと（GETのみ）を確認し、書き込みが起きていないことを担保した。

### 未確認事項

- **表紙の顔検出の手動上書き。** 自動検出が外れた場合（今回の実測ではDizzee Rascal「We Want Bass」）に
  人が直す手段がまだ無い。保存が要るためCodexへ相談を残した（上記）。
- 並び順修正（`Intl.Collator('ja')`）は既存の実共有文書には反映されない（並びはimport時に確定し、
  既存文書を遡って並べ直す機能は無い）。新規にWeekly文書を取り込むと反映される。実際の取り込みでの
  確認は、共有DBへの書き込みを伴うため今回は行っていない（vitestの単体テストで実物の並びと一致することは確認済み）。
- 物理iPhone実機、Safari／Edge／Brave。

## 31. 2026-09-17：W37を再度実物投稿と突き合わせ、5件の差分を修正（Sonnet 5・エフォート高）

利用者から「W37を参考にもう一度figma本番画像と現行の出力を比較し、修正方針を作ってほしい」との依頼。
`tools/generator-lab/reference/2026#37`（実物投稿7枚）と、実共有文書「2026 WEEK 37」を
`generator-preview-3458`で開いて書き出したZIPを画素単位で突き合わせ、先に
`docs/generator-weekly-w37-diff-plan.md`へ方針をまとめた。実装前にAskUserQuestionで4点
（行送り式、作品名の初期字間、表紙の顔検出の保守化、HUGの扱い）を確認し、すべて承認/指示どおりに実装した。

### 変更したファイル

| ファイル | 変更 |
| --- | --- |
| `tools/generator-lab/core/layout.mjs` | `OTHERS.TYPE.body`（weight400・size26・字間+5%）、`layoutFor(n)`を`floor(870/n)`の単純割りへ、`MIN_LEAD`を26へ |
| `tools/generator-lab/core/textEngine.mjs` | `LATIN`正規表現へ∞（U+221E）を追加、`prepare()`／`prepareMixed()`のペアカーニング欠落を修正（累積幅の差分で送り幅を測る） |
| `tools/generator-lab/core/fonts.mjs` | `loadSymbolFaces()`新設。Google Fontsの`text=`指定でOswaldの記号グリフ（∞）だけ追加取得 |
| `tools/generator-lab/core/face-crop.mjs` | 採否を`MIN_SCORE=0.3→0.7`、集合写真判定（`CLUSTER_WIDTH`・`GROUP_SPREAD`）を新設 |
| `tools/generator-lab/core/render.mjs` | Other Releasesのはみ出し警告の「最大◯件」を決め打ちからその場で算出する式へ |
| `tools/generator-lab/test/weekly-check.mjs` | 上記の新しい値・式へ回帰テストを更新 |

### 維持した機能契約

- `GeneratorTheme`・DBスキーマ・ロック・保存契約は無変更。顔検出の結果は今回も保存しない。
- カーニング修正・∞の文字分類修正は**Monthly／Japanの描画にも影響する**一般修正（字間≠0の作品名、
  Oswaldに無い記号を含む作品名）。Weekly専用の値は変えていない。

### 実行した自動テスト

`node --test tools/generator-lab/test/*.mjs`（61件）・`npx vitest run`（407件）・
`npx tsc --noEmit --incremental false`・`npm run lint`・`npm run build`、すべて成功。

### 実ブラウザ確認

`generator-preview-3458`で実共有文書「2026 WEEK 37」を開き、「全ページを書き出す」のZIPを
（`<a download>`のクリックをフックして）ローカルに保存、実物投稿7枚と画素で突き合わせた。
**共有DBへの書き込みは行っていない（閲覧のみ、GETのみ）。**

- W-4（Ow ∞）：作品名の幅が122.5px→103.5pxへ（実物と完全一致）、全画面平均差0.98→0.73階調。
- W-1（Tyber）：作品名の幅が102.0px→99.0pxへ（実物98.5px、カーニング復元を確認）。
- W-3（Bonobo）：表紙の帯のずれが152px→0pxへ（抽象画の誤検出が解消、ジャケット位置が実物と完全一致）。
- W-6（Other Releases）：字高が実物と一致する帯（cap21px・x-height15px）に変わったことを確認。
  行送りが新しい文書の27行（実物は28行、HUGを含まない）でも`floor(870/27)=32px`の一定間隔になることを確認。
  表紙全体の平均差は10.00→6.39階調。

### 未確認・今回は意図的に行っていないこと

- **W37共有文書のデータ差分（B1〜B8）は直していない。** ジャンル・国の欠落、ジャケット解像度
  （SpotifyのURL/`spotifyカバー`の低解像度のまま）、地の色、作品名の字間、Other Releasesの
  誤記・並び順は、いずれもRelease Masterの「再読込」や手動編集という**共有DBへの書き込み**を伴うため、
  Koheiの操作に委ねた（`docs/generator-weekly-w37-diff-plan.md` §3.2）。
- HUGはRelease MasterのWEEK列が空欄のため、利用者の指示どおり取り込み対象外のまま（コード変更なし）。
- 表紙の顔検出の手動上書きは引き続き無い（§30から持ち越し）。
- 物理iPhone実機、Safari／Edge／Brave。

## 32. 2026-09-18：画像を選ぶと編集が始まる形へ（保存状態と操作の統一）（Opus 5・エフォート高）

### 発端

利用者から「『この画像を編集』を押すと『版・編集権・画像の状態が変わりました』と出て、ずっと編集できない」。
実共有文書（W38、`b4830886…`）を読むと、**同じ利用者の画面が並び順（structure）のロックを持ったまま**30秒heartbeatで延長し続けていた。
並び順を保存したあと「編集終了」を押さずにダイアログを閉じると、ロックが返らない。DBはpageとstructureの同時ロックを拒むので、
画像のロック取得は必ず`LOCK_CONFLICT`になり、画面には汎用の409文言しか出ていなかった。

あわせて利用者の指摘：「保存状態、どこが触れるのかわからない」「『この画像を編集』『編集終了』と違うデザインのボタンで状態を管理するので分かりづらい」
「編集できないのに情報修正や背景設定が見えているので混同する」。

### 利用者の決定（2026-09-18）

| 論点 | 決定 |
| --- | --- |
| 編集の開始 | 画像を選んだら、そのまま編集できる（2026-09-12の「押してから編集」を置き換え） |
| 未保存のまま別の画像へ | 「編集内容を保存しますか？」で「保存」「変更を破棄」を選ぶ |
| 未保存のまま編集を終える | 同じ確認（編集終了ボタン自体を廃止し、画像を離れる操作に一本化） |

### 変更したファイルとUI

| ファイル | 変更 |
| --- | --- |
| `app/generator/[id]/GeneratorWorkspace.tsx` | 画像選択で自動の編集開始。編集パネルの先頭を「モード表示」（✎ 画像 N を編集中 ＋ 保存状態 ＋ 同形同幅の「変更を破棄」「保存」）にした。編集できない間は編集部品を出さず、理由と次の操作だけを出す。保存／破棄の確認ダイアログ（画像の切替・並び順・画面内リンク）。並び順はダイアログを開くと自動でロック、閉じると必ず返す。ヘッダーの未保存を画像番号で表示。表紙（作品なし）は背景設定だけを出す |
| `app/generator/[id]/session.ts` | `tryAcquire`（失敗を画面上部へ書かずに返す）、`refreshLocks`（版を進めずロック一覧だけ読み直す）、`pagehide`でのロック解放（再読込・タブを閉じた直後に「自分の別端末が編集中」で3分止まらないように） |
| `app/generator/[id]/workspace-types.ts` | `pageEditBlocker`：画像の編集を止めているロック（他の人／自分の別画面／並び順）を返す純関数 |
| `app/generator/[id]/ItemInspector.tsx` | 保存済みから変えた欄に黄色の枠と「・変更あり」（ジャケットも） |
| `app/generator/[id]/Inspectors.tsx` | 並び順ダイアログに「始められない理由」を出す欄。状態の言葉を「保存済み／未保存」へ |
| `app/generator/ui.tsx` | `Panel`に`highlight`（編集中の紫枠） |
| `lib/generator/__tests__/edit-blocker.test.ts` | 新規（7件） |

### 決めたこと・守ったこと

- **API・DB・保存payload・ロック粒度は無変更。** `requestId`／`expectedVersion`／`clientId`・`token`・`generation`の扱い、30秒heartbeat、3分失効、対象別PATCHの順次保存（v2 §8-2の止め方）はそのまま。
- 自動開始は失敗しても同じ画像で繰り返さない（`editAttempt`がnullに戻ったときだけ取り直す）。止められている間だけ20秒ごとに取り直す。
- 作品ロックの取得は、失敗した作品を覚えて再試行しない。画像のロックを失っている間は取りにいかない（実ブラウザで、失効後に描画のたびロック要求が走るループを見つけて直した。191回/30秒）。
- Time補完やRelease Master読み直しで下書きになった作品は、ロックを持っていないことがある。**保存の直前にその作品のロックを取る**（従来は「ロックがありません」で失敗し得た）。
- 背景色の仮の初期値は、ジャケット候補が編集開始の非同期処理中に届いても拾えるよう参照で持つ。
- 取得中に別の画像へ移った場合、取れたロックはその場で返す（持ち歩かない）。
- 自分の画面に残った並び順ロックは、画像の編集を始める前に返す（今回の不具合の直接の対策）。自分の別画面に残っている場合は「並び順の編集を終わらせる」（引き継いで返す）を出す。

### 実行した確認

- `npx tsc --noEmit --incremental false`、`npm run lint`、`npm test`（本体。当時は`.claude/worktrees`にある別作業のテストも数に入り28ファイル・414件と記録していた）、`npm run build`：すべて成功。
- 実ブラウザ（`generator-preview-3458`、実共有文書「2026 WEEK 37」`c3f67801…`、**保存・復元は行っていない。version 16のまま**）：
  - 画像を選ぶだけで編集が始まり、紫枠・「画像 1 を編集中」「保存済み」が出る。DBのロックは表示中の画像の背景・作品だけ。
  - 作品名を変えると「未保存 1件」、欄に「変更あり」、ヘッダー「未保存：画像 1」、サムネイルに未。
  - 別の画像を押すと「編集内容を保存しますか？」。「変更を破棄」で下書きを捨てて移り、前の画像のロックは返った。
  - 2つ目のタブで同じ画像を開くと「自分の別の画面でこの画像を編集中です」＋「この画面で編集する」。押すと作品ロックごと引き継ぎ、元のタブは次のheartbeatで「編集権が切れました」。
  - 並び順を開くと自動でロック、閉じると画像の編集へ戻り、DBに並び順ロックが残らない。
  - 表紙は背景設定だけを出し、背景色は候補の先頭（`#b89989`）が仮に入る（「背景色 未設定」）。
  - iPhone幅（375px）で横スクロールなし、操作帯は画面内に収まる。

### 未確認事項

- 他の利用者（別アカウント）に止められる表示は、実アカウント2つで確かめていない（純関数のテストのみ）。
- 「保存」経由の確認（共有DBへの書き込み）は依頼範囲外のため実文書で押していない。
- 物理iPhone、Safari／Edge／Brave。

### Codexへ確認・引き継ぐ事項

- 機能契約の変更は無い。`LOCK_CONFLICT`の応答に「誰が・どの対象で」止めているかが入れば、`refreshLocks`の往復を省ける（任意）。

## 33. 2026-09-18：初見でも使える画面へ（言葉・状態表示・文字パネル）（Opus 5・エフォート高）

方針と利用者の決定は[修正方針](./generator-ui-clarity-plan.md)。段1〜3を実装した（§6「未保存をすべて保存」は今回やらない）。
言葉は利用者の指定で「ダウンロード」ではなく「書き出し」。

### 変更したファイルとUI

| ファイル | 変更 |
| --- | --- |
| `app/generator/[id]/GeneratorWorkspace.tsx` | ヘッダー：未保存の画像番号を押すとその画像へ移る。共通設定・変更履歴は文字リンク。「読み込み」メニューに「最新のバージョンを読み込む」（未保存があれば確認）と「Release Masterから取り込み直す」を説明つきで並べた（外を押すと閉じる）。3ステップの案内（閉じると`localStorage`で覚える。「使い方」で出し直せる）。上部の帯は操作の結果だけ（成功・案内は6秒で消える）。一時保存は保存済みと違うときだけ知らせる。一時保存に自動の仮の背景色を入れない。曲数・総尺の読み込み失敗は空欄があるときだけ言う。取り込み待ちの情報は作品の欄の下へ。サムネイルは表紙を自分の背景色だけで数え、持ち主はメンバー名。編集できない間のプレビューのクリックに理由を返す。スマホではプレビューの下端に編集中の帯と「保存」。状態文からversion・共有DBを除いた |
| `app/generator/[id]/ItemInspector.tsx` | 欄の一覧を先に。行を押すとその欄が開き、字間・行間（「文字の詰め・行間」）と「元に戻す／やり直す」がその直下に出る。「調整対象」の選択と✎ボタンを廃止。選んだ欄は左の紫の線、変えた欄は「変更あり」と細い黄の枠。空欄に入力先の案内。「画像に表示」。ファイル選択を日本語のボタンに。ジャケットの印を「取り込んだ画像／差し替えた画像／画像がありません」へ。取り込み待ちの表示と「取り込みを取り消す」 |
| `app/generator/[id]/Inspectors.tsx` | 「以前の保存に戻す」：候補をその対象を保存した時点と取り込んだ時点だけにし、日時とメンバー名で出す。背景色の仮の色に「この色で保存するか選んでください」。並び順の説明からversionを除いた |
| `app/generator/[id]/session.ts` | heartbeatの通信失敗・5xxでロックを手放さない（`LOCK_LOST`・4xxのときだけ）。状態文の言い換え |
| `app/generator/GeneratorPreview.tsx` | 「PNGを書き出す」「アプリで送る」、サイズは文字の補足に。未保存の断りを「保存していない変更も含めて書き出します」の1行へ |
| `app/generator/BulkExportButton.tsx` | 「全ページを書き出す（ZIP）」 |
| `app/generator/PageNavigator.tsx` | 印を語で（未保存／〇〇が編集中／背景色なし）。自分の編集中の印を廃止 |
| `app/generator/[id]/workspace-types.ts` | `recoveryHasChanges`（一時保存が保存済みと違うか）。`targetLabels.page`を「背景色」へ |
| `app/generator/ui.tsx` | 編集中のパネルの枠を細く |
| `lib/generator/__tests__/edit-blocker.test.ts` | `recoveryHasChanges`のテスト3件 |

### 維持した機能契約

- API・DB・保存payload・ロック粒度・履歴は無変更。「読み込み」の2操作は1つにまとめていない（メニューへ畳んだだけ）。
- 未保存でも書き出せる（2026-09-13）。一言添える位置を書き出しボタンの横へ移しただけ。
- 復旧キー・`schemaVersion`・600msデバウンス・拒否条件は維持。書く内容から自動の仮の背景色だけを除いた（保存済みと同じなら書かない）。
- 字間・行送りの数値入力（途中入力・選択置換・クランプ）、`Mixed`、評価文の範囲選択、プレビューからの選択（おすすめ曲番号／曲名の個別選択を含む）は、位置を移しただけで処理は同じ。iPhoneで字間を出さない判定も同じ。
- 取り込み基準（`item.source`）の扱いは同じ。取り消しを「全作品まとめて」から「作品ごと」にした。

### 実行した確認

- `npx tsc --noEmit --incremental false`、`npm run lint`、`npm test`（本体。当時は`.claude/worktrees`にある別作業のテストも数に入り28ファイル・417件と記録していた）、`npm run build`：すべて成功。
- 実ブラウザ（`generator-preview-3458`、実共有文書「2026 WEEK 37」。**保存・復元・一時保存の開く／捨てるは押していない**）：
  - ヘッダー（文字リンク・「読み込み」メニューと説明・ZIP）、3ステップの案内、一時保存の知らせ（利用者がこのタブで直した字間が残っていたため出た）。
  - 文字タブ：作品名の行が開き、字間・行間が直下。プレビューで「Ezra Collective」を押すとアーティストの行が開き、行間120%が出る。
  - 表紙は「背景色」タブだけ。サムネイルに自分の「編集中」の印が出ない。
  - iPhone幅：プレビューの下端に「✎ 画像 0 を編集中／保存済み／保存」。最初の実装ではプレビューの`h-full`で帯がパネルからはみ出したので、`h-full`を3カラムの幅だけに効かせて直した。
  - 開発サーバーでheartbeatが10秒かかって503を返し、1回で「編集できなくなりました」になるのを見つけ、`session.ts`で直した。

### 未確認事項

- 「保存」「以前の保存に戻す」「最新のバージョンを読み込む」を押した後の表示（共有DBに書く／捨てるため）。
- 別アカウントの編集中表示、物理iPhone、Safari／Edge／Brave。
- 共通設定の画面（`ThemeWorkspace`）の言葉は、共通部品（保存済み／以前の保存に戻す）以外は未整理。

### Codexへ確認・引き継ぐ事項

- 機能契約の変更は無い。heartbeatの一時失敗を許すようにしたので、DB側の3分失効が唯一の失効条件になる（従来から正本はDB）。

## 34. 2026-09-18：編集パネルを1枚にし、保存を下端の帯へ（Opus 5・エフォート高）

利用者の指摘：「変更を破棄・保存の紫の囲みがデザイン的に違和感」「文字・背景色を押せば切り替わることが分からず、ただのボタンに見える」。
あわせて「みんなの最新の保存を読み込む」→「最新のバージョンを読み込む」へ改称（利用者の指定）。

### 決定（2026-09-18）

- タブをやめて1枚にする。背景色は1行なのでパネルの一番上に置き、その下に文字の欄を続ける。
- 「変更を破棄」「保存」はパネル下端の帯へ。利用者は「スクロールして探すのは不便」を心配していたため、
  **どの幅でも画面の下端に貼りつき、スクロールしても見える**ことを確認してから決めてもらった。

### 変更したファイルとUI

| ファイル | 変更 |
| --- | --- |
| `app/generator/[id]/GeneratorWorkspace.tsx` | 編集パネルを「見出し → 背景色 → 文字 → 下端の保存の帯」の1枚に。タブ（`panel`状態）と紫の囲み・枠を廃止。帯は変更が無いと「すべて保存済み · 日時 名前」＋「以前の保存に戻す」（上に開く小窓で作品と背景色を選べる）、直すと黄色で「未保存の変更 n件［破棄］［保存］」、仮の色だけなら「背景色が仮の色です［保存］」。スマホ用にプレビューへ重ねていた帯は、下端の帯と重複するので外した。掲載の切り替えを「上段の作品／下段の作品」へ |
| `app/generator/[id]/Inspectors.tsx` | `PageInspector`を1行（カラーピッカー・色の値・候補4つ）へ。`RestoreControl`に`bare`（開閉なしで小窓の中に並べる形） |
| `app/generator/[id]/ItemInspector.tsx` | 独自の縦スクロールを外した（パネル全体でスクロールする） |
| `app/generator/ui.tsx` | `Panel`の`highlight`を廃止し、`padding="none"`を追加（見出しと帯を端まで広げる） |

### 実ブラウザで見つけて直したこと

- 3カラムでも、上の案内・知らせの帯でページが縦に伸び、下端の帯が画面の外に出た → どの幅でも`sticky bottom-0`にした。
- それでも出なかった：パネルの`overflow-hidden`がstickyの基準をパネル内にしていた → 外した（スクロールは中身の列が持つ）。

### 実行した確認

- `npx tsc --noEmit --incremental false`、`npm run lint`、`npm test`（本体。当時は`.claude/worktrees`にある別作業のテストも数に入り28ファイル・417件と記録していた）、`npm run build`：すべて成功。
- 実ブラウザ（W37、**保存はしていない**）：PCで帯が画面下端に出る。作品名を変えると帯が黄色「未保存の変更 1件［破棄］［保存］」になり、「破棄」→確認→元に戻って「すべて保存済み」。スマホ幅でも帯が画面下端に出る。

### 未確認事項

- 「以前の保存に戻す」の小窓から実際に戻す操作（共有DBに書くため）。
- iPad幅（2カラム）での見え方は、スマホ幅とPC幅の間として未確認。

## 35. 2026-09-18：並び順をドラッグで入れ替えられるように（Opus 5・エフォート高）

利用者の依頼「並び順を変更の画面で、ドラッグで入れ替えられるようにしてほしい」。

### 変更したファイルとUI

| ファイル | 変更 |
| --- | --- |
| `app/generator/[id]/Inspectors.tsx` | `StructureDialog`の各行の左端に「⋮⋮」のつまみ。つまみを掴んでドラッグし、落とした位置へ差し込む。Weeklyではメインと Others の間で落とすと入れ替え（落とす先に「ここと入れ替え」）。ドラッグ中は掴んだ行が指に付いて動き、差し込む位置に紫の線。ダイアログの上端・下端に近づくと自動でスクロール。↑↓と「⇄」の選択はキーボード操作のために残した |
| `app/generator/[id]/workspace-types.ts` | `movePageItemTo`（同じ区分の中で指定位置へ差し込む。ページごとの件数は変えない）、`structureDrop`（どの行の上半分／下半分に落としたら何が起きるか） |
| `lib/generator/__tests__/structure-drag.test.ts` | 新規（9件） |

### 決めたこと・守ったこと

- HTML標準のドラッグ＆ドロップはiPhoneの指で動かないため、Pointer Eventsで自作した。ライブラリは足していない。
- 掴めるのはつまみだけ（`touch-action: none`はつまみにだけ付ける）。ほかの場所では今までどおりスクロールできる。
- 同じ区分の中は「入れ替え」ではなく「差し込み」。↑↓は隣と入れ替えるだけなので、遠くへ動かすのに何度も押す必要があった。
- 採用と掲載の間は、今までどおり動かせない（落としても元に戻る）。メインと Others の間は差し込みではなく入れ替え（各ページの件数を変えないDB契約のため。既存の`swapWeeklyFeatureItem`を使う）。
- 保存・ロック・DBは無変更。並べ替えた結果は今までどおり「保存」で確定し、未保存で閉じると保存／破棄を聞く。

### 実行した確認

- `npx tsc --noEmit --incremental false`、`npm run lint`、`npm run build`：成功。
  本体のテスト（`npx vitest run --exclude ".claude/**"`）は25ファイル・302件すべて成功。
  `npm test`だけだと、`.claude/worktrees/`にある別作業のテストまで拾って数が増える（§32〜34の件数はこれを含んでいた）。
- 実ブラウザ（W37）：メイン同士でドラッグすると差し込まれて「未保存」、Othersの「Salt Catchers」をメインの行へ落とすと入れ替わった。
  閉じて「変更を破棄」→ DBの並び・版（version 17）は変わらず、並び順のロックも残っていない。

### 未確認事項

- 物理iPhoneの指でのドラッグ（Pointer Eventsで書いているが、実機では未確認）。
- 採用・掲載のあるMonthly／Japan文書でのドラッグ（純関数のテストのみ）。

## 36. 2026-10-07：評価文の字間で前の行を変えない（Opus 5.5）

利用者の依頼「字間調整を各文字ごとに当てはめたい。いまは一律にしか設定できない」「1行目を調整して文字が割れないようにしても、2行目の修正を1行目も受けて割れてしまう」。対象は評価文。理想の仕様は利用者が示した：選択部分に字間を設定する、複数の字間を含めば `Mixed`、`Mixed` を数字で打ち替えるとその字間になる、その際に前の行へ影響しない。

経緯：最初に作品名などへ文字の帯（1文字ずつ並べて押して選ぶ）と行ボタンを入れたが、「作品名などはここまで要らない」「1文字ずつは直感的でない」と言われ、すべて取り除いた。作品名などのUIと挙動は従来のまま。

原因：選択範囲の字間（`kerns`）と `Mixed` は元から動いていた。前の行が変わるのは折り返しが先頭から詰める方式だから。2行目の行頭の文字（欧文は単語ひとかたまり）を詰めると1行目の末尾に収まるようになり、上がって1行目が変わり、語が割れる。

### 変更したファイルとUI

| ファイル | 変更 |
| --- | --- |
| `lib/generator/text-edit.ts` | `keepEarlierLines`：字間を変えた後の折り返しを描画と同じ関数で組み直し、選択範囲より前の行の範囲が変わるときだけ、行頭のかたまりのうち選択範囲に入っている文字の字間を、前の行へ上がらない最小の値（二分探索、em小数3桁へ切り上げ）にとどめる。ほかの文字は指定どおり |
| `app/generator/[id]/ItemInspector.tsx` | 評価文の字間入力で`keepEarlierLines`を通す（折り返しは`Render.bodyLines`を画面外のcanvasで呼ぶ）。とどめたときは字間欄の下に「行頭の「…」は前の行へ上がって行が変わらないよう、字間を n% にとどめました。」。評価文は選択なしでも全体の実効値を読み、文字ごとに違えば `Mixed`。範囲の案内に「プレビューで文字をドラッグして選ぶ」「前の行の折り返しは変わりません」を追記。数値欄は入力中は打った文字、離れたら実際に入った値を出す（effectでのsetStateをやめ、表示値を切り替える形に） |
| `lib/generator/__tests__/text-edit.test.ts` | `keepEarlierLines`（行の途中は手を入れない／行頭の1文字をとどめる／行頭の単語をまとめてとどめる／1行目は対象外）4件 |
| `docs/generator-specification.md` | 評価文の字間の規則を追記 |

### 決めたこと・守ったこと

- 保存形式（`tracking`／`kerns`）・API・ロックは無変更。とどめた値も通常の文字別字間として保存される。
- 全体（選択なし）の変更は前の行の保護の対象外（全体を変える操作なので）。全体へ揃える従来の挙動も維持。
- 前の行を守るのは「範囲より前の行」だけ。範囲を含む行とそれ以降は指定どおりに組み直る。
- iPhone（`allowTracking=false`）では従来どおり字間UIを出さない。

### 実行した確認

- `npx tsc --noEmit --incremental false`・`npm run lint`・`npm run build`：成功。`npx vitest run --exclude ".claude/**"`：31ファイル・338件すべて成功。
- 実ブラウザ（2026-07 Japan、画像2の評価文）：実文の2行目の行頭「通」から17文字を選んで -15%・-20% → 1行目は「…を共」で変わらず。行頭に長い英単語が来る下書き（1行目＝和文30字）で単語を選んで -20% → そのままなら1行目へ上がるところを -11.6% にとどめ、1行目は変わらず、案内が出て字間欄は -11.6 を表示。単語をまたぐ範囲で `Mixed` が出て、3 を入れると範囲が 3 に揃う。下書きは破棄し version 2 のまま。

### 未確認事項

- 和文の禁則（行頭禁則の文字が行頭に来る行）でのとどめ方（汎用の行比較なので動く想定だが実文では未確認）。

## 37. 2026-10-07：Monthly／Japanの表紙（画像01）とEP表記（Opus 5.5）

Koheiの依頼：「9月のMonthly Japanの表紙を採用5枚＋掲載1枚の計6枚で、見本画像のように斜めに並べる。これを画像ジェネレーターに入れたい。[EP]の表記がジェネレーターだと消えるのも無くしたい」。

### 表紙（コラージュ）

- 版面は見本（2000×2000）を実測した斜めの6枠（`Layout.COLLAGE`、1200基準へ0.6倍）。見本の各領域を切り出して描き戻すと画素差0で一致する。文字・ロゴは無い。
- 枠に入るのは文書の並びで**採用→掲載の先頭6作品**。左上→右上→中央右→右下→中央左→左下の順。採用5＋掲載1でも採用4＋掲載2でも同じ規則で埋まる。表紙は`itemIds: []`で、ジャケットは描画のたびに後ろのページから導出する（Weekly表紙と同じ考え方。並び替え・swapへ自動で追従する）。
- 切り抜き位置は作品ごとに横`coverFocusX`・縦`coverFocusY`（0〜1、外接矩形の中心に来る画像上の点。null＝中央）。Weeklyの`coverFocusX`と同じ欄を使う（1つの作品がWeekly表紙とMonthly表紙の両方に出ることは無い）。`coverFocusY`は`item.content`への任意キーの追加だけで、DB・APIの変更は無い。顔検出はWeeklyの帯だけ（コラージュは縦横どちらにも切るため）。
- 画像番号は表紙が01、採用の先頭は従来どおり02（`pageNumber()`に集約。表紙の無い旧文書は02始まりのまま）。PNG名は`monthly-japan_26_09_01.png`。
- 編集は表紙の枠を押して作品を選び、右の「ジャケットの切り抜き位置」で縦／横のスライダー（正方形のジャケットは枠の形に応じて動く軸が1つなので、動かない軸は出さない）。プレビュー小窓は斜めの枠の形で見える範囲を示す。保存は既存どおり作品ごと（item PATCH）。
- 新しく取り込む文書は先頭に表紙が付く。**既存の文書（例：2026-09 Japan）は「読み込み → Release Masterから取り込み直す」で表紙が追加される**（差分ダイアログに「表紙：追加」と出る）。並び順の保存（`generator_structure_save`）は画像の増減を受け付けないため、画像を足せる既存の経路は取り込み直し（`generator_reimport`）だけ。DB関数は変更していない。

### EP表記

- 取り込みで作品名の`[EP]`を外さない（Monthly／Japanも。Weeklyは元から残していた）。並び順の「EPは区分の末尾」は従来どおり。
- 既存文書の作品は`[EP]`が外れたまま保存されている。「Release Masterから取り込み直す」の文字情報の節に「作品名：TOU. → [EP] TOU.」が**手直しではない差分**として出るので、選んで反映 → 保存すれば戻る。外した形を「手で修正済み」と誤判定しないよう、再取り込みの`edited`判定と文字情報の差分の両方で旧形式を許容した。

### 変更したファイル

| ファイル | 内容 |
|---|---|
| `tools/generator-lab/core/layout.mjs` | `COLLAGE`（6枠の座標・描画順・継ぎ目のにじみ・外接矩形） |
| `tools/generator-lab/core/render.mjs` | `drawCollageCover`・`collagePlacement`。`drawPage`は`coverLayout === 'collage'`のときだけコラージュへ分岐（指定なしは従来のWeekly表紙） |
| `lib/generator/model.ts` | Monthly／Japanで先頭1枚だけ空の`cover`を許可。`coverFocusY` |
| `lib/generator/canvas-preview.ts` | `pageNumber()`・`coverItemIds()`・`coverLayout`・`COLLAGE_SLOT_LABELS` |
| `lib/generator/source.ts` | 取り込みで表紙を先頭に作る。`[EP]`を残す |
| `lib/generator/reimport.ts` | 差分に`coverMissing`。取り込み直しで表紙を保持／追加。旧EP形式を手直しに数えない |
| `app/generator/[id]/source-refresh.ts` | `[EP]`付きの作品名を最新値として出し、旧形式は手直しに数えない。画像番号は`pageNumber()` |
| `app/generator/[id]/CoverCropInspector.tsx` | コラージュ用の縦横スライダーと、斜めの枠の形のプレビュー。位置を動かしている間はスライダーを無効にしない |
| `app/generator/hit-test.ts` | 斜めの枠の当たり判定（描画順の逆から） |
| `app/generator/runtime.tsx` | 書体の確認と顔検出はWeekly表紙だけ。`focusY`を描画へ渡す |
| `app/generator/[id]/GeneratorWorkspace.tsx`・`ReimportDialog.tsx`・`Inspectors.tsx`・`GeneratorPreview.tsx`・`history/page.tsx` | 画像番号の集約、表紙追加の表示、Weekly判定を表紙の有無からfeature／othersの有無へ、表紙の文言 |

### 実行した確認

- `npx tsc --noEmit --incremental false`・`npm run lint`・`npm run build`：成功。`npx vitest run`：31ファイル・347件成功（新規9件：表紙の位置と導出・旧文書の番号・モデル検証・取り込み直しでの表紙追加／保持・旧EP形式・当たり判定）。`node --test tools/generator-lab/test/*.mjs`：61件成功。
- 描画コアで9月Japanの実ジャケット6枚を描き、事前にPythonで作った同じ配置の画像と比較（差は縁の再標本化だけ）。
- 実ブラウザ（固定データの`uipreview-temp`を一時的にJapan 8作品＋表紙へ書き換えて確認し、確認後に元へ戻した。画像取得・ロックAPIはPlaywrightで差し替え）：表紙が画像1・採用が2から、中央左の枠を押すと「中央左 · Garden」が選ばれ、縦位置スライダーで顔が枠に入る、ヘッダーが「未保存：画像1 画像6」、PNGが2400pxの`monthly-japan_26_08_01.png`で書き出せる。

### 未確認事項

- 共有DB上の実文書での「取り込み直し → 表紙追加」（この環境に共有DBの資格情報が無いため）。
- iPhoneでの縦横スライダーの操作感。

## 38. 2026-10-07：同じ日付どうしの並びを a-z・あいうえお順に（Opus 5.5）

Koheiの決定：「同じ日付どうしは、アルファベットであればa-z順、日本語ではあいうえお順」。漢字の読みは「辞書で自動推定＋Release Masterの読み列で上書き」を選んだ。

- 対象はMonthly／Japanの`sortAlbums`（採用・掲載それぞれ。初回取り込みと「取り込み時の規則で区分内を並べ直す」）。EP末尾 → 日付 → の順は変えず、最後のアーティスト名の比較だけを変えた。
- 以前は小文字の文字コード比較で、和文は読みと無関係（「細野→松田→斉藤→石川」）だった。いまは英字a-z（大文字小文字を区別しない）→ 日本語あいうえお順（`Intl.Collator("ja")`を読みに対して使う）。
- 読み：Release Masterに「読み」列（任意。無くてよい）があればその値、無ければkuromojiの推定（`lib/generator/artist-reading.ts`）。推定は人名で概ね正しいが、実例で「有元→ゆうもと」「幽体→かそけたい」と読み違える。直したい行だけ「読み」列に書けばよい。
- 辞書は`readGeneratorReleaseMaster`がシートの読み込みと並行して準備する（初回約2秒）。読み込めなければ名前のまま並べ、取り込み自体は止めない。Vercelへは`next.config.mjs`の`outputFileTracingIncludes`で辞書を同梱（ビルドの追跡結果で12ファイル同梱を確認）。
- WeeklyのOther Releases（`sortWeeklyOthers`）は変えていない。2026#37の実物投稿（カナの名前が漢字の名前より先）と一致させた並びのため。
- 既存文書の並びは`itemIds`に固定されているので、取り込み直しで「区分内を並べ直す」を選んだときだけ新しい規則で並ぶ。

確認：`npx vitest run` 32ファイル・351件成功（新規4件：漢字の読み順・英字a-zと日本語の前後・読み列の優先・日付とEPの優先）。`tsc`・`lint`・`build`成功。

## 39. 2026-10-08：Monthly（洋楽）の表紙を3×3に（Opus 5.5）

Koheiの指摘：「Japanの表紙を作ってもらったが、Monthly（洋楽）の1枚目は左上から順に投稿順にタイルで隙間なく3-3-3で9枚が並ぶ仕様。変えてほしい」。§37の斜めの6枠はJapanの見本から作ったもので、Monthlyにも同じ版面を当てていた。

### 変更

- Monthlyの表紙は、採用→掲載の先頭**9作品**を400×400の3×3で隙間なく並べる（`Layout.GRID`）。順は左上→上中央→右上→中央左→中央→中央右→左下→下中央→右下。文字・ロゴは無し。9件に満たない月は足りない枠が白のまま（作品を繰り返さない）。
- Japanは§37の斜めの6枠のまま（`Layout.COLLAGE`）。
- 版面は`canvas-preview.ts`の`coverLayoutOf(series)`で企画から決める（weekly／grid／collage）。`GRID`は`COLLAGE`と同じ形（SLOTS・DRAW_ORDER・BLEED・boxOf）にし、`Layout.COVER_TILES`から引くので、描画（`drawCollageCover`）・当たり判定・切り抜き位置UIは両方で共用。
- 表紙は`itemIds: []`のまま描画のたびに導出するので、**既存のMonthly文書もデータの変更なしで次の表示から3×3になる**。DB・API・保存形式は変えていない。
- 切り抜き位置（`coverFocusX`／`coverFocusY`）はそのまま効く。正方形のジャケットは正方形の枠にぴったり収まるので、Monthlyでは通常スライダーが出ない（正方形でないジャケットだけ動く軸が出る）。
- 枠の名前（`COVER_SLOT_LABELS`）、並び順ダイアログ・取り込み直しの差分・切り抜きUIの「先頭n作品」は企画ごとの枠の数で出す。

### 変更したファイル

`tools/generator-lab/core/layout.mjs`（`GRID`・`COVER_TILES`）、`tools/generator-lab/core/render.mjs`、`lib/generator/canvas-preview.ts`、`lib/generator/source.ts`（コメント）、`app/generator/hit-test.ts`、`app/generator/runtime.tsx`、`app/generator/[id]/CoverCropInspector.tsx`・`GeneratorWorkspace.tsx`・`Inspectors.tsx`・`ReimportDialog.tsx`、`app/generator/GeneratorPreview.tsx`、テスト2件。

### 実行した確認

- `npx tsc --noEmit --incremental false`・`npm run lint`・`npm run build`：成功。`npx vitest run`：36ファイル・477件成功（新規2件：Monthlyの先頭9作品の導出と9件未満、3×3の当たり判定と境目）。`node --test tools/generator-lab/test/*.mjs`：61件成功。
- 描画コアを一時ページで直接呼び、番号付きの仮ジャケットで確認：Monthlyは1〜9が行ごとに並び、境目に白い下地が出ない（境目の画素0件）。Japanの斜め6枠は従来どおり。一時ページは削除済み。

### 未確認事項

- 実文書（実ジャケット）の編集画面での表示と、表紙の枠を押したときの作品選択・ラベル表示（実ブラウザでのアプリ画面は未確認。当たり判定はテストで確認）。

## 40. 2026-10-08：評価文のカギ括弧などを自動で詰める（Opus 5.5）

Koheiの依頼：「、は文字詰めされているが、「」や『』などがされておらず文章に空白が目立つ。カギ括弧なども自動で詰めるようにできるか」。

### 変更

- 原因：本文の約物の詰めは`Layout.TYPE.body.punct.chars = '、。'`だけが対象で、括弧類は全角のまま組まれていた。
- 閉じ括弧類 `，．）〕］｝〉》」』】”〟` は句読点と同じく右半分（14px）、開き括弧類 `（〔［｛〈《「『【“〝` は左半分（14px）を詰める。開き括弧は字形を左へ14pxずらして描くので、行頭の「もインクが本文枠の左端に揃う（`textEngine.mjs`の`cl.trimLeft`）。
- 括弧類は全角幅（文字サイズの0.9倍以上）の字形のときだけ詰める。`、。`は従来どおり無条件（figma.pngと画素一致を確認済みの経路を変えない）。
- 送り幅を描画・折り返し・編集欄の行分け・当たり判定が同じ値で使うので、画面とPNGは一致する。保存形式・API・DBは変えていない。

### 既存文書への影響

- 括弧を含む評価文は、次の表示から詰まって組み直される。**行数が減る（または折り返し位置が変わる）ことがあり、行間「自動」の文書は行送りも合わせて変わる**。例：2026-09 Monthlyの Tinashe『Popstar』の冒頭5文は6行→5行。
- 以前に手で括弧へ字間（`kerns`）を入れて詰めていた文書は、自動の詰めと足し合わされて詰まりすぎることがある。気になる箇所はその文字の字間を0へ戻す。

### 変更したファイル

`tools/generator-lab/core/layout.mjs`（`punct.close`・`punct.open`）、`tools/generator-lab/core/textEngine.mjs`（詰め量と描画位置）、`tools/generator-lab/test/review-check.mjs`（テスト1件）、`docs/generator-specification.md`。

### 実行した確認

- `npx tsc --noEmit --incremental false`・`npm run lint`：成功。`npx vitest run`：477件成功。`node --test tools/generator-lab/test/*.mjs`：62件成功（新規1件：括弧ごとの詰め量、行頭の開き括弧の描画位置、幅の狭い字形を詰めないこと）。
- 一時ページで実書体（Noto Sans JP）を読み込み、本番の画面の評価文を修正前後で並べて目視確認。括弧の前後の空きが消え、行頭の「が左端に揃う。一時ページは削除済み。

### 未確認事項

- 実文書の編集画面での表示（本番デプロイ後に確認）。

## 41. 2026-11-07：動画（MP4）の書き出し（Opus 5.5）

音楽タブ（端末内保存）の曲・範囲・フェードを使い、画像をMP4にする。設計は[動画書き出しと音楽の共有](./generator-video-music-plan.md)。

### 変更したファイルとUI

- `app/generator/video-export.ts`：変換の本体。`VIDEO_ENCODER_READY` の案内を廃止し、WebCodecs＋`mediabunny@1.62.1`（固定版。動的importなので編集画面の初回読み込みには載らない）で作る。
  - 画像：`renderTiled` の出力（1200／2400px）を半分ずつ縮めてから1080pxへ。30fpsで同じ絵を並べる（1枚だけ取り込み、時刻だけ変える）。H.264、8Mbps上限、キーフレーム5秒ごと。
  - 音声：試聴用の再生とは別に読み直す（試聴用は端末の出力に合わせて48kHzなどへ変換されるため）。WAV／AIFFは `parsePcm`、それ以外は元の周波数を mediabunny で調べて `OfflineAudioContext` で読む。区間とフェードを掛けたステレオを AAC 256kbps に。44.1k／48k以外（96kHzのWAVなど）だけ48kHzへ変換。
  - H.264の種類は書き出し前に**実際に2フレーム符号化して**選ぶ（High → だめなら Constrained Baseline）。iOSシミュレーターのSafari 26.3は High／Main を「対応」と答えるのに出力が返らず止まった。
  - 対応しないブラウザ（WebCodecsが無い、H.264／AACを作れない）は理由を出して止める。
- `GeneratorPreview.tsx`：「動画を書き出す」で描画→変換→保存。変換中は「動画の書き出しを中止」。書き出し後、共有に対応する端末では「動画をアプリで送る」（共有シート）。Safariは押した直後でないと共有シートを開けないので、変換の後にもう一度押してもらう形。画像か音楽の設定を変えると消える。
- `BulkVideoExportButton.tsx`：「全ページを動画つきで書き出す（ZIP）」。`buildArchiveEntries` に追加した `entry`（ページごとに中身と名前を差し替える）で、表紙はPNG、採用・掲載はMP4にして `<archive>_動画.zip`。はみ出し検査・中止は既存のZIPと共通。ZIPはダウンロードのみ。
- `lib/generator/video.ts`：`fadeGain`・`cutAudio`（区間の切り出し・フェード・ステレオ化）と定数（フェード秒数は MusicPanel から移動）。

### 維持した機能契約

- 共有DB・Release Master・保存・ロックには触れない（音楽設定は従来どおり端末内）。PNGの書き出し条件（はみ出し等だけで止め、未保存では止めない）は動画も同じ。

### 確認

- `npx tsc --noEmit --incremental false` / `npm run lint` / `npm test`（36ファイル・388件）/ `npm run build` 成功。
- アプリ内ブラウザ（Chromium 152）で `/generator/uipreview-temp`：
  - 1枚（MP3・開始10.5秒・20秒・フェード両方）：H.264 High 1080×1080 30fps＋AAC 44.1kHz。ffmpegで全フレーム読めた。1秒ごとに音程が変わるテスト信号で、区間の位置が一致。フェードは頭1秒・終わり2秒の直線。所要約10秒、1.4MB。
  - 全ページZIP：MP3（20秒）と24bit AIF（Release MasterのStart Time 1:09から59秒）の2本。AIFは元音源と相関0.9999、AAC実測251kbps。所要約25秒。
  - 画質：同じ画像のPNG（2400px）をlanczosで1080pxにしたものとの PSNR(Y) 34〜35dB。文字はくっきり、背景の細かい質感がわずかに丸まる。
  - 中止、非対応時の案内（1枚・ZIP）、「動画をアプリで送る」（共有APIを差し替えて確認）。
- Safari：確認用ページで WebCodecs＋mediabunny の同じ処理を実行。Mac Safari 26.3 は High で作成・ffmpegで再生可。iOSシミュレーター（iOS 26.3）は Baseline なら作成・再生可、High は止まる（上記の自動切替で対応）。どちらも MP3 を元の44.1kHzのまま読め、`navigator.canShare` で mp4 を共有できる判定。

### 2026-11-07 追記：PCブラウザの仕上げ（利用者の指示で iPhone は後回し）

- **AACの先頭の遅延を打ち消す**：端末ごとに短い雑音を AAC で符号化・復号して遅延を実測し（`measureDelay`。Chrome・Safari とも2112サンプル）、その分だけ早い時刻から音を置いて edit list で切り落とす。元音源との相互相関で、ずれ 0 サンプルを確認。
- **Safari の AAC が256kbpsにならない**：可変ビットレート（既定）だと指定を無視して約93kbpsになった。固定ビットレートで指定するよう変更（Safari 256kbps、Chrome 250kbps）。
- **Safari の映像の色**：キャンバスの色変換を Safari に任せると、テレビ用の範囲の値なのに「フルレンジ」と書かれ、黒が浮いて明るくなった（RGB の PSNR 26dB）。色変換を自前（`rgbaToI420`、BT.709）にし、H.264 の確認で符号化器が名乗る範囲（Safari はフルレンジ、Chrome はテレビ用）に合わせて渡す。両方 34〜35dB、AVFoundation（QuickTime と同じ再生系）のサムネイルも元画像と同じ明るさ。
- **Safari はタブが裏に回ると変換が止まる**（表に戻すと続きから再開する）。進捗の文言に「このタブを表示したままに」と添えた。
- 書き出せない理由の見出しを、音楽タブのある画像では「PNG・動画を書き出せない理由」に。
- 確認用の固定データ（`uipreview-temp`）に表紙を足し、動画つきZIPに表紙PNG（2400px）が入ることを確認。

確認したブラウザ：
- アプリ内ブラウザ（Chromium 152）と利用者の Chrome 157（拡張機能経由・実際のファイル選択）：1枚と全ページZIPを画面から書き出し、ffmpeg で再生・長さ・区間・フェード・ずれ 0 を確認。
- Mac Safari 26.3：確認用ページに一時的な自己テスト（書き出しの本体 `buildVideo` を通す）を入れて MP3・AIF を書き出し、同じ項目と色を確認。自己テストは削除済み。画面のボタンからの操作は、Safari を外から操作するのに設定変更が要るため行っていない（ボタンから先の処理は Chrome と共通）。
- `npm test` 36ファイル・394件、tsc・lint・build 成功。

### 2026-11-08 追記：音声を 320kbps に

- 利用者の指示で AAC を 256kbps → 320kbps に変更（`VIDEO_AUDIO_BITRATE`。固定ビットレート）。Chromium で全ページZIPを書き出し、実音源の59秒で 315kbps、元音源とのずれ 0、ffmpeg で再生可を確認。Safari は 2026-11-07 の測定で固定 320kbps が 321kbps になることを確認済み（書き出し全体は未再確認）。
- フレームレートは 30fps のまま（2fps などに下げても59秒で約1MBしか減らず、Instagram の目安 23〜60fps を外れる危険のほうが大きい）。59秒の動画は約5MB。

### 未確認事項

- 物理iPhone（後回し。iOSシミュレーターでは High が止まり Baseline で動く。自動で切り替える）。
- 共有シートから Instagram への投稿（Mac の Chrome・Safari では「動画をアプリで送る」が出る。押した先は OS の画面なので未操作）。
- Windows の Chrome・Edge（AAC の遅延や色の範囲は書き出し前の確認で自動判定するが、実機では未確認）。

## 42. 2026-11-08：動画の音楽を画像と同じ仕様で共有（Opus 5.5）

利用者の依頼：「動画の音楽設定と音声ファイルを『画像と同じ仕様』で保存・共有し、ほかのメンバーが別の端末から作業を引き継げるようにする」。保存先は Backblaze B2（計画書 §3-7 で決定済み）。設計は[計画書 §3-0](./generator-video-music-plan.md)、保存の契約は[共有保存 §8](./generator-shared-storage.md#8-動画の音楽2026-11-08)。

### 利用者が決めた仕様

- ロック・引き継ぎ・未保存・離れるときの確認・版の競合・履歴・過去版の復元・requestId の再送は画像と同じ。
- 音楽タブの変更も「未保存の変更」に数え、同じ「保存」で作品・背景色・音楽をまとめて確定する。
- 音声は選んだ時点でアップロード（ロック必須）。MP3 は変換せず、WAV／AIF は AAC 256kbps。1ファイル50MBまで。
- この端末の既存設定は、共有側が空なら「未保存」として出し、保存すれば共有に移る。
- 対象月の終わりから1年後に音声を自動で削除（既存の日次 Cron に足す）。

### 変更したファイルとUI

| ファイル | 変更 |
| --- | --- |
| `supabase/migrations/202611080001_generator_audio.sql` | 新規。`generator_audio` 表、`generator_check_assets`・`generator_save` の差し替え、音声の準備・確定・読み出し・期限切れの RPC（共有保存 §8） |
| `lib/generator/model.ts`・`commands.ts` | `content.music`（`parseItemMusic`）、ページの `musicItemId`、ページの PATCH の `{bgColor, musicItemId?}` |
| `lib/generator/b2.ts` | 新規。SigV4 のクエリ署名、B2 上の検査（サイズ・SHA-256・先頭バイト）、版を指定した削除 |
| `lib/generator/audio.ts`・`app/api/generator/documents/[id]/audio/**` | 新規。prepare／complete／読み出し、期限切れの削除 |
| `app/api/cron/supabase-keepalive/route.ts` | 休止防止のあとに音声の自動削除 |
| `lib/generator/video.ts` | `content.music` の読み替え・更新（`musicPreference`・`updateMusic`・`musicIsEmpty`・`legacyMusic`・`chosenMusicItem`） |
| `app/generator/audio-files.ts` | 新規。IndexedDB のキャッシュ（音声IDごと）、旧設定の読み出しと消去、変換の判断、B2 への直接 PUT（進み具合つき）、読み出しと SHA-256 の確認 |
| `app/generator/video-export.ts` | `encodeAacForStorage`（保存用の AAC 256kbps。動画と同じく先頭の無音を edit list で切り落とす）・`mp4AudioCodec`。書き出しの音声は直前に読む（`VideoPlan.load`） |
| `app/generator/music-store.ts` | 端末内の保存をやめ、下書きを当てた文書から読み、変更は編集画面へ渡す形に作り替え。共有の音声は要るときだけ読む |
| `app/generator/MusicPanel.tsx` | 送信中の％・失敗と「いま送る」・共有の音声の読み込み・期限切れの表示。説明文を「アップロードして『保存』で共有」に |
| `app/generator/[id]/GeneratorWorkspace.tsx` | 音楽の下書き（作品の `music`、ページの `pageMusic`、未送信の `localAudio`）、未保存の集計・帯・ヘッダー・離れるときの確認への算入、「保存」での送信と確定、破棄・再読込・一時保存からの復元、旧設定の読み込み。編集できない画像では音楽タブも理由だけを出す |
| `app/generator/[id]/workspace-types.ts` | `imageSaveTargets` に曲の選択、`same()` をキーの順に左右されない比較に（jsonb はキーを並べ替えて返すため） |
| `app/generator/GeneratorPreview.tsx`・`history/page.tsx` | 書き出し済み動画の判定キー、履歴の対象名「背景色・曲の選択」 |
| `content/how-to-use.md` | 「投稿画像ジェネレーターの音楽（動画）」の節 |

### 維持した機能契約

- 画像の保存・ロック・履歴の粒度は変えていない。曲・範囲は作品（item）、曲の選択はページ（page）の対象別 PATCH に乗せただけ。保存の順序（作品 → ページ）と止め方（v2 §8-2）も同じ。
- 未保存でも PNG・動画は書き出せる（2026-09-13）。書き出しは画面の内容（下書き）で行う。
- 一時保存（復旧用コピー）のキー・形式は同じ。文書に `music`・`musicItemId` が入るだけ。

### 実行した確認

- `npx tsc --noEmit --incremental false`・`npm run lint`・`npm run build`：成功。`npx vitest run --exclude ".claude/**"`：38ファイル・419件成功（新規：DB 4件、B2 署名 4件、音声 API 6件、モデル 7件、保存対象・比較 2件、音楽の計算 2件）。
- 実バケット（B2）：一時スクリプトで署名付き PUT → 照合（一致／不一致）→ 版を指定した削除 → HEAD 404 を確認。試験用オブジェクトは残していない。
- 内蔵ブラウザ（`generator-preview-3458`、固定データの `uipreview-temp`。ロック・音声 API・保存は画面内で差し替え、**共有DB・B2 には書いていない**）：
  - 端末に残っていた §41 の設定（MP3 と範囲）が「未保存」として読み込まれ、「保存」で MP3（6MB）がそのまま送られてから、作品の保存に `music`（新しい audioId・開始10.5秒・20秒・フェード両方）が載った。
  - 24bit の WAV（30秒）を選ぶと AAC の m4a に変換して送り（％表示）、帯が「未保存の変更 1件」に。範囲を変えて「保存」すると作品の保存に audioId と範囲が載った。
  - 掲載ページで「下」を選ぶと「未保存の変更 1件」、破棄で元に戻り、保存でページの `{bgColor, musicItemId}` が送られた。
  - 保存用 AAC のビットレート：ノイズ入りの30秒の WAV で 986KB（容器込み 263kbps）。純音だけのテスト信号では約185kbpsと少なく出た（符号化器が単純な信号を少ない量で作るため）。

- 実共有DB・実 B2（マイグレーション適用後。利用者の指定で2026-10 Monthly `f5ac06a4…`、Kohei、`generator-preview-3458`）：
  - 画像 2「Life 1」で試験用の WAV（10秒）を選ぶ → AAC の m4a に変換して B2 へ直接 PUT → サーバーの照合で ready（329,492 bytes、期限 2027-11-01 0時 JST）→「保存」で作品 版2・背景色 版2、文書 版3。
  - 手元の IndexedDB のキャッシュを消して開き直す → 署名付きURLから読み直してファイル名・長さ・波形が出る → そのまま MP4 に書き出せた（10秒、905KB。ダウンロードは画面内で止めた）。
  - 同じ人の別タブがロックを持っている間は「ほかの画面でこの作品を編集中」で送信が止まり、ロックの失効後に「いま送る」で通った。タブを閉じる操作（ツール経由）では解放されず、3分の失効を待った。
  - 「以前の保存に戻す」で作品・背景色を版1の内容へ戻した（文書 版5、作品 版3、ページ 版3、`music` なし、背景色 null、ロック0件）。戻したことは履歴に残る。試験用の音声 `claude-test-tone.m4a` は `generator_audio` と B2 に残り、期限（2027-11-01）で自動削除される。
- この確認で、背景色が未設定の版へ戻すと既定の色が「未保存」として残ることを見つけて直した。復元の説明も「背景色・曲の選択」に直した。

### 未確認事項

- 別のメンバー（別アカウント）に止められる表示と、別の人が開いたときの引き継ぎ。利用者の判断で、本番で実際に使いながら確かめる。
- Vercel Production での動作（B2 環境変数は登録済み。PR #17 のマージ後に確かめる。環境変数の値が正しいかも、このとき分かる）。
- 物理 iPhone、Safari での変換・アップロード。

### 表紙について

- 表紙（Monthly／Japan）は先頭の作品のジャケットを並べるので、それらの作品の音楽の下書きも表紙の「未保存」に数える（Time の補完で作られた下書きと同じ既存の数え方）。表紙で「破棄」すると、それらの作品の音楽の下書きも捨てる。


## 43. 2026-11-08：背景色を作品に追従させる（Opus 5.5）

利用者の指摘：Release Master の取り込み規則で並びが変わると、前の投稿順の背景色が新しい作品に当たっていた。

### 変えたこと

- 色の保存先はページのまま（`page.bgColor`）。並びが変わったときに、色を作品のいたページから持ってくる。規則は [page-colors.ts](../lib/generator/page-colors.ts)：同じ区分の前のページだけを見て、先頭の作品から順に、色が設定されている最初のページの色を使う。掲載は2作品で1色なので上の作品が優先。表紙と Others はページの色のまま。
- 取り込み直し（[reimport.ts](../lib/generator/reimport.ts)）：`resort` のとき位置でページを使い回していたのをやめ、作品からページを探す。ページIDも色と一緒に作品についていく。掲載の組み替えで1ページが2つへ分かれたら、残りは新しいIDで同じ色を持つ。
- 手動の並び替え：[202611080002_generator_structure_colors.sql](../supabase/migrations/202611080002_generator_structure_colors.sql) で `generator_structure_save` を差し替え、作品が動いた分の `bgColor` を移す。ページのIDと並びは変えず、API の形も同じ。色が変わったページは `page_versions` を進める。履歴からの並び順の復元も同じ規則。
- [GeneratorWorkspace.tsx](../app/generator/[id]/GeneratorWorkspace.tsx)：並び順の編集中のプレビューも同じ規則で色を移す。取り込み直しの完了メッセージを「背景色は作品についていきます」へ変更。

### 未設定になる場合

新しく入った作品、区分をまたいだ作品（Weekly のメイン↔Others の入れ替え、採用↔掲載の移動）は色が未設定になる。区分が変わると版面も変わるため。

### 実行した確認

- `npx tsc --noEmit --incremental false`・`npm run lint`・`npm run build`：成功。`npx vitest run --exclude ".claude/**"`：39ファイル・448件成功（この変更の新規は10件。残りの増分は同じ作業ツリーの別作業 saved-tracks のテスト）。
- 内蔵ブラウザ（`generator-preview-3458`、`uipreview-temp` の固定データを一時的に採用2件へ変更して確認後に元へ戻した。ロック API は画面内で差し替え、共有DBには書いていない）：「並び順を変更」で Blue Rondo を1つ下げると、サムネイルの色が作品と一緒に入れ替わった。

### 未確認事項

- `202611080002_generator_structure_colors.sql` は2026-11-08に利用者がSQL Editorで適用済み。実文書での並び替えの保存はまだ試していない。
- 実文書での取り込み直しの通し確認（本番への反映はこの変更のデプロイ後）。すでに色がずれた文書は自動では戻らない。

## 44. 2026-12-11：スマホ対応とキャプション（Opus 5.5）

利用者の依頼「画像作成のモバイル対応」「投稿のキャプションをコピーできる機能」。2026-09-09の「モバイル版の提供範囲を再検討」には、利用者が「PCと同じ機能を全部」を選んで答えた。

### 変更したUI

- 編集画面（640px未満）：共通設定・変更履歴・使い方を「メニュー ▾」（PCの「読み込み ▾」と同じメニュー）へ畳んだ。PCの見出し行は変えていない
- プレビュー（640px未満）：幅を`max(10rem, 30dvh)`に留め、見出し行の「大きく／小さく」で全幅にする。操作の案内文はスマホで隠し、書き出しのボタンは「PNG」「送る」「動画」に短くした。iPhone 13の幅で、プレビューの下に編集欄が約250px見える（以前はほぼ見えなかった）
- 字間：スマホでも出す（`allowTracking`の`phone`判定を削除）
- 全ページの書き出し：指で操作する端末（`pointer: coarse`）で複数ファイルの共有ができるときは「全ページを送る」を主にし、描き終えたら「n枚を送る」をもう一度押してもらう（iOS Safariは押した直後にしか共有シートを開けない）。ZIPも横に残す。PCは従来どおりZIP
- キャプション：見出し行の「キャプション」。Weekly は同日にKoheiが貼った Week 50 の投稿文の形（メイン📀＋そのほかの注目リリース）で追加した。メイン（全作品）と画像ごと（採用＝作品＋評価文、掲載＝2作品）。画面に出ている内容（未保存の修正を含む）から作り、直してからコピーできる。保存しない。見出しの絵文字は月ごとの既定（8〜10月は実際の投稿の🌊🎇🎃、他は仮）から変えられる
- Saved Tracks：キャプション、スマホでの「全n枚をアプリで送る」、一覧とプレビューの高さ、「左の一覧から」の文言

### キャプションの書式の根拠

`lib/generator/caption.ts`。Kohei の手元の`editorial/monthly-review/ig_caption_2026_{08,09,10}_*`と`editorial/saved-tracks/saved_2026-10_post.md`（Release Master の F用タブの完成版セルを書き写したもの）に合わせた。Weekly は2026-12-11にKoheiがチャットへ貼った Week 50 の投稿文に合わせた。

### 維持した機能契約

API・保存形式・ロック・履歴・PNGの描画結果は変えていない。キャプションは文書に保存しない。

### 確認

- `npx tsc --noEmit`、`npm run lint`、`npm test`、`npm run build`
- `uipreview-temp`をPlaywrightのiPhone 13・iPad・1440pxで表示（ロックのAPIだけ応答を差し替え）。横スクロールなし、PCの3カラムは変化なし。キャプション・並び順のダイアログがスマホで下から出ることを確認

### 未確認

- 物理iPhoneでの共有シート（「n枚を送る」）とクリップボード。§24の受入はまだ
- Saved Tracks のスマホ表示（ローカルではSpotifyを読めないため曲が出ない状態でのみ確認）

