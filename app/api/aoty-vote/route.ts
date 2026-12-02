import { NextResponse } from "next/server";
import { guardMember } from "@/lib/member-auth";
import { getMemberShortName, MEMBER_SHORT_NAMES } from "@/lib/members";
import { logAdminAction } from "@/lib/admin-auth";
import { AOTY_TABS, initialOrder, isAotyKind, scoreOf, submitStateOf, validateOrder, type AotyKind, type AotyTab } from "@/lib/aoty-vote";
import { readAotyTab, writeAotyRanks } from "@/lib/aoty-vote-store";

const NO_STORE = { "Cache-Control": "private, no-store" };

/**
 * 画面に返す内容。他のメンバーの順位と短評は返さない（提出済みかどうかだけ）
 */
function viewOf(kind: AotyKind, tab: AotyTab, member: string) {
  const { label, picks } = AOTY_TABS[kind];
  return {
    kind,
    label,
    picks,
    member,
    albums: tab.albums.map((a) => ({
      uid: a.uid,
      title: a.title,
      artist: a.artist,
      date: a.date,
      coverUrl: a.coverUrl,
      spotifyUrl: a.spotifyUrl,
      myComment: a.comments[member] ?? "",
      myScore: scoreOf(a.comments[member] ?? ""),
    })),
    ...initialOrder(tab, member),
    myState: submitStateOf(tab, member),
    members: MEMBER_SHORT_NAMES.map((name) => ({ name, state: submitStateOf(tab, name) })),
  };
}

function memberOf(email: string): string | null {
  return getMemberShortName(email);
}

export async function GET(req: Request) {
  const gate = await guardMember(req);
  if (!gate.ok) return gate.response;
  const member = memberOf(gate.email);
  if (!member) return NextResponse.json({ error: "メンバーの列が見つかりません" }, { status: 403, headers: NO_STORE });

  const kind = new URL(req.url).searchParams.get("kind");
  if (!isAotyKind(kind)) return NextResponse.json({ error: "kind は western か japanese" }, { status: 400, headers: NO_STORE });

  try {
    const { tab } = await readAotyTab(kind);
    return NextResponse.json(viewOf(kind, tab, member), { headers: NO_STORE });
  } catch (e) {
    console.error("aoty-vote GET failed:", e);
    return NextResponse.json({ error: e instanceof Error ? e.message : "読み込みに失敗しました" }, { status: 500, headers: NO_STORE });
  }
}

export async function POST(req: Request) {
  const gate = await guardMember(req);
  if (!gate.ok) return gate.response;
  const member = memberOf(gate.email);
  if (!member) return NextResponse.json({ error: "メンバーの列が見つかりません" }, { status: 403, headers: NO_STORE });

  const body = (await req.json().catch(() => null)) as { kind?: unknown; order?: unknown; declined?: unknown } | null;
  const kind = body?.kind;
  if (!isAotyKind(kind)) return NextResponse.json({ error: "kind は western か japanese" }, { status: 400, headers: NO_STORE });

  try {
    // 書く直前に読み直し、行をUIDで引き当てる（シートで並べ替えられていてもずれない）
    const { title, tab } = await readAotyTab(kind, true);
    const checked = validateOrder(tab, body?.order, body?.declined ?? []);
    if (!checked.ok) return NextResponse.json({ error: checked.error }, { status: 409, headers: NO_STORE });

    await writeAotyRanks(title, tab, member, checked.order, checked.declined);
    await logAdminAction(gate.email, "aoty-vote", "ok", { kind, ranked: checked.order.length, declined: checked.declined.length });

    const { tab: after } = await readAotyTab(kind);
    return NextResponse.json(viewOf(kind, after, member), { headers: NO_STORE });
  } catch (e) {
    console.error("aoty-vote POST failed:", e);
    await logAdminAction(gate.email, "aoty-vote", "failed", { kind, error: e instanceof Error ? e.message : String(e) });
    return NextResponse.json({ error: e instanceof Error ? e.message : "保存に失敗しました" }, { status: 500, headers: NO_STORE });
  }
}
