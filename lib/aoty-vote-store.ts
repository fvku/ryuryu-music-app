import "server-only";
import { google } from "googleapis";
import { getGoogleAuth } from "./google-auth";
import { AOTY_TABS, buildRankWrites, parseAotyTab, type AotyKind, type AotyTab } from "./aoty-vote";

/** 決選投票タブの読み書き。タブは Release Master と同じファイルにある */

function spreadsheetId(): string {
  const id = process.env.RELEASE_MASTER_SPREADSHEET_ID;
  if (!id) throw new Error("RELEASE_MASTER_SPREADSHEET_ID is not set");
  return id;
}

async function sheetTitleOf(kind: AotyKind, write: boolean): Promise<string> {
  const sheets = google.sheets({ version: "v4", auth: getGoogleAuth(write) });
  const res = await sheets.spreadsheets.get({
    spreadsheetId: spreadsheetId(),
    fields: "sheets.properties(sheetId,title)",
  });
  const { sheetId, label } = AOTY_TABS[kind];
  const title = res.data.sheets?.find((s) => s.properties?.sheetId === sheetId)?.properties?.title;
  if (!title) throw new Error(`AOTY${label}の決選投票タブが見つかりません（gid=${sheetId}）`);
  return title;
}

export async function readAotyTab(kind: AotyKind, write = false): Promise<{ title: string; tab: AotyTab }> {
  const title = await sheetTitleOf(kind, write);
  const sheets = google.sheets({ version: "v4", auth: getGoogleAuth(write) });
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: spreadsheetId(),
    range: `'${title.replace(/'/g, "''")}'`,
  });
  return { title, tab: parseAotyTab((res.data.values ?? []) as string[][]) };
}

/** 自分の列に順位（と辞退）を書く。書く直前に読み直したタブを渡すこと（行をUIDで引き当てるため） */
export async function writeAotyRanks(
  title: string,
  tab: AotyTab,
  member: string,
  order: string[],
  declined: string[]
): Promise<void> {
  const sheets = google.sheets({ version: "v4", auth: getGoogleAuth(true) });
  await sheets.spreadsheets.values.batchUpdate({
    spreadsheetId: spreadsheetId(),
    requestBody: { valueInputOption: "USER_ENTERED", data: buildRankWrites(tab, member, order, declined, title) },
  });
}
