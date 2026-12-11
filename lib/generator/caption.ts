import type { Fields, GeneratorDocument } from "./model";
import { isoWeek } from "./canvas-preview";

/**
 * Instagram の投稿文（キャプション）。2026-12-11 追加。
 *
 * 書式は漂流音楽が実際に投稿してきた文（Release Master の F用_Monthly／F用_Japan の完成版セル、
 * 2026年8〜10月分）に合わせている。作品の並びは画像と同じ（採用 → 掲載、ページ順）。
 * ここで作るのは下書きで、画面で直してからコピーする。文書には保存しない。
 */

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/**
 * Monthly の見出しの絵文字。8〜10月は実際の投稿（🌊 🎇 🎃）、それ以外は季節からの仮の案。
 * Japan は毎月 🎌。画面で変えられる。
 */
const MONTHLY_EMOJI: Record<number, string> = {
  1: "🎍", 2: "❄️", 3: "🌸", 4: "🌷", 5: "🎏", 6: "☔️",
  7: "🎐", 8: "🌊", 9: "🎇", 10: "🎃", 11: "🍁", 12: "🎄",
};

export const CAPTION_RULE = "━━━━━━━━━";

export type CaptionWork = Pick<Fields, "title" | "artist" | "trackNo" | "track"> & Partial<Pick<Fields, "text">>;
export type CaptionPage = { no: number; kind: "adopted" | "listed"; works: CaptionWork[] };

type MonthlySeries = "monthly" | "japan";

function marks(series: MonthlySeries) {
  return series === "japan" ? { album: "💽", track: "🔥" } : { album: "💿", track: "🌟" };
}

function clean(value: string | undefined): string {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

/** 「💿 作品 / アーティスト」と「🌟 M4「曲名」」の2行。曲が無ければ1行だけ。 */
export function workLines(series: MonthlySeries, work: CaptionWork): string[] {
  const mark = marks(series);
  const title = clean(work.title), artist = clean(work.artist);
  const lines = [`${mark.album} ${[title, artist].filter(Boolean).join(" / ")}`];
  const track = clean(work.track), no = clean(work.trackNo).replace(/^M/i, "");
  if (track || no) lines.push(`${mark.track} ${no ? `M${no}` : ""}${track ? `「${track}」` : ""}`);
  return lines;
}

/** 文書の対象月（period.start の年月）。 */
export function captionMonth(document: Pick<GeneratorDocument, "period">): { year: number; month: number } {
  const [year, month] = document.period.start.split("-").map(Number);
  return { year, month };
}

export function defaultHeaderEmoji(series: MonthlySeries, month: number): string {
  return series === "japan" ? "🎌" : MONTHLY_EMOJI[month] ?? "🎧";
}

/** 画像の並び（表紙を除く採用・掲載のページ）から、キャプションに載せる作品を取り出す。 */
export function captionPages(document: GeneratorDocument): CaptionPage[] {
  const items = new Map(document.items.map(item => [item.id, item]));
  const first = document.pages[0]?.kind === "cover" ? 1 : 2;
  return document.pages.flatMap((page, index) => {
    if (page.kind !== "adopted" && page.kind !== "listed") return [];
    const works = page.itemIds.flatMap(id => {
      const item = items.get(id);
      return item ? [item.content.fields] : [];
    });
    return works.length ? [{ no: index + first, kind: page.kind, works }] : [];
  });
}

/** メインのキャプション（1投稿ぶん全体）。 */
export function mainCaption(
  series: MonthlySeries,
  period: { year: number; month: number },
  pages: CaptionPage[],
  emoji = defaultHeaderEmoji(series, period.month),
): string {
  const monthName = MONTH_NAMES[period.month - 1] ?? "";
  const ja = `${period.year}年${period.month}月`;
  const head = series === "japan"
    ? [
      `${emoji} Japan Release ${monthName} ${period.year} ${emoji}`,
      `${ja}の新譜・おすすめ邦楽アルバム`,
      "",
      `漂流音楽が選ぶ、${ja}の新譜💯`,
      "聴き逃してほしくないアルバムをまとめました",
      "おすすめトラックだけを集めたプレイリストはプロフィールのリンクから🎧️",
    ]
    : [
      `${emoji} Monthly Selection ${monthName} ${period.year} ${emoji}`,
      `${ja}の新譜・おすすめ洋楽アルバム`,
      "",
      `漂流音楽が選ぶ、${ja}の一枚たち💯`,
      "聴き逃してほしくないアルバムをまとめました",
      "おすすめトラックを集めたプレイリスト🎧️はプロフィールのリンクから！",
    ];
  const body = pages.flatMap(page => page.works).map(work => workLines(series, work).join("\n")).join("\n\n");
  const tags = series === "japan"
    ? "#新譜 #邦楽 #japanesemusic #albumoftheday #musicdiscovery"
    : "#新譜 #洋楽 #newmusic #albumoftheday #musicdiscovery";
  return [...head, CAPTION_RULE, body, CAPTION_RULE, "あなたの今月の一枚も、教えてください。", tags].join("\n");
}

/** 画像ごとのキャプション。採用は作品＋評価文、掲載は2作品を空行で分ける。 */
export function pageCaption(series: MonthlySeries, page: CaptionPage): string {
  if (page.kind === "adopted") {
    const work = page.works[0];
    const text = (work?.text ?? "").trim();
    return ["✴︎", ...workLines(series, work), ...(text ? ["", text] : [])].join("\n");
  }
  return ["✴︎", page.works.map(work => workLines(series, work).join("\n")).join("\n\n")].join("\n");
}

export type SavedTrackCaptionTrack = { title: string; artist: string };

/** Saved Tracks（毎週月曜のストーリー）。2026年10月の投稿文に合わせた。 */
export function savedTracksCaption(tracks: SavedTrackCaptionTrack[]): string {
  return [
    "🔊 Saved Tracks Playlist Update 🔊",
    `漂流音楽メンバー注目の新曲を集めたプレイリスト「Hyoryu's Saved Tracks」から${tracks.length}曲を紹介✅`,
    CAPTION_RULE,
    ...tracks.map(track => `💿 ${[clean(track.title), clean(track.artist)].filter(Boolean).join(" / ")}`),
    CAPTION_RULE,
    "プレイリスト🎧️はプロフィール欄のリンクから🔗",
    "あなたの最近のおすすめの一曲も教えてください。",
    "",
    "#newmusic #newrelease #releaseradar #discovermusic #newmusicalert",
  ].join("\n");
}

export type WeeklyCaptionWorks = { feature: CaptionWork[]; others: CaptionWork[] };

/** Weekly の作品。メイン（feature）とそのほか（others）をページ順に取り出す。 */
export function weeklyCaptionWorks(document: GeneratorDocument): WeeklyCaptionWorks {
  const items = new Map(document.items.map(item => [item.id, item]));
  const pick = (kind: "feature" | "others") => document.pages
    .filter(page => page.kind === kind)
    .flatMap(page => page.itemIds.flatMap(id => {
      const item = items.get(id);
      return item ? [item.content.fields] : [];
    }));
  return { feature: pick("feature"), others: pick("others") };
}

/** Weekly の週番号（画像の表紙と同じ数え方）。 */
export function weeklyCaptionWeek(document: Pick<GeneratorDocument, "period">): { year: number; number: number } {
  const computed = isoWeek(document.period.start);
  return { year: computed.year, number: document.period.weekNumber ?? computed.number };
}

const titleArtist = (work: CaptionWork) => [clean(work.title), clean(work.artist)].filter(Boolean).join(" / ");

/** Weekly のキャプション。2026年 Week 50 の投稿文（Kohei が 2026-12-11 に貼ったもの）に合わせた。 */
export function weeklyCaption(week: { year: number; number: number }, works: WeeklyCaptionWorks, emoji = "🌊"): string {
  return [
    `${emoji} New Release ${week.year} Week ${week.number} ${emoji}`,
    "今週の新譜・おすすめリリース",
    "",
    `${week.year}年第${week.number}週、漂流音楽が選ぶ今週の新譜🔥`,
    CAPTION_RULE,
    ...works.feature.map(work => `📀 ${titleArtist(work)}`),
    CAPTION_RULE,
    ...(works.others.length ? ["そのほかの注目リリース", ...works.others.map(titleArtist), CAPTION_RULE] : []),
    "今週、楽しみにしている一枚を教えてください。",
    "#新譜 #newmusic #newrelease #musicdiscovery",
  ].join("\n");
}
