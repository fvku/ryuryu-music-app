/**
 * AOTY決選投票（洋楽・邦楽）の順位付け。
 *
 * Release Master と同じファイルの「AOTY洋楽_決選投票」「AOTY邦楽_決選投票」タブが対象。
 * 6人がそれぞれ全作品に1位からの順位を付け、見出しがメンバー名の列（G〜L）に書く。
 * 評価点（M列）は6人の順位の合計で、少ないほど上位。洋楽は上位15枚、邦楽は上位9枚を最終に選ぶ。
 *
 * ここはシートの値の読み方と、書き込み内容の組み立てだけ（通信しない）。
 * 通信は lib/aoty-vote-store.ts。
 */

import { MEMBER_SHORT_NAMES } from "./members";
import { indexToColumnLetter } from "./sheet-headers";

export type AotyKind = "western" | "japanese";

/** タブはシートID（gid）で探す。タブ名を変えても動くように */
export const AOTY_TABS: Record<AotyKind, { sheetId: number; label: string; picks: number }> = {
  western: { sheetId: 277011444, label: "洋楽", picks: 15 },
  japanese: { sheetId: 734357346, label: "邦楽", picks: 9 },
};

export function isAotyKind(v: unknown): v is AotyKind {
  return v === "western" || v === "japanese";
}

export interface AotyAlbum {
  rowNum: number;
  uid: string;
  title: string;
  artist: string;
  date: string;
  coverUrl: string;
  spotifyUrl: string;
  /** メンバー名 → 順位（未記入・数値でなければ null） */
  ranks: Record<string, number | null>;
  /** メンバー名 → 短評（V〜AA列。「8.5 とてもよい」のような点数＋コメント） */
  comments: Record<string, string>;
}

export interface AotyTab {
  albums: AotyAlbum[];
  /** メンバー名 → 順位を書く列（0始まり） */
  rankCol: Record<string, number>;
  /** 評価点（合計）の列。見出しが無ければ null */
  totalCol: number | null;
}

export type SubmitState = "submitted" | "partial" | "none";

const COVER_RE = /^https:\/\/i\.scdn\.co\/image\//;

function cell(row: string[] | undefined, i: number | undefined): string {
  if (!row || i === undefined || i < 0) return "";
  return String(row[i] ?? "").trim();
}

/**
 * タブの値（1行目が見出し）を読む。
 * メンバー名の見出しは2回出てくる（G〜L＝順位、V〜AA＝短評）。最初を順位、2回目を短評とみなす。
 */
export function parseAotyTab(values: string[][]): AotyTab {
  const header = (values[0] ?? []).map((h) => String(h ?? "").trim());
  const indicesOf = (name: string) => header.flatMap((h, i) => (h === name ? [i] : []));
  const first = (name: string) => indicesOf(name)[0];

  const uidCol = first("UID");
  const titleCol = first("Title");
  const artistCol = first("Artist");
  const missing = [
    ...(uidCol === undefined ? ["UID"] : []),
    ...(titleCol === undefined ? ["Title"] : []),
    ...(artistCol === undefined ? ["Artist"] : []),
    ...MEMBER_SHORT_NAMES.filter((m) => indicesOf(m).length === 0),
  ];
  if (missing.length) throw new Error(`決選投票タブの見出しが見つかりません: ${missing.join(", ")}`);

  const rankCol: Record<string, number> = {};
  const commentCol: Record<string, number | undefined> = {};
  for (const m of MEMBER_SHORT_NAMES) {
    const idx = indicesOf(m);
    rankCol[m] = idx[0];
    commentCol[m] = idx[1];
  }
  const totalIdx = first("評価点");
  const dateCol = first("Date");
  const spotifyCol = first("Spotify");

  const albums: AotyAlbum[] = [];
  const seen = new Set<string>();
  values.slice(1).forEach((row, i) => {
    const uid = cell(row, uidCol);
    const title = cell(row, titleCol);
    if (!uid || !title) return;
    if (seen.has(uid)) throw new Error(`UIDが重複しています: ${uid}（${title}）`);
    seen.add(uid);
    const ranks: Record<string, number | null> = {};
    const comments: Record<string, string> = {};
    for (const m of MEMBER_SHORT_NAMES) {
      ranks[m] = parseRank(cell(row, rankCol[m]));
      comments[m] = cell(row, commentCol[m]);
    }
    albums.push({
      rowNum: i + 2,
      uid,
      title,
      artist: cell(row, artistCol),
      date: cell(row, dateCol),
      // ジャケットは見出しの無い列にある。列位置に頼らず、URLの形で探す
      coverUrl: (row ?? []).map((v) => String(v ?? "").trim()).find((v) => COVER_RE.test(v)) ?? "",
      spotifyUrl: cell(row, spotifyCol),
      ranks,
      comments,
    });
  });

  return { albums, rankCol, totalCol: totalIdx ?? null };
}

/** 順位のセル。1以上の整数だけを順位とみなす */
export function parseRank(raw: string): number | null {
  if (!/^\d+$/.test(raw.trim())) return null;
  const n = Number(raw);
  return n >= 1 ? n : null;
}

/** 短評の先頭の点数（「8.5 とてもよい」→ 8.5）。平均点の計算と同じ読み方 */
export function scoreOf(comment: string): number | null {
  const n = parseFloat(comment.trim());
  return Number.isFinite(n) ? n : null;
}

export function submitStateOf(tab: AotyTab, member: string): SubmitState {
  const filled = tab.albums.filter((a) => a.ranks[member] !== null).length;
  if (filled === 0) return "none";
  return filled === tab.albums.length ? "submitted" : "partial";
}

/**
 * 画面に最初に出す並び。
 * 記入済みの順位があればその順（順位の無い作品は後ろへ）。
 * 無ければ自分の点数が高い順（同点・点数なしはシートの並び）。
 */
export function initialOrder(tab: AotyTab, member: string): string[] {
  const indexed = tab.albums.map((a, i) => ({ a, i }));
  const hasRanks = tab.albums.some((a) => a.ranks[member] !== null);
  const key = (x: { a: AotyAlbum; i: number }): number[] => {
    if (hasRanks) {
      const r = x.a.ranks[member];
      return [r === null ? 1 : 0, r ?? 0, -(scoreOf(x.a.comments[member]) ?? -1), x.i];
    }
    return [-(scoreOf(x.a.comments[member]) ?? -1), x.i];
  };
  return indexed
    .sort((p, q) => {
      const kp = key(p), kq = key(q);
      for (let k = 0; k < kp.length; k++) if (kp[k] !== kq[k]) return kp[k] - kq[k];
      return 0;
    })
    .map((x) => x.a.uid);
}

/** 提出された並びが、今のタブの全作品をちょうど1回ずつ含むか */
export function validateOrder(tab: AotyTab, order: unknown): { ok: true; order: string[] } | { ok: false; error: string } {
  if (!Array.isArray(order) || !order.every((u) => typeof u === "string")) {
    return { ok: false, error: "順位の形式が正しくありません" };
  }
  const uids = new Set(tab.albums.map((a) => a.uid));
  const given = new Set(order);
  if (given.size !== order.length) return { ok: false, error: "同じ作品が2回入っています" };
  const sameSet = given.size === uids.size && [...given].every((u) => uids.has(u));
  if (!sameSet) {
    return { ok: false, error: "候補の作品がシートで変わりました。読み込み直してから並べ直してください" };
  }
  return { ok: true, order: order as string[] };
}

/** 評価点のセルの数式。6人の順位の合計（誰も記入していなければ空） */
export function totalFormula(tab: AotyTab, rowNum: number): string {
  const cols = MEMBER_SHORT_NAMES.map((m) => tab.rankCol[m]).sort((a, b) => a - b);
  const contiguous = cols.every((c, i) => i === 0 || c === cols[i - 1] + 1);
  const ref = contiguous
    ? `${indexToColumnLetter(cols[0])}${rowNum}:${indexToColumnLetter(cols[cols.length - 1])}${rowNum}`
    : cols.map((c) => `${indexToColumnLetter(c)}${rowNum}`).join(",");
  return `=IF(COUNT(${ref})=0,"",SUM(${ref}))`;
}

/**
 * 書き込む内容。自分の列に1〜Nの順位を、評価点の列に合計の数式を入れる。
 * 行はUIDで引き当て済み（tab.albums の rowNum）なので、並べ替えられていてもずれない。
 */
export function buildRankWrites(
  tab: AotyTab,
  member: string,
  order: string[],
  sheetTitle: string
): { range: string; values: (string | number)[][] }[] {
  const col = tab.rankCol[member];
  if (col === undefined) throw new Error(`${member} の列がありません`);
  const quoted = `'${sheetTitle.replace(/'/g, "''")}'`;
  const rowOf = new Map(tab.albums.map((a) => [a.uid, a.rowNum]));
  const writes: { range: string; values: (string | number)[][] }[] = [];
  order.forEach((uid, i) => {
    const rowNum = rowOf.get(uid);
    if (rowNum === undefined) throw new Error(`作品が見つかりません: ${uid}`);
    writes.push({ range: `${quoted}!${indexToColumnLetter(col)}${rowNum}`, values: [[i + 1]] });
    if (tab.totalCol !== null) {
      writes.push({ range: `${quoted}!${indexToColumnLetter(tab.totalCol)}${rowNum}`, values: [[totalFormula(tab, rowNum)]] });
    }
  });
  return writes;
}
