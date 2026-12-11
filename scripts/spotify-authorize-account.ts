/**
 * 漂流音楽の Spotify アカウントの refresh_token を取り出す（一度だけ実行する）。
 *
 * 事前に Spotify の開発者画面（このアプリ）で:
 *   1. User Management に漂流音楽アカウント（の Spotify 登録メール）を追加する
 *   2. Redirect URIs に http://127.0.0.1:8888/callback を追加する
 *
 * 実行:
 *   npx tsx scripts/spotify-authorize-account.ts
 *   npx tsx scripts/spotify-authorize-account.ts --out=.spotify-account-token   # 画面に出さずファイルへ書く
 * 表示されたURLをブラウザで開き、漂流音楽のアカウントでログインして許可する。
 * 出てきた refresh_token を Vercel の環境変数 SPOTIFY_ACCOUNT_REFRESH_TOKEN（Production）に入れて再デプロイする。
 * 最後に、そのトークンで Saved Tracks が読めるかを試して結果を表示する。
 */
import { config } from "dotenv";
import fs from "fs";
import http from "http";
import path from "path";
import { randomBytes } from "crypto";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
config({ path: path.resolve(__dirname, "../.env.local") });

const OUT_FILE = process.argv.find((a) => a.startsWith("--out="))?.slice("--out=".length);

const PORT = 8888;
const REDIRECT_URI = `http://127.0.0.1:${PORT}/callback`;
const SCOPES = "playlist-read-private playlist-read-collaborative";
const PLAYLIST_ID = "6stewW41e2gvYLcg5sRYSK";

const clientId = process.env.SPOTIFY_CLIENT_ID;
const clientSecret = process.env.SPOTIFY_CLIENT_SECRET;
if (!clientId || !clientSecret) {
  console.error(".env.local に SPOTIFY_CLIENT_ID と SPOTIFY_CLIENT_SECRET が必要です");
  process.exit(1);
}

const state = randomBytes(24).toString("base64url");
const authorizeUrl = new URL("https://accounts.spotify.com/authorize");
authorizeUrl.searchParams.set("client_id", clientId);
authorizeUrl.searchParams.set("response_type", "code");
authorizeUrl.searchParams.set("redirect_uri", REDIRECT_URI);
authorizeUrl.searchParams.set("scope", SCOPES);
authorizeUrl.searchParams.set("state", state);
// 別のアカウントでログイン中でも、アカウントを選び直せるようにする
authorizeUrl.searchParams.set("show_dialog", "true");

async function exchange(code: string) {
  const res = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: REDIRECT_URI }).toString(),
  });
  if (!res.ok) throw new Error(`トークンの交換に失敗しました (${res.status}): ${await res.text()}`);
  return res.json() as Promise<{ access_token: string; refresh_token?: string }>;
}

async function check(accessToken: string) {
  const headers = { Authorization: `Bearer ${accessToken}` };
  const me = await fetch("https://api.spotify.com/v1/me", { headers });
  if (me.ok) {
    const body = await me.json() as { display_name?: string; id?: string };
    console.log(`ログインしたアカウント: ${body.display_name ?? "?"} (${body.id ?? "?"})`);
  } else {
    console.log(`アカウント情報を読めませんでした (${me.status})。User Management への登録を確認してください`);
  }
  for (const endpoint of ["items", "tracks"]) {
    const res = await fetch(`https://api.spotify.com/v1/playlists/${PLAYLIST_ID}/${endpoint}?limit=5`, { headers });
    if (!res.ok) {
      console.log(`  /${endpoint}: 読めませんでした (${res.status})`);
      continue;
    }
    const body = await res.json() as { total?: number; items?: { item?: { name?: string }; track?: { name?: string } }[] };
    const names = (body.items ?? []).map((i) => (i.item ?? i.track)?.name).filter(Boolean);
    console.log(`  /${endpoint}: 全${body.total ?? "?"}曲（先頭: ${names.join(" / ") || "曲が返りませんでした"}）`);
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", REDIRECT_URI);
  if (url.pathname !== "/callback") {
    res.writeHead(404).end();
    return;
  }
  const done = (message: string) => {
    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" }).end(message);
    server.close();
  };
  if (url.searchParams.get("state") !== state) return done("state が一致しません。もう一度やり直してください。");
  const code = url.searchParams.get("code");
  if (!code) return done(`許可されませんでした (${url.searchParams.get("error") ?? "unknown"})`);

  try {
    const token = await exchange(code);
    done("完了しました。ターミナルに戻ってください。");
    if (!token.refresh_token) throw new Error("refresh_token が返りませんでした");
    console.log("\nSaved Tracks の読み取りを試します...");
    await check(token.access_token);
    if (OUT_FILE) {
      fs.writeFileSync(OUT_FILE, token.refresh_token, { mode: 0o600 });
      console.log(`\nrefresh_token を ${path.resolve(OUT_FILE)} に書きました（画面には出していません）。`);
      console.log("中身を Vercel の環境変数 SPOTIFY_ACCOUNT_REFRESH_TOKEN（Production）に入れて再デプロイし、ファイルは消してください。");
      return;
    }
    console.log("\n次の値を Vercel の環境変数 SPOTIFY_ACCOUNT_REFRESH_TOKEN（Production）に入れて再デプロイしてください。");
    console.log("この値はパスワードと同じ扱いです。チャットやシートに貼らないでください。\n");
    console.log(token.refresh_token);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log("次のURLをブラウザで開き、漂流音楽のアカウントでログインしてください:\n");
  console.log(authorizeUrl.toString());
  console.log(`\n（${REDIRECT_URI} で待っています）`);
});
