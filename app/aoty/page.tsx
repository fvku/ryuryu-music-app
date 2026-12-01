"use client";

/**
 * AOTY 決選投票。6人それぞれが、候補の全作品に1位から順位を付けて提出する。
 * 提出した順位はシートの決選投票タブの自分の列（G〜L）に入り、評価点（M列）は6人の合計になる。
 * 合計が少ない上位（洋楽15枚・邦楽9枚）が最終に選ばれる。
 * ほかの人の順位は見せない（提出したかどうかだけ）。
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { clearDraft, loadDraft, saveDraft } from "@/lib/drafts";
import { errorMessageOf, fetchJsonOrThrow } from "@/lib/fetch-json";
import { useUnsavedGuard } from "@/hooks/useUnsavedGuard";
import { RankList, type RankAlbum } from "./RankList";

type Kind = "western" | "japanese";
type SubmitState = "submitted" | "partial" | "none";

interface View {
  kind: Kind;
  label: string;
  picks: number;
  member: string;
  albums: RankAlbum[];
  order: string[];
  myState: SubmitState;
  members: { name: string; state: SubmitState }[];
}

const KINDS: { kind: Kind; label: string }[] = [
  { kind: "western", label: "洋楽" },
  { kind: "japanese", label: "邦楽" },
];

const OK = "#4ade80";
const WARN = "#fbbf24";
const DANGER = "#f87171";

function draftKeyOf(kind: Kind, member: string) {
  return `ryuryu_draft:aoty:${kind}:${member.toLowerCase()}`;
}

function sameOrder(a: string[], b: string[]) {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

function isPermutationOf(candidate: unknown, uids: string[]): candidate is string[] {
  if (!Array.isArray(candidate) || candidate.length !== uids.length) return false;
  const set = new Set(uids);
  return new Set(candidate).size === candidate.length && candidate.every((u) => typeof u === "string" && set.has(u));
}

function kindFromUrl(): Kind {
  if (typeof window === "undefined") return "western";
  return new URLSearchParams(window.location.search).get("kind") === "japanese" ? "japanese" : "western";
}

export default function AotyVotePage() {
  // URLの ?kind= を読むまでは何も取りに行かない（洋楽を取ってから邦楽へ切り替わる二度読みを避ける）
  const [kind, setKind] = useState<Kind | null>(null);
  const [view, setView] = useState<View | null>(null);
  const [order, setOrder] = useState<string[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [restored, setRestored] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  useEffect(() => {
    // URLはクライアントでしか読めないので、表示後に1回だけ反映する
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setKind(kindFromUrl());
  }, []);

  // 洋楽⇄邦楽をすばやく切り替えたとき、古い応答で上書きしない
  const requestRef = useRef(0);

  const load = useCallback(async (k: Kind) => {
    const request = ++requestRef.current;
    setView(null);
    setLoadError(null);
    setRestored(false);
    setMessage(null);
    try {
      const v = await fetchJsonOrThrow<View>(`/api/aoty-vote?kind=${k}`, { cache: "no-store" });
      if (request !== requestRef.current) return;
      const draft = loadDraft<string[]>(draftKeyOf(k, v.member));
      const uids = v.albums.map((a) => a.uid);
      if (draft && isPermutationOf(draft.value, uids) && !sameOrder(draft.value, v.order)) {
        setOrder(draft.value);
        setRestored(true);
      } else {
        if (draft) clearDraft(draftKeyOf(k, v.member));
        setOrder(v.order);
      }
      setView(v);
    } catch (e) {
      if (request === requestRef.current) setLoadError(errorMessageOf(e));
    }
  }, []);

  useEffect(() => {
    // 洋楽⇄邦楽を切り替えたら取り直す（load は先頭で読み込み中の表示に戻す）
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (kind) void load(kind);
  }, [kind, load]);

  const dirty = !!view && !sameOrder(order, view.order);

  // 並べ替えの途中は端末に退避する（タブの切り替え・再読み込みで消えないように）
  useEffect(() => {
    if (!view) return;
    const key = draftKeyOf(view.kind, view.member);
    if (dirty) saveDraft(key, order);
    else clearDraft(key);
  }, [order, dirty, view]);

  useUnsavedGuard(dirty, () => {});

  const switchKind = (k: Kind) => {
    if (k === kind) return;
    setKind(k);
    window.history.replaceState(null, "", k === "western" ? "/aoty" : `/aoty?kind=${k}`);
  };

  const albumsByUid = useMemo(() => new Map((view?.albums ?? []).map((a) => [a.uid, a])), [view]);
  const ordered = useMemo(() => order.map((u) => albumsByUid.get(u)).filter((a): a is RankAlbum => !!a), [order, albumsByUid]);

  const submit = async () => {
    if (!view) return;
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch("/api/aoty-vote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: view.kind, order }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error ?? `保存に失敗しました（${res.status}）`);
      const next = data as View;
      clearDraft(draftKeyOf(view.kind, view.member));
      setView(next);
      setOrder(next.order);
      setRestored(false);
      setMessage({ tone: "ok", text: `提出しました。シートの ${next.member} 列に順位を書き込みました。` });
    } catch (e) {
      setMessage({ tone: "error", text: e instanceof Error ? e.message : String(e) });
    } finally {
      setSaving(false);
    }
  };

  const discardDraft = () => {
    if (!view) return;
    setOrder(view.order);
    setRestored(false);
  };

  const submittedCount = view?.members.filter((m) => m.state === "submitted").length ?? 0;

  return (
    <div className="max-w-2xl mx-auto pb-4">
      <div className="flex items-center gap-2">
        <Link href="/mypage" className="-ml-1 px-1 text-sm" style={{ color: "var(--text-secondary)" }} aria-label="マイページへ戻る">‹</Link>
        <h1 className="text-lg font-bold" style={{ color: "var(--text-primary)" }}>AOTY 決選投票</h1>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-1 rounded-xl p-1" style={{ backgroundColor: "var(--bg-card)" }} role="tablist">
        {KINDS.map((k) => (
          <button
            key={k.kind}
            role="tab"
            aria-selected={kind === k.kind}
            onClick={() => switchKind(k.kind)}
            className="rounded-lg py-2 text-sm font-semibold transition-colors"
            style={{
              backgroundColor: kind === k.kind ? "var(--accent)" : "transparent",
              color: kind === k.kind ? "#fff" : "var(--text-secondary)",
            }}
          >
            {k.label}
          </button>
        ))}
      </div>

      {loadError && (
        <div className="mt-6 rounded-xl border p-4 text-sm" style={{ borderColor: DANGER, color: DANGER }}>
          <p>{loadError}</p>
          <button className="mt-2 underline" onClick={() => kind && void load(kind)}>もう一度読み込む</button>
        </div>
      )}

      {!view && !loadError && (
        <p className="mt-8 text-center text-sm" style={{ color: "var(--text-secondary)" }}>読み込み中…</p>
      )}

      {view && (
        <>
          <details className="mt-3 text-xs" style={{ color: "var(--text-secondary)" }}>
            <summary className="cursor-pointer select-none list-none [&::-webkit-details-marker]:hidden">
              全{view.albums.length}作に順位 → 6人の合計が少ない上位{view.picks}枚が最終
              <span className="ml-1 underline decoration-dotted underline-offset-2">くわしく</span>
            </summary>
            <p className="mt-2 leading-relaxed">
              右端の三本線をドラッグするか、左の数字を押して行き先の順位を選びます。
              上位{view.picks}位までは数字が紫になります。最初は自分の点数が高い順です。
              ほかの人の順位は見えません。提出は何度でもやり直せます。
            </p>
          </details>

          <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]" style={{ color: "var(--text-secondary)" }}>
            <span>提出 {submittedCount}/{view.members.length}</span>
            {view.members.map((m) => (
              <span
                key={m.name}
                style={{
                  color: m.state === "submitted" ? OK : m.state === "partial" ? WARN : "rgba(156,163,175,0.6)",
                  fontWeight: m.name === view.member ? 700 : 400,
                }}
              >
                {m.state === "submitted" ? "✓" : m.state === "partial" ? "…" : "・"}{m.name}
              </span>
            ))}
          </p>

          {restored && (
            <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border px-3 py-2 text-xs" style={{ borderColor: WARN, color: WARN }}>
              <span>前回の並べ替えの途中（未提出）を戻しました。</span>
              <button className="shrink-0 underline" onClick={discardDraft}>捨てる</button>
            </div>
          )}

          <RankList albums={ordered} picks={view.picks} onChange={(uids) => { setOrder(uids); setMessage(null); }} />

          <div
            className="sticky mt-4 rounded-xl border p-3 flex items-center gap-3"
            style={{
              bottom: "calc(12px + env(safe-area-inset-bottom))",
              backgroundColor: "rgba(26,26,36,0.97)",
              borderColor: "var(--border-subtle)",
              backdropFilter: "blur(8px)",
            }}
          >
            <p className="min-w-0 flex-1 text-xs" style={{ color: message?.tone === "error" ? DANGER : message ? OK : "var(--text-secondary)" }}>
              {message?.text ??
                (dirty
                  ? "並べ替えはまだ提出していません"
                  : view.myState === "submitted"
                    ? "提出済みです。並べ替えて出し直せます"
                    : view.myState === "partial"
                      ? "順位の無い作品があります。並びを確かめて提出してください"
                      : "まだ提出していません")}
            </p>
            <button
              onClick={() => void submit()}
              disabled={saving || (!dirty && view.myState === "submitted")}
              className="shrink-0 rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-40"
              style={{ backgroundColor: "var(--accent)", color: "#fff" }}
            >
              {saving ? "提出中…" : view.myState === "submitted" ? "出し直す" : "この順位で提出"}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
