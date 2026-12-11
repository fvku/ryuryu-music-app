import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/spotify", () => ({ getAccessToken: async () => "app-token", clearTokenCache: () => {} }));

import { fetchSavedTracks } from "../saved-tracks-source";
import { resetAccountTokenState } from "@/lib/spotify-account";

const song = (id: string) => ({ id, name: `Song ${id}`, type: "track", artists: [{ name: "A" }], album: { images: [{ url: "big" }, { url: "small" }] } });
const json = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

let calls: { url: string; auth: string }[] = [];

function stubFetch(handler: (url: string, auth: string) => Response) {
  calls = [];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const auth = String((init?.headers as Record<string, string> | undefined)?.Authorization ?? "");
    calls.push({ url, auth });
    if (url.startsWith("https://accounts.spotify.com/api/token")) {
      return json(200, { access_token: "account-token", expires_in: 3600 });
    }
    return handler(url, auth);
  });
}

describe("fetchSavedTracks", () => {
  beforeEach(() => {
    resetAccountTokenState();
    vi.stubEnv("SPOTIFY_CLIENT_ID", "id");
    vi.stubEnv("SPOTIFY_CLIENT_SECRET", "secret");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("トークンが無ければ今まで通りアプリとして /tracks を読む", async () => {
    vi.stubEnv("SPOTIFY_ACCOUNT_REFRESH_TOKEN", "");
    stubFetch(() => json(200, { total: 1, items: [{ added_at: "2026-12-07T00:00:00Z", track: song("1") }] }));
    const tracks = await fetchSavedTracks();
    expect(tracks.map((t) => t.id)).toEqual(["1"]);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toContain("/playlists/6stewW41e2gvYLcg5sRYSK/tracks?");
    expect(calls[0].auth).toBe("Bearer app-token");
  });

  it("トークンがあれば持ち主として /items を読み、改名後の item を受け取る", async () => {
    vi.stubEnv("SPOTIFY_ACCOUNT_REFRESH_TOKEN", "refresh");
    stubFetch((url) => url.includes("/items?")
      ? json(200, { total: 2, items: [{ added_at: "2026-12-07T00:00:00Z", item: song("1") }, { added_at: "2026-12-07T00:00:00Z", item: song("2") }] })
      : json(500));
    const tracks = await fetchSavedTracks();
    expect(tracks.map((t) => t.id)).toEqual(["1", "2"]);
    const api = calls.filter((c) => c.url.startsWith("https://api.spotify.com"));
    expect(api).toHaveLength(1);
    expect(api[0].auth).toBe("Bearer account-token");
    expect(api[0].url).not.toContain("fields=");
  });

  it("/items が無ければ /tracks、持ち主として読めなければアプリとして読む", async () => {
    vi.stubEnv("SPOTIFY_ACCOUNT_REFRESH_TOKEN", "refresh");
    stubFetch((url, auth) => {
      if (url.includes("/items?")) return json(404);
      if (auth === "Bearer account-token") return json(403);
      return json(200, { total: 1, items: [{ added_at: "2026-12-07T00:00:00Z", track: song("9") }] });
    });
    const tracks = await fetchSavedTracks();
    expect(tracks.map((t) => t.id)).toEqual(["9"]);
    expect(calls.filter((c) => c.url.startsWith("https://api.spotify.com")).map((c) => c.auth)).toEqual([
      "Bearer account-token", "Bearer account-token", "Bearer app-token",
    ]);
  });

  it("曲の入っていない応答（他人のプレイリスト扱い）なら次の方法を試す", async () => {
    vi.stubEnv("SPOTIFY_ACCOUNT_REFRESH_TOKEN", "refresh");
    stubFetch((url, auth) => {
      if (url.includes("/items?")) return json(200, { total: 0, items: [] });
      if (auth === "Bearer account-token") return json(403);
      return json(200, { total: 1, items: [{ added_at: "2026-12-07T00:00:00Z", track: song("3") }] });
    });
    expect((await fetchSavedTracks()).map((t) => t.id)).toEqual(["3"]);
  });

  it("トークンの更新に失敗してもアプリとしての読み取りへ進む", async () => {
    vi.stubEnv("SPOTIFY_ACCOUNT_REFRESH_TOKEN", "revoked");
    calls = [];
    vi.stubGlobal("fetch", async (url: string) => {
      calls.push({ url, auth: "" });
      if (url.startsWith("https://accounts.spotify.com")) return json(400, { error: "invalid_grant" });
      return json(200, { total: 1, items: [{ added_at: "2026-12-07T00:00:00Z", track: song("5") }] });
    });
    expect((await fetchSavedTracks()).map((t) => t.id)).toEqual(["5"]);
  });

  it("どの方法でも読めなければ SPOTIFY_UNAVAILABLE", async () => {
    vi.stubEnv("SPOTIFY_ACCOUNT_REFRESH_TOKEN", "refresh");
    stubFetch(() => json(404));
    await expect(fetchSavedTracks()).rejects.toMatchObject({ code: "SPOTIFY_UNAVAILABLE" });
  });

  it("2ページ目で落ちたら半端な一覧を返さない", async () => {
    vi.stubEnv("SPOTIFY_ACCOUNT_REFRESH_TOKEN", "");
    stubFetch((url) => url.includes("offset=0")
      ? json(200, { total: 150, items: Array.from({ length: 100 }, (_, i) => ({ added_at: "2026-12-07T00:00:00Z", track: song(String(i)) })) })
      : json(500));
    await expect(fetchSavedTracks()).rejects.toMatchObject({ code: "SPOTIFY_UNAVAILABLE" });
  });
});
