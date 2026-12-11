"use client";

import { useEffect, useRef, useState } from "react";
import type { CanvasPreviewPage } from "@/lib/generator/canvas-preview";
import type { GeneratorDocument } from "@/lib/generator/model";
import { bodyIndexAt, hitTest, selectionRects, type FieldKey, type Rect } from "./hit-test";
import { pngFileName } from "./bulk-export";
import { drawPageInto, preparePage, useGeneratorRuntime, waveWarnings, type GeneratorRuntime, type LegacyPage } from "./runtime";
import { PrimaryButton, SecondaryButton } from "./ui";
import { useMusic, type MusicAudio } from "./music-store";

/** 書き出した動画が、いまの音声のものか（音声を差し替えたら「アプリで送る」を消す）。 */
function audioKey(audio: MusicAudio): string {
  if (audio.kind === "none") return "";
  if (audio.kind === "local") return `local:${audio.entry.name}:${audio.entry.blob.size}`;
  return audio.audioId;
}
import { buildVideo, downloadFile, planVideo, progressText, VideoAborted, VideoNotReady, videoSupportProblem } from "./video-export";

export type PreviewSelection = { slotIndex: number; key: FieldKey; start: number; end: number };

/** 本文の行送りが自動でどこまで詰まっているか。描画と同じ関数で読み取るだけ。 */
export type BodyDiagnostic = { slotId: string; lines: number; lead: number; minLead: number; fits: boolean };
/** `missingJackets` は画像が用意できなかった作品のID。Other Releasesは元々読み込まないので空。 */
export type PreviewDiagnostics = { pageId: string; warnings: string[]; body: BodyDiagnostic[]; missingJackets: string[] };

function pageLabel(page: CanvasPreviewPage): string {
  if (page.kind === "adopted") return "採用 · 1作品";
  if (page.kind === "listed") return `掲載 · ${page.slots.length}作品`;
  if (page.kind === "cover") return page.coverLayout !== "weekly" ? `表紙 · 先頭${page.slots.length}作品` : `表紙 · メイン${page.slots.length}作品`;
  if (page.kind === "feature") return "メイン · 1作品";
  return `Other Releases · ${page.slots.length}作品`;
}

export default function GeneratorPreview({
  document: value,
  page,
  pageNumber,
  onDiagnostics,
  onSelect,
  selection,
  canExport,
  blockedReasons,
  onOpenMusic,
}: {
  document: GeneratorDocument;
  page: CanvasPreviewPage;
  pageNumber: number;
  onDiagnostics(result: PreviewDiagnostics): void;
  onSelect(value: PreviewSelection & { touch?: boolean }): void;
  selection: PreviewSelection | null;
  canExport: boolean;
  blockedReasons: string[];
  /** 音楽が未設定のまま「動画を書き出す」を押したときに、右パネルの音楽タブを開く。 */
  onOpenMusic?(): void;
}) {
  const { runtime, error, stalled, retry } = useGeneratorRuntime();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const preparedRef = useRef<LegacyPage | null>(null);
  const [status, setStatus] = useState("描画を準備しています…"), [warnings, setWarnings] = useState<string[]>([]);
  const [exporting, setExporting] = useState(false);
  const [enlarged, setEnlarged] = useState(false);
  const [preparedSignature, setPreparedSignature] = useState<string | null>(null);
  const [rects, setRects] = useState<Rect[]>([]);
  // 動画は作品の画像（採用・掲載）だけ。曲と範囲は右パネルの「音楽」タブで決める。
  const music = useMusic();
  const musicStatus = music?.status(page) ?? null;
  // 作った動画は、同じ画像・同じ音楽設定の間だけ「アプリで送る」に使う。
  // 共有シートはボタンを押した直後でないと開けない（Safari）ため、変換の後にもう一度押してもらう。
  const [video, setVideo] = useState<{ key: string; file: File } | null>(null);
  const videoAbortRef = useRef(false);
  const [videoRunning, setVideoRunning] = useState(false);
  const dragRef = useRef<{ anchor: number; slotIndex: number } | null>(null);
  const signature = JSON.stringify(page);
  const selectionKey = selection ? `${selection.slotIndex}:${selection.key}:${selection.start}:${selection.end}` : "";

  useEffect(() => {
    if (!runtime) return;
    let cancelled = false;
    void (async () => {
      const prepared = await preparePage(runtime, value.id, page);
      if (cancelled) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const context = drawPageInto(runtime, canvas, prepared, 1200);
      if (!context) { setStatus("描画領域を準備できませんでした。"); return; }
      preparedRef.current = prepared;
      setPreparedSignature(signature);
      // 対象月の波が無いまま描いている場合も、はみ出しと同じ「書き出せない状態」として扱う
      const issues = [...waveWarnings(runtime), ...runtime.renderer.inspectPage(context, prepared)];
      setWarnings(issues);
      const missingJackets = page.kind === "others" ? [] : prepared.slots.filter(slot => !slot.jacket.img).map(slot => slot.id);
      onDiagnostics({ pageId: prepared.id, warnings: issues, body: bodyDiagnostics(runtime, context, prepared), missingJackets });
      setStatus(`${pageLabel(page)}${missingJackets.length ? `（ジャケット未取得 ${missingJackets.length}件）` : ""}`);
    })().catch(drawError => { if (!cancelled) setStatus(`描画できませんでした: ${(drawError as Error).message}`); });
    return () => { cancelled = true; };
    // signature はページ内容のハッシュ代わり。中身が変わったときだけ描き直す。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onDiagnostics, runtime, signature, value.id]);

  useEffect(() => {
    const context = canvasRef.current?.getContext("2d");
    const slot = selection && page.kind === "adopted" ? page.slots[selection.slotIndex] : null;
    if (!runtime || !context || !slot || !selection || selection.key !== "text" || selection.end <= selection.start) {
      setRects(current => (current.length === 0 ? current : []));
      return;
    }
    setRects(selectionRects(runtime, context, slot, selection.start, selection.end));
    // signature はページ内容のハッシュ代わり。内容か選択が変わったときだけ測り直す。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runtime, signature, selectionKey]);

  function canvasPoint(event: React.PointerEvent<HTMLCanvasElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    return { x: (event.clientX - box.left) / box.width * 1200, y: (event.clientY - box.top) / box.height * 1200 };
  }

  function pick(event: React.PointerEvent<HTMLCanvasElement>) {
    const context = canvasRef.current?.getContext("2d");
    if (!runtime || !context) return null;
    const { x, y } = canvasPoint(event);
    const hit = hitTest(runtime, context, page, x, y);
    if (!hit) return null;
    const caret = hit.index ?? 0;
    onSelect({ slotIndex: hit.slotIndex, key: hit.key, start: caret, end: caret, touch: event.pointerType === "touch" });
    return hit;
  }

  function onPointerDown(event: React.PointerEvent<HTMLCanvasElement>) {
    // タッチはタップだけを扱う。canvas上でドラッグを奪うとページのスクロールが止まるため。
    if (event.pointerType === "touch") return;
    const hit = pick(event);
    if (!hit || hit.key !== "text" || hit.index === null) return;
    dragRef.current = { anchor: hit.index, slotIndex: hit.slotIndex };
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* capture is optional; the drag still tracks */ }
  }

  function onPointerMove(event: React.PointerEvent<HTMLCanvasElement>) {
    const drag = dragRef.current;
    const context = canvasRef.current?.getContext("2d");
    const slot = drag ? page.slots[drag.slotIndex] : null;
    if (!drag || !runtime || !context || !slot) return;
    const { x, y } = canvasPoint(event);
    const index = bodyIndexAt(runtime, context, slot, x, y);
    onSelect({ slotIndex: drag.slotIndex, key: "text", start: Math.min(drag.anchor, index), end: Math.max(drag.anchor, index) });
  }

  function onPointerUp(event: React.PointerEvent<HTMLCanvasElement>) {
    if (dragRef.current) {
      dragRef.current = null;
      try { event.currentTarget.releasePointerCapture(event.pointerId); } catch { /* capture may already be gone */ }
      return;
    }
    if (event.pointerType === "touch") pick(event);
  }

  async function exportPng(share: boolean) {
    const prepared = preparedRef.current;
    if (!runtime || !prepared || exporting || preparedSignature !== signature) return;
    setExporting(true);
    try {
      const { canvas } = await runtime.exporter.renderTiled(prepared, runtime.images, {
        size: value.theme.outputSize,
        onProgress: (current, total) => setStatus(`PNGを生成しています… ${current}/${total}`),
      });
      try {
        const blob = await runtime.exporter.canvasBlob(canvas);
        const name = pngFileName(value, prepared.no);
        const file = new File([blob], name, { type: "image/png" });
        const shared = Boolean(share && navigator.canShare?.({ files: [file] }));
        if (shared) await navigator.share({ files: [file], title: name });
        else {
          const url = URL.createObjectURL(blob), anchor = window.document.createElement("a");
          anchor.href = url;
          anchor.download = name;
          anchor.click();
          window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        }
        setStatus(`${name} を${shared ? "アプリへ送りました" : "書き出しました"}。`);
      } finally { runtime.exporter.releaseCanvas(canvas); }
    } catch (exportError) {
      setStatus(`PNGを書き出せませんでした: ${(exportError as Error).message}`);
    } finally { setExporting(false); }
  }

  const videoKey = musicStatus && music
    ? `${signature}\u0000${musicStatus.itemId}\u0000${JSON.stringify(music.preference(musicStatus.itemId))}\u0000${audioKey(music.audio(musicStatus.itemId))}`
    : "";
  const sharableVideo = video && video.key === videoKey && typeof navigator !== "undefined" && navigator.canShare?.({ files: [video.file] }) ? video.file : null;

  async function exportVideo() {
    const prepared = preparedRef.current;
    if (!music || !musicStatus || !runtime || !prepared || exporting || preparedSignature !== signature) return;
    if (!musicStatus.ready) {
      setStatus(`動画にするには音楽の設定が要ります（${musicStatus.reason}）。右の「音楽」タブで設定してください。`);
      onOpenMusic?.();
      return;
    }
    const key = videoKey;
    setExporting(true);
    setVideoRunning(true);
    videoAbortRef.current = false;
    try {
      const problem = await videoSupportProblem();
      if (problem) { setStatus(problem); return; }
      const plan = planVideo(music, page, pngFileName(value, page.no));
      const { canvas } = await runtime.exporter.renderTiled(prepared, runtime.images, {
        size: value.theme.outputSize,
        onProgress: (current, total) => setStatus(`画像を描いています… ${current}/${total}`),
      });
      let built;
      try {
        built = await buildVideo({ plan, image: canvas, onProgress: progress => setStatus(progressText(progress)), shouldAbort: () => videoAbortRef.current });
      } finally { runtime.exporter.releaseCanvas(canvas); }
      downloadFile(built.file, built.file.name);
      setVideo({ key, file: built.file });
      setStatus(`${built.file.name}（${built.seconds}秒${built.trimmed ? "・曲の終わりで短くなりました" : ""}）を書き出しました。`);
    } catch (error) {
      if (error instanceof VideoAborted) setStatus("動画の書き出しを中止しました。");
      else setStatus(error instanceof VideoNotReady ? error.message : `動画を書き出せませんでした: ${(error as Error).message}`);
      if (error instanceof VideoNotReady) onOpenMusic?.();
    } finally {
      setExporting(false);
      setVideoRunning(false);
    }
  }

  async function shareVideo() {
    if (!sharableVideo) return;
    try {
      await navigator.share({ files: [sharableVideo], title: sharableVideo.name });
      setStatus(`${sharableVideo.name} をアプリへ送りました。`);
    } catch (error) {
      if ((error as Error).name !== "AbortError") setStatus(`アプリへ送れませんでした: ${(error as Error).message}`);
    }
  }

  // 画像が壊れる理由（はみ出し・行送り不成立・対象月の波が無い）だけで止める。
  // 未保存は止めない（2026-09-13、利用者の指示）。ただし何を書き出すのかは明示する。
  const blocked = warnings.length > 0;
  const blockedCount = warnings.length;
  const interactionHint = page.kind === "cover"
    ? page.coverLayout !== "weekly" ? "ジャケットの枠を押すと、切り抜き位置を調整できます。" : "ジャケットの帯を押すと、切り抜き位置を調整できます。"
    : page.kind === "others"
      ? "行をクリックすると対応する作品を選べます。"
      : "クリックで調整対象、ドラッグで範囲を選べます。";
  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      <div className="flex shrink-0 items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold">画像 {pageNumber}</h2>
        <span className="min-w-0 flex-1 truncate text-right text-xs" style={{ color: "var(--text-secondary)" }}>{pageLabel(page)}</span>
        {/* スマホではプレビューを小さく留めて下の編集欄を見せる。細部を見るときだけ広げる。 */}
        <button
          type="button"
          onClick={() => setEnlarged(value => !value)}
          aria-pressed={enlarged}
          className="shrink-0 self-center rounded-lg border px-2 py-0.5 text-[11px] sm:hidden"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          {enlarged ? "小さく" : "大きく"}
        </button>
      </div>
      {/*
        主作業は1200px原寸に対する字間・行送りの詰めなので、縮尺が判断の精度をそのまま決める。
        上限は「使える縦の高さ」を幅の上限として表したもの。差し引く量は、この列の外側
        （ルートヘッダー・見出し行・状態行）と内側（見出し・状態行・出力行）の実測に合わせている。
      */}
      <div
        className={`relative mx-auto w-full ${enlarged ? "max-sm:max-w-full" : "max-sm:max-w-[max(10rem,30dvh)]"} max-w-[min(100%,44rem,max(14rem,52dvh))] shrink-0 overflow-hidden rounded-xl border bg-black xl:max-w-[min(100%,48rem,max(14rem,calc(100vh-23.5rem)))]`}
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <canvas
          ref={canvasRef}
          width={1200}
          height={1200}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          className={`block aspect-square h-auto w-full ${page.kind === "cover" ? "cursor-pointer" : "cursor-text"} select-none`}
          aria-label={`画像${pageNumber} ${pageLabel(page)}`}
        />
        {/* 選択表示は操作用。DOMに重ねるだけなのでPNGにも保存データにも入らない。 */}
        <div aria-hidden className="pointer-events-none absolute inset-0">
          {rects.map((rect, index) => (
            <span
              key={index}
              className="absolute rounded-[2px]"
              style={{
                left: `${rect.x / 12}%`,
                top: `${rect.y / 12}%`,
                width: `${rect.w / 12}%`,
                height: `${rect.h / 12}%`,
                backgroundColor: "rgba(96,165,250,.38)",
              }}
            />
          ))}
        </div>
      </div>
      {/* 案内・直前の結果・背景色の断りを1行に畳む。ここの縦はそのままプレビューの大きさに効く。 */}
      <p role="status" className="shrink-0 text-[11px] leading-4" style={{ color: "var(--text-secondary)" }}>
        {status}
        <span className="mx-1 max-sm:hidden">·</span>
        <span className="max-sm:hidden">{interactionHint}</span>
        {!page.bgColor && page.kind !== "cover" && <span className="ml-1 text-amber-300">背景色は未設定（プレビューだけ仮の色）。</span>}
      </p>

      {/* 出力できない理由は、出力ボタンと同じ視野に置く。 */}
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {/* 「保存」はみんなのデータへの確定だけに使う。画像は「書き出す」（2026-09-18、利用者の指定）。 */}
        <PrimaryButton disabled={exporting || !runtime || blocked || preparedSignature !== signature} className="max-sm:min-h-9 max-sm:px-3 max-sm:text-xs" onClick={() => void exportPng(false)}><span className="hidden sm:inline">PNGを書き出す</span><span className="sm:hidden">PNG</span></PrimaryButton>
        {/* 中身はOSの共有シート（LINE・Instagramなど）。非対応のブラウザでは書き出しになる。 */}
        <SecondaryButton disabled={exporting || !runtime || blocked || preparedSignature !== signature} className="max-sm:min-h-9 max-sm:px-3 max-sm:text-xs" onClick={() => void exportPng(true)}><span className="hidden sm:inline">アプリで送る</span><span className="sm:hidden">送る</span></SecondaryButton>
        {musicStatus && (videoRunning ? (
          <SecondaryButton className="max-sm:min-h-9 max-sm:px-3 max-sm:text-xs" onClick={() => { videoAbortRef.current = true; }}>動画の書き出しを中止</SecondaryButton>
        ) : (
          <SecondaryButton
            disabled={exporting || !runtime || blocked || preparedSignature !== signature}
            className="max-sm:min-h-9 max-sm:px-3 max-sm:text-xs"
            title={musicStatus.ready ? "右の「音楽」タブの曲と範囲で、この画像の動画（MP4・1080px）を書き出します。" : `${musicStatus.reason}。右の「音楽」タブで設定します。`}
            onClick={() => void exportVideo()}
          >
            <span className="hidden sm:inline">動画を書き出す</span><span className="sm:hidden">動画</span>
            {!musicStatus.ready && <span className="text-[11px] text-amber-300">（音楽未設定）</span>}
          </SecondaryButton>
        ))}
        {/* 書き出した動画をOSの共有シートへ。画像か音楽の設定を変えたら消える（古い動画を送らないため）。 */}
        {sharableVideo && !videoRunning && (
          <SecondaryButton disabled={exporting} className="max-sm:min-h-9 max-sm:px-3 max-sm:text-xs" onClick={() => void shareVideo()}>動画をアプリで送る</SecondaryButton>
        )}
        <span className="text-[11px] max-sm:hidden" style={{ color: "var(--text-secondary)" }}>{value.theme.outputSize}px</span>
        {blocked && (
          <details
            className="min-w-0 basis-full rounded-xl border px-3 py-1.5 text-[11px] xl:basis-auto"
            style={{ borderColor: "rgba(244,63,94,.35)", backgroundColor: "rgba(244,63,94,.08)", color: "#fda4af" }}
          >
            <summary className="cursor-pointer font-semibold">⚠ {musicStatus ? "PNG・動画" : "PNG"}を書き出せない理由（{blockedCount}件）</summary>
            <ul className="mt-1.5 space-y-1 pb-1">
              {warnings.map(warning => <li key={warning}>{warning}</li>)}
            </ul>
          </details>
        )}
        {!canExport && !blocked && (
          <p
            className="min-w-0 text-[11px]"
            style={{ color: "#fcd34d" }}
            title={blockedReasons.length > 0 ? `保存していない変更: ${blockedReasons.join(" / ")}` : undefined}
          >
            保存していない変更も含めて書き出します
          </p>
        )}
      </div>

      {(stalled || error) && !runtime && (
        <div
          className="rounded-xl border px-4 py-3 text-xs"
          style={{ borderColor: "rgba(244,63,94,.35)", backgroundColor: "rgba(244,63,94,.08)", color: "#fda4af" }}
        >
          <p className="font-semibold">描画の準備が終わりません</p>
          <p className="mt-1 leading-5">
            {error || "書体・描画モジュール・Release Masterのいずれかを取得できていません。"}
            通信を確認してからやり直してください。準備が終わるまでPNGは書き出せません。
          </p>
          <div className="mt-2">
            <SecondaryButton onClick={retry} className="min-h-9 px-3 text-xs">描画の準備をやり直す</SecondaryButton>
          </div>
        </div>
      )}

    </div>
  );
}

function bodyDiagnostics(runtime: GeneratorRuntime, context: CanvasRenderingContext2D, page: LegacyPage): BodyDiagnostic[] {
  if (page.kind !== "adopted") return [];
  return page.slots.map(slot => {
    const data = runtime.pages.toDrawData(slot);
    const lines = runtime.renderer.bodyLineCount(context, data.body || "", data.tracking, data.kerns);
    const { lead } = runtime.layout.bodyLayoutFor(lines, data.bodyLeadMode === "custom" ? data.bodyMaxLead : undefined);
    return { slotId: slot.id, lines, lead, minLead: runtime.layout.TYPE.body.size, fits: runtime.layout.bodyFits(lines) };
  });
}
