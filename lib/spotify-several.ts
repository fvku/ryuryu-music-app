/**
 * Spotify の「まとめて取得」（/v1/albums?ids= ・/v1/tracks?ids= ・/v1/artists?ids=）と、
 * それが使えなくなったときの1件ずつの取得（/v1/albums/{id} など）。
 *
 * Spotify は 2026-02 に新しいアプリからまとめて取得する機能を外した。既存のアプリ（このアプリ）は
 * 「延期」扱いで今も使えるが、期限は示されておらず、予告なく止まりうる（2026-12-11に確認）。
 * そのため、まとめて取得が 403/404/410 を返したら1件ずつの取得へ切り替え、しばらくはまとめての取得を試さない。
 *
 * 1件ずつの取得はリクエスト数が最大50倍になる。時間のかかる処理は deadline を渡して打ち切れるようにする。
 */

export type SeveralKind = "albums" | "tracks" | "artists";

/** まとめて取得できる上限（Spotify の仕様） */
export const SEVERAL_LIMIT: Record<SeveralKind, number> = { albums: 20, tracks: 50, artists: 50 };

/** まとめての取得が使えないと判断してから、もう一度試すまでの時間 */
const BULK_RECHECK_MS = 6 * 60 * 60 * 1000;

const bulkUnavailableSince = new Map<SeveralKind, number>();

type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

export interface SeveralOptions {
  token: string;
  market?: string;
  /** 429 の待ち直しなどを済ませた fetch。省略時は Retry-After に従って3回まで待ち直す */
  fetcher?: Fetcher;
  /** 1件ずつに切り替えたときのリクエスト間隔（ms） */
  singleDelayMs?: number;
  /** この時刻（Date.now() の値）を過ぎたら1件ずつの取得を打ち切る */
  deadline?: number;
}

export type SeveralResult<T> =
  | {
      ok: true;
      /** 渡した ids と同じ並び。見つからない・取れなかったものは null */
      items: (T | null)[];
      mode: "bulk" | "single";
      /** 1件ずつの取得で失敗した件数（見つからないものは数えない） */
      failed: number;
      /** deadline で打ち切ったか */
      truncated: boolean;
      /** 問い合わせを済ませた件数。打ち切ったときは ids.length より少ない */
      processed: number;
    }
  | { ok: false; status: number };

function sleep(ms: number) { return new Promise((r) => setTimeout(r, ms)); }

async function fetchWithRetry(url: string, init?: RequestInit, attempts = 3): Promise<Response> {
  let res = await fetch(url, init);
  for (let i = 0; i < attempts && res.status === 429; i++) {
    const header = Number(res.headers.get("retry-after"));
    const wait = Number.isFinite(header) && header > 0 ? header : 2 ** i;
    await sleep(Math.min(wait, 15) * 1000);
    res = await fetch(url, init);
  }
  return res;
}

/** まとめて取得の応答が「この機能が無くなった」ことを示すか */
export function isBulkGoneStatus(status: number): boolean {
  return status === 403 || status === 404 || status === 410;
}

/** 今まとめての取得を試すか（使えないと判断してから一定時間は試さない） */
export function isBulkAvailable(kind: SeveralKind, now = Date.now()): boolean {
  const since = bulkUnavailableSince.get(kind);
  if (since === undefined) return true;
  if (now - since >= BULK_RECHECK_MS) {
    bulkUnavailableSince.delete(kind);
    return true;
  }
  return false;
}

/** テスト用: 判断の記憶を消す */
export function resetBulkAvailability() {
  bulkUnavailableSince.clear();
}

/**
 * ids（最大 SEVERAL_LIMIT[kind] 件）の詳細を取る。
 *
 * まとめての取得が 403/404/410 以外で失敗したら { ok: false } を返す。
 * 400（形式の誤ったIDが混ざっている）を受けて分割し直すなど、扱いは呼び出し側に任せる。
 */
export async function fetchSeveral<T = Record<string, unknown>>(
  kind: SeveralKind,
  ids: string[],
  options: SeveralOptions,
): Promise<SeveralResult<T>> {
  if (ids.length === 0) return { ok: true, items: [], mode: "bulk", failed: 0, truncated: false, processed: 0 };
  if (ids.length > SEVERAL_LIMIT[kind]) {
    throw new Error(`${kind} は一度に${SEVERAL_LIMIT[kind]}件までです（${ids.length}件）`);
  }

  const fetcher = options.fetcher ?? fetchWithRetry;
  const init: RequestInit = { headers: { Authorization: `Bearer ${options.token}` }, cache: "no-store" };

  if (isBulkAvailable(kind)) {
    const params = new URLSearchParams({ ids: ids.join(",") });
    if (options.market) params.set("market", options.market);
    const res = await fetcher(`https://api.spotify.com/v1/${kind}?${params.toString().replace(/%2C/g, ",")}`, init);
    if (res.ok) {
      const data = await res.json();
      const list: (T | null)[] = Array.isArray(data?.[kind]) ? data[kind] : [];
      return { ok: true, items: ids.map((_, i) => list[i] ?? null), mode: "bulk", failed: 0, truncated: false, processed: ids.length };
    }
    if (!isBulkGoneStatus(res.status)) return { ok: false, status: res.status };
    bulkUnavailableSince.set(kind, Date.now());
    console.warn(`Spotify: /v1/${kind}?ids= が ${res.status} を返したため、1件ずつの取得に切り替えます`);
  }

  const delay = options.singleDelayMs ?? 100;
  const query = options.market ? `?market=${encodeURIComponent(options.market)}` : "";
  const items: (T | null)[] = [];
  let failed = 0;
  let processed = 0;
  let truncated = false;
  for (let i = 0; i < ids.length; i++) {
    if (options.deadline !== undefined && Date.now() >= options.deadline) {
      truncated = true;
      break;
    }
    const res = await fetcher(`https://api.spotify.com/v1/${kind}/${encodeURIComponent(ids[i])}${query}`, init);
    processed += 1;
    if (res.ok) {
      items.push((await res.json()) as T);
    } else {
      // 400・404 は「その作品が無い」。まとめて取得で null が返るのと同じ扱いにする
      if (res.status !== 400 && res.status !== 404) failed += 1;
      items.push(null);
    }
    if (delay > 0 && i + 1 < ids.length) await sleep(delay);
  }
  while (items.length < ids.length) items.push(null);

  return { ok: true, items, mode: "single", failed, truncated, processed };
}
