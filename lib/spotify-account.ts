import "server-only";

/**
 * 漂流音楽の Spotify アカウントとして API を呼ぶためのトークン。
 *
 * 2027-01-07 からの新しい規約では、プレイリストの曲一覧は「自分のプレイリスト」しか返らない。
 * Hyoryu's Saved Tracks の持ち主（漂流音楽のアカウント）として読むため、そのアカウントの
 * refresh_token を環境変数 `SPOTIFY_ACCOUNT_REFRESH_TOKEN` に置く。取り出し方は
 * `scripts/spotify-authorize-account.ts`。
 *
 * Development Mode では、このアカウントを開発者画面の User Management に登録しておく必要がある。
 * Premium が要るのはアプリの持ち主のアカウントだけで、このアカウントは無料のままでよい。
 */

export const ACCOUNT_REFRESH_TOKEN_ENV = "SPOTIFY_ACCOUNT_REFRESH_TOKEN";

interface CachedToken { accessToken: string; expiresAt: number }

let cache: CachedToken | null = null;
/** Spotify が refresh_token を差し替えて返したら、このプロセスの間はそちらを使う */
let rotatedRefreshToken: string | null = null;

export function hasAccountToken(): boolean {
  return !!process.env[ACCOUNT_REFRESH_TOKEN_ENV]?.trim();
}

export function clearAccountTokenCache() {
  cache = null;
}

/** テスト用 */
export function resetAccountTokenState() {
  cache = null;
  rotatedRefreshToken = null;
}

/** 漂流音楽アカウントのアクセストークン。環境変数が無ければ null */
export async function getAccountAccessToken(): Promise<string | null> {
  const refreshToken = rotatedRefreshToken ?? process.env[ACCOUNT_REFRESH_TOKEN_ENV]?.trim();
  if (!refreshToken) return null;
  if (cache && Date.now() < cache.expiresAt) return cache.accessToken;

  const clientId = process.env.SPOTIFY_CLIENT_ID;
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error("Spotify API credentials are not configured");

  const res = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: refreshToken }).toString(),
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    // 400 invalid_grant はトークンの失効（パスワード変更・アプリの連携解除など）。取り出し直しが要る
    throw new Error(`漂流音楽アカウントのトークンを更新できませんでした (${res.status})`);
  }
  const data = await res.json() as { access_token?: unknown; expires_in?: unknown; refresh_token?: unknown };
  if (typeof data.access_token !== "string" || typeof data.expires_in !== "number") {
    throw new Error("漂流音楽アカウントのトークン応答が不正です");
  }
  if (typeof data.refresh_token === "string" && data.refresh_token) rotatedRefreshToken = data.refresh_token;
  cache = { accessToken: data.access_token, expiresAt: Date.now() + (data.expires_in - 60) * 1000 };
  return cache.accessToken;
}
