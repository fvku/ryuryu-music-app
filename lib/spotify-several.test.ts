import { beforeEach, describe, expect, it } from "vitest";
import { fetchSeveral, isBulkAvailable, resetBulkAvailability } from "./spotify-several";

function json(status: number, body: unknown = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

/** 呼ばれたURLを記録する fetcher。handler でURLごとの応答を決める */
function recorder(handler: (url: string) => Response) {
  const calls: string[] = [];
  const fetcher = async (url: string) => {
    calls.push(url);
    return handler(url);
  };
  return { calls, fetcher };
}

describe("fetchSeveral", () => {
  beforeEach(() => resetBulkAvailability());

  it("まとめて取得が使えればそのまま返し、ids と同じ並びで欠けを null にする", async () => {
    const { calls, fetcher } = recorder(() => json(200, { albums: [{ id: "a" }, null] }));
    const result = await fetchSeveral("albums", ["a", "b"], { token: "t", market: "JP", fetcher });
    expect(result).toMatchObject({ ok: true, mode: "bulk", items: [{ id: "a" }, null], processed: 2 });
    expect(calls).toEqual(["https://api.spotify.com/v1/albums?ids=a,b&market=JP"]);
  });

  it("まとめて取得が 403 なら1件ずつに切り替え、以後はまとめて取得を試さない", async () => {
    const { calls, fetcher } = recorder((url) =>
      url.includes("?ids=") ? json(403, { error: { status: 403 } }) : json(200, { id: url.split("/").pop()!.split("?")[0] }),
    );
    const first = await fetchSeveral("tracks", ["x", "y"], { token: "t", market: "JP", fetcher, singleDelayMs: 0 });
    expect(first).toMatchObject({ ok: true, mode: "single", items: [{ id: "x" }, { id: "y" }], failed: 0 });
    expect(isBulkAvailable("tracks")).toBe(false);
    expect(isBulkAvailable("albums")).toBe(true);

    const second = await fetchSeveral("tracks", ["z"], { token: "t", fetcher, singleDelayMs: 0 });
    expect(second).toMatchObject({ ok: true, mode: "single", items: [{ id: "z" }] });
    expect(calls).toEqual([
      "https://api.spotify.com/v1/tracks?ids=x,y&market=JP",
      "https://api.spotify.com/v1/tracks/x?market=JP",
      "https://api.spotify.com/v1/tracks/y?market=JP",
      "https://api.spotify.com/v1/tracks/z",
    ]);
  });

  it("1件ずつの取得では 404 を「無い」、それ以外の失敗を failed として数える", async () => {
    const { fetcher } = recorder((url) => {
      if (url.includes("?ids=")) return json(404);
      if (url.endsWith("/missing")) return json(404);
      if (url.endsWith("/broken")) return json(500);
      return json(200, { id: "ok" });
    });
    const result = await fetchSeveral("artists", ["ok", "missing", "broken"], { token: "t", fetcher, singleDelayMs: 0 });
    expect(result).toMatchObject({ ok: true, mode: "single", items: [{ id: "ok" }, null, null], failed: 1 });
  });

  it("まとめて取得の 400 は切り替えの合図ではなく、そのまま失敗として返す", async () => {
    const { fetcher } = recorder(() => json(400));
    const result = await fetchSeveral("albums", ["bad id"], { token: "t", fetcher });
    expect(result).toEqual({ ok: false, status: 400 });
    expect(isBulkAvailable("albums")).toBe(true);
  });

  it("deadline を過ぎたら打ち切り、残りを null で埋めて processed で知らせる", async () => {
    const { calls, fetcher } = recorder((url) => (url.includes("?ids=") ? json(410) : json(200, { id: "1" })));
    const result = await fetchSeveral("tracks", ["1", "2", "3"], { token: "t", fetcher, deadline: Date.now() - 1 });
    expect(result).toMatchObject({ ok: true, mode: "single", truncated: true, processed: 0, items: [null, null, null] });
    expect(calls).toHaveLength(1);
  });

  it("上限を超える件数はエラーにする", async () => {
    const ids = Array.from({ length: 21 }, (_, i) => `a${i}`);
    await expect(fetchSeveral("albums", ids, { token: "t", fetcher: async () => json(200) })).rejects.toThrow("20件まで");
  });
});
