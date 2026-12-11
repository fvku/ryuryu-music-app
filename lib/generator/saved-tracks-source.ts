import "server-only";
import { clearTokenCache, getAccessToken } from "@/lib/spotify";
import { clearAccountTokenCache, getAccountAccessToken } from "@/lib/spotify-account";
import { GeneratorError } from "./errors";
import { parsePlaylistItems, SAVED_TRACKS_PLAYLIST_ID, type SavedTrack } from "./saved-tracks";

const PAGE_SIZE = 100;
/** 際限なくページを送らないための歯止め */
const MAX_TRACKS = 2000;
const TRACKS_FIELDS = "total,items(added_at,track(id,name,type,is_local,artists(name),album(images)))";

function unavailable(): never {
  throw new GeneratorError("SPOTIFY_UNAVAILABLE", 502, "Spotifyからプレイリストを読み込めませんでした。少し待ってもう一度お試しください。");
}

/**
 * 曲一覧の読み方。上から順に試し、1ページ目が読めた方法で最後まで読む。
 *
 * 2027-01-07 からの新しい規約では `/tracks` が無くなり、`/items` は自分のプレイリストしか曲を返さない。
 * そのため持ち主（漂流音楽のアカウント）として `/items` を読むのを第一にする。
 * `/items` では曲が `track` から `item` へ改名されるため、`fields` で絞らずに受け取る
 * （古い名前で絞ると空になる）。トークンが未設定なら、今まで通りアプリとしての読み取りだけを行う。
 */
interface Route {
  name: string;
  getToken: () => Promise<string | null>;
  clearToken: () => void;
  url: (offset: number) => string;
}

const ROUTES: Route[] = [
  {
    name: "account-items",
    getToken: getAccountAccessToken,
    clearToken: clearAccountTokenCache,
    url: (offset) => `https://api.spotify.com/v1/playlists/${SAVED_TRACKS_PLAYLIST_ID}/items?limit=${PAGE_SIZE}&offset=${offset}`,
  },
  {
    name: "account-tracks",
    getToken: getAccountAccessToken,
    clearToken: clearAccountTokenCache,
    url: (offset) => `https://api.spotify.com/v1/playlists/${SAVED_TRACKS_PLAYLIST_ID}/tracks`
      + `?limit=${PAGE_SIZE}&offset=${offset}&fields=${encodeURIComponent(TRACKS_FIELDS)}`,
  },
  {
    name: "app-tracks",
    getToken: getAccessToken,
    clearToken: clearTokenCache,
    url: (offset) => `https://api.spotify.com/v1/playlists/${SAVED_TRACKS_PLAYLIST_ID}/tracks`
      + `?limit=${PAGE_SIZE}&offset=${offset}&fields=${encodeURIComponent(TRACKS_FIELDS)}`,
  },
];

type Page = { ok: true; total: number; items: unknown[] } | { ok: false; status: number };

async function fetchPage(route: Route, token: string, offset: number, retryToken = true): Promise<Page> {
  const response = await fetch(route.url(offset), { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
  if (response.status === 401 && retryToken) {
    route.clearToken();
    const fresh = await route.getToken();
    if (!fresh) return { ok: false, status: 401 };
    return fetchPage(route, fresh, offset, false);
  }
  if (!response.ok) return { ok: false, status: response.status };
  const body = await response.json() as { total?: number; items?: unknown[] };
  return { ok: true, total: body.total ?? 0, items: body.items ?? [] };
}

/** null は「この方法では読めない」（次の方法を試す） */
async function readAll(route: Route): Promise<unknown[] | null> {
  let token: string | null;
  try {
    token = await route.getToken();
  } catch (error) {
    console.warn(`Saved Tracks: ${route.name} のトークンを取得できませんでした`, error);
    return null;
  }
  if (!token) return null;

  const items: unknown[] = [];
  for (let offset = 0; offset < MAX_TRACKS; offset += PAGE_SIZE) {
    const page = await fetchPage(route, token, offset);
    if (!page.ok) {
      // 1ページ目で読めなければ別の方法へ。途中で落ちたら半端な一覧は出さない
      if (offset === 0) {
        console.warn(`Saved Tracks: ${route.name} は ${page.status} を返しました`);
        return null;
      }
      unavailable();
    }
    items.push(...page.items);
    if (page.items.length < PAGE_SIZE || items.length >= page.total) break;
  }
  return items;
}

/** プレイリストの全曲を、プレイリストの並びのまま返す。 */
export async function fetchSavedTracks(): Promise<SavedTrack[]> {
  // 読めても0曲なら次の方法も試す（他人のプレイリスト扱いになると、曲を除いた情報だけが返る）
  let empty: SavedTrack[] | null = null;
  try {
    for (const route of ROUTES) {
      const items = await readAll(route);
      if (!items) continue;
      const tracks = parsePlaylistItems(items);
      if (tracks.length > 0) return tracks;
      empty = tracks;
    }
  } catch (error) {
    if (error instanceof GeneratorError) throw error;
  }
  if (empty) return empty;
  unavailable();
}
