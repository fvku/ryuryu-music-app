"use client";

/**
 * ドラッグで並べ替える順位リスト。ライブラリは使わず Pointer Events で動かす（マウス・タッチ共通）。
 * - 右端のつまみ（三本線）だけがドラッグの起点。カードのほかの場所はふつうにスクロールできる
 * - 画面の上下端に近づくと自動でスクロールする
 * - 左の順位はセレクトで、選んだ順位へ直接動かせる（遠くへ動かすとき・ドラッグが苦手なとき用）
 * - セレクトの最後の「辞退」を選ぶと、順位を付けない作品として一番下の「辞退」の欄へ移る。
 *   辞退の欄のセレクトで順位を選ぶと、その順位へ戻る
 */

import { useCallback, useEffect, useRef, useState } from "react";

export interface RankAlbum {
  uid: string;
  title: string;
  artist: string;
  date: string;
  coverUrl: string;
  spotifyUrl: string;
  myComment: string;
  myScore: number | null;
}

const GAP = 8;
const EDGE = 90;

interface DragState {
  from: number;
  pointerId: number;
  startDocY: number;
  lastClientY: number;
  /** 各カードの中心（ページ全体の座標） */
  mids: number[];
  /** 1枚分の移動量（高さ＋間隔） */
  step: number;
}

export function move<T>(list: T[], from: number, to: number): T[] {
  const next = list.slice();
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

const DECLINE_VALUE = "decline";

export function RankList({
  albums,
  declinedAlbums,
  picks,
  onChange,
}: {
  albums: RankAlbum[];
  declinedAlbums: RankAlbum[];
  picks: number;
  onChange: (order: string[], declined: string[]) => void;
}) {
  const listRef = useRef<HTMLOListElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const rafRef = useRef<number | null>(null);
  const [drag, setDrag] = useState<{ from: number; to: number; dy: number; step: number } | null>(null);

  const uids = albums.map((a) => a.uid);
  const declinedUids = declinedAlbums.map((a) => a.uid);

  const decline = (uid: string) => onChange(uids.filter((u) => u !== uid), [...declinedUids, uid]);
  const restore = (uid: string, rank: number) => {
    const next = uids.slice();
    next.splice(rank - 1, 0, uid);
    onChange(next, declinedUids.filter((u) => u !== uid));
  };

  const update = useCallback(() => {
    const d = dragRef.current;
    if (!d) return;
    const docY = d.lastClientY + window.scrollY;
    const to = d.mids.filter((m, i) => i !== d.from && m < docY).length;
    setDrag({ from: d.from, to, dy: docY - d.startDocY, step: d.step });
  }, []);

  const stopLoop = () => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
  };

  // 端に近いあいだ自動でスクロールする
  const startLoop = () => {
    const tick = () => {
      const d = dragRef.current;
      if (!d) return;
      const y = d.lastClientY;
      const h = window.innerHeight;
      let speed = 0;
      if (y < EDGE) speed = -Math.ceil((EDGE - y) / 6);
      else if (y > h - EDGE - 80) speed = Math.ceil((y - (h - EDGE - 80)) / 6);
      if (speed) {
        window.scrollBy(0, speed);
        update();
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    stopLoop();
    rafRef.current = requestAnimationFrame(tick);
  };

  useEffect(() => stopLoop, []);

  const onPointerDown = (e: React.PointerEvent<HTMLElement>, index: number) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const items = Array.from(listRef.current?.children ?? []) as HTMLElement[];
    if (!items[index]) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const rects = items.map((el) => el.getBoundingClientRect());
    dragRef.current = {
      from: index,
      pointerId: e.pointerId,
      startDocY: e.clientY + window.scrollY,
      lastClientY: e.clientY,
      mids: rects.map((r) => r.top + window.scrollY + r.height / 2),
      step: rects[index].height + GAP,
    };
    setDrag({ from: index, to: index, dy: 0, step: rects[index].height + GAP });
    startLoop();
  };

  const onPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const d = dragRef.current;
    if (!d || e.pointerId !== d.pointerId) return;
    d.lastClientY = e.clientY;
    update();
  };

  const finish = (e: React.PointerEvent<HTMLElement>, commit: boolean) => {
    const d = dragRef.current;
    if (!d || e.pointerId !== d.pointerId) return;
    stopLoop();
    const docY = d.lastClientY + window.scrollY;
    const to = d.mids.filter((m, i) => i !== d.from && m < docY).length;
    dragRef.current = null;
    setDrag(null);
    if (commit && to !== d.from) onChange(move(uids, d.from, to), declinedUids);
  };

  const shiftOf = (i: number): number => {
    if (!drag || i === drag.from) return 0;
    if (drag.from < drag.to && i > drag.from && i <= drag.to) return -drag.step;
    if (drag.from > drag.to && i >= drag.to && i < drag.from) return drag.step;
    return 0;
  };

  return (
    <>
    <ol ref={listRef} className="mt-3 flex flex-col" style={{ gap: GAP }}>
      {albums.map((a, i) => {
        const dragging = drag?.from === i;
        // ドラッグ中は、落とす位置での順位を表示する
        const shift = shiftOf(i);
        const shownRank = dragging && drag ? drag.to + 1 : i + 1 + Math.sign(shift);
        const top = shownRank <= picks;
        return (
          <li
            key={a.uid}
            className="relative flex items-stretch gap-2.5 rounded-xl border pl-1.5 select-none"
            style={{
              backgroundColor: dragging ? "var(--bg-card-hover)" : "var(--bg-card)",
              borderColor: dragging ? "var(--border-accent)" : "var(--border-subtle)",
              transform: `translateY(${dragging ? (drag?.dy ?? 0) : shift}px)`,
              transition: dragging || !drag ? "none" : "transform 150ms ease",
              zIndex: dragging ? 10 : undefined,
              boxShadow: dragging ? "0 10px 30px rgba(0,0,0,0.5)" : undefined,
            }}
          >
            <label className="relative shrink-0 self-center py-1.5">
              <span className="sr-only">{a.title} の順位</span>
              <select
                value={i + 1}
                onChange={(e) => {
                  if (e.target.value === DECLINE_VALUE) decline(a.uid);
                  else onChange(move(uids, i, Number(e.target.value) - 1), declinedUids);
                }}
                className="h-10 w-10 appearance-none rounded-lg text-center text-base font-bold"
                style={{
                  backgroundColor: top ? "rgba(139,92,246,0.18)" : "rgba(255,255,255,0.05)",
                  color: top ? "#c4b5fd" : "var(--text-secondary)",
                  textAlignLast: "center",
                }}
              >
                {albums.map((_, n) => <option key={n} value={n + 1}>{n + 1}</option>)}
                <option value={DECLINE_VALUE}>辞退</option>
              </select>
              {drag && (
                <span className="pointer-events-none absolute inset-x-0 top-1.5 bottom-1.5 flex items-center justify-center rounded-lg text-base font-bold" style={{ backgroundColor: top ? "#2a2440" : "#1f1f2b", color: top ? "#c4b5fd" : "var(--text-secondary)" }}>
                  {shownRank}
                </span>
              )}
            </label>
            <AlbumInfo album={a} />
            <button
              type="button"
              aria-label={`${a.title} をドラッグして並べ替える`}
              className="flex w-16 sm:w-20 shrink-0 cursor-grab items-center justify-center rounded-r-xl border-l active:cursor-grabbing"
              style={{
                color: dragging ? "#c4b5fd" : "var(--text-secondary)",
                borderColor: "var(--border-subtle)",
                backgroundColor: dragging ? "rgba(139,92,246,0.12)" : "rgba(255,255,255,0.02)",
                touchAction: "none",
              }}
              onPointerDown={(e) => onPointerDown(e, i)}
              onPointerMove={onPointerMove}
              onPointerUp={(e) => finish(e, true)}
              onPointerCancel={(e) => finish(e, false)}
            >
              <svg width="26" height="16" viewBox="0 0 26 16" aria-hidden>
                <rect x="0" y="0" width="26" height="2.5" rx="1.25" fill="currentColor" />
                <rect x="0" y="6.75" width="26" height="2.5" rx="1.25" fill="currentColor" />
                <rect x="0" y="13.5" width="26" height="2.5" rx="1.25" fill="currentColor" />
              </svg>
            </button>
          </li>
        );
      })}
    </ol>

    {declinedAlbums.length > 0 && (
      <section className="mt-6">
        <h2 className="px-1 text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>
          辞退（順位を付けない） {declinedAlbums.length}作
        </h2>
        <ol className="mt-2 flex flex-col" style={{ gap: GAP }}>
          {declinedAlbums.map((a) => (
            <li
              key={a.uid}
              className="flex items-stretch gap-2.5 rounded-xl border border-dashed pl-1.5"
              style={{ backgroundColor: "rgba(26,26,36,0.6)", borderColor: "var(--border-subtle)" }}
            >
              <label className="relative shrink-0 self-center py-1.5">
                <span className="sr-only">{a.title} を順位へ戻す</span>
                <select
                  value={DECLINE_VALUE}
                  onChange={(e) => {
                    if (e.target.value !== DECLINE_VALUE) restore(a.uid, Number(e.target.value));
                  }}
                  className="h-10 w-10 appearance-none rounded-lg text-center text-xs font-bold"
                  style={{ backgroundColor: "rgba(255,255,255,0.05)", color: "var(--text-secondary)", textAlignLast: "center" }}
                >
                  {Array.from({ length: albums.length + 1 }, (_, n) => <option key={n} value={n + 1}>{n + 1}</option>)}
                  <option value={DECLINE_VALUE}>辞退</option>
                </select>
              </label>
              <div className="flex min-w-0 flex-1 items-stretch gap-2.5 opacity-60">
                <AlbumInfo album={a} />
              </div>
              <button
                type="button"
                onClick={() => restore(a.uid, albums.length + 1)}
                className="flex w-16 sm:w-20 shrink-0 items-center justify-center rounded-r-xl border-l text-xs"
                style={{ color: "var(--text-secondary)", borderColor: "var(--border-subtle)" }}
              >
                戻す
              </button>
            </li>
          ))}
        </ol>
      </section>
    )}
    </>
  );
}

/** ジャケット・作品名・アーティスト名・自分の評 */
function AlbumInfo({ album: a }: { album: RankAlbum }) {
  return (
    <>
            {a.coverUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- Spotifyの小さな画像を直接表示する
              <img src={a.coverUrl} alt="" width={52} height={52} className="h-11 w-11 sm:h-[52px] sm:w-[52px] shrink-0 self-center rounded-md object-cover" draggable={false} />
            ) : (
              <div className="h-11 w-11 sm:h-[52px] sm:w-[52px] shrink-0 self-center rounded-md" style={{ backgroundColor: "rgba(255,255,255,0.05)" }} />
            )}
            <div className="min-w-0 flex-1 self-center py-2">
              <p className="truncate text-sm font-semibold leading-snug" style={{ color: "var(--text-primary)" }}>
                {a.spotifyUrl ? (
                  <a href={a.spotifyUrl} target="_blank" rel="noreferrer" className="hover:underline">{a.title}</a>
                ) : a.title}
              </p>
              <p className="flex items-center gap-1.5 text-xs leading-snug" style={{ color: "var(--text-secondary)" }}>
                <span className="truncate">{a.artist}</span>
                {/* スマホでは短評を出さず、自分の点数だけ添える */}
                {a.myScore !== null && (
                  <span className="shrink-0 rounded px-1 text-[10px] sm:hidden" style={{ backgroundColor: "rgba(255,255,255,0.06)" }}>{a.myScore}</span>
                )}
              </p>
              {a.myComment && (
                <p className="mt-0.5 hidden truncate text-[11px] sm:block" style={{ color: "rgba(156,163,175,0.75)" }} title={a.myComment}>
                  あなたの評：{a.myComment}
                </p>
              )}
            </div>
    </>
  );
}
