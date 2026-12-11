"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import type { CanvasPreviewPage } from "@/lib/generator/canvas-preview";
import type { GeneratorDocument } from "@/lib/generator/model";
import {
  archiveFileName,
  type ArchiveEntry,
  BulkExportAborted,
  BulkExportBlocked,
  buildArchiveEntries,
  getArchivePacker,
} from "./bulk-export";
import { drawPageInto, preparePage, useGeneratorRuntime, waveWarnings, type LegacyPage } from "./runtime";
import { Chip, type Tone } from "./ui";

/**
 * 全ページのPNGを1つのファイルにまとめて書き出す。文書単位の操作なので見出し行へ置く。
 *
 * ZIPのまとめ役（`getArchivePacker`）はまだ実装が無い。UIと逐次描画・進捗・中止だけ先に用意し、
 * まとめ役が入るまでは理由を添えて押せない状態で出す。
 */
const noSubscription = () => () => {};

/**
 * 複数の画像ファイルをOSの共有シートへ渡せるスマホ・タブレットか。
 * PCのブラウザにも共有シートはあるが、PCではZIPのままにする（指で操作する端末だけ切り替える）。
 */
function canShareFiles(): boolean {
  try {
    if (!window.matchMedia("(pointer: coarse)").matches) return false;
    const probe = new File([new Uint8Array(1)], "probe.png", { type: "image/png" });
    return typeof navigator.share === "function" && Boolean(navigator.canShare?.({ files: [probe, probe] }));
  } catch {
    return false;
  }
}

export default function BulkExportButton({
  document: value,
  pages,
  canExport,
  onStatus,
}: {
  document: GeneratorDocument;
  pages: CanvasPreviewPage[];
  /** 文書全体に未保存が無いか。未保存でも書き出せるが、その旨を添える（2026-09-13、利用者の指示）。 */
  canExport: boolean;
  onStatus(status: { tone: Tone; text: string }): void;
}) {
  const { runtime } = useGeneratorRuntime();
  const [running, setRunning] = useState(false);
  // 共有シートは「押した直後」にしか開けない（iOS Safari）。描き終えたら、もう一度押してもらって送る。
  const [ready, setReady] = useState<File[] | null>(null);
  const abortRef = useRef(false);
  const packer = getArchivePacker();
  const sharable = useSyncExternalStore(noSubscription, canShareFiles, () => false);

  const reason = !packer
    ? "まとめて1ファイルにする処理がまだ入っていません。"
    : !runtime
      ? "描画の準備が終わっていません。"
      : pages.length === 0
        ? "書き出せる画像がありません。"
        // 別の月の波で描いた画像は見た目が破綻しないので気づけない。ここで止める（runtime.tsxのwaveWarnings）
        : waveWarnings(runtime)[0] ?? null;

  async function run(target: "zip" | "share") {
    if (!runtime || !packer) return;
    setReady(null);
    abortRef.current = false;
    setRunning(true);
    // 検査と描画で1枚ずつ使い回す下書き用キャンバス。2400pxの本番描画とは別。
    const scratch = window.document.createElement("canvas");
    try {
      const entries = await buildArchiveEntries<LegacyPage>({
        document: value,
        pages,
        deps: {
          prepare: page => preparePage(runtime, value.id, page),
          inspect: prepared => {
            const context = drawPageInto(runtime, scratch, prepared, 1200);
            return context ? runtime.renderer.inspectPage(context, prepared) : ["描画領域を準備できませんでした。"];
          },
          numberOf: prepared => prepared.no,
          render: async prepared => (await runtime.exporter.renderTiled(prepared, runtime.images, {
            size: value.theme.outputSize,
            onProgress: () => {},
          })).canvas,
          toBlob: canvas => runtime.exporter.canvasBlob(canvas),
          release: canvas => runtime.exporter.releaseCanvas(canvas),
        },
        onProgress: progress => onStatus({
          tone: "info",
          text: progress.phase === "check"
            ? `書き出せるか確認しています… ${progress.done}/${progress.total}`
            : `PNGを生成しています… ${progress.done}/${progress.total}`,
        }),
        shouldAbort: () => abortRef.current,
      });
      if (target === "share") {
        setReady(entries.map((entry: ArchiveEntry) => new File([entry.blob], entry.name, { type: "image/png" })));
        onStatus({ tone: "info", text: `${entries.length}枚の準備ができました。「${entries.length}枚を送る」を押すと、写真への保存やInstagramへ送れます。` });
        return;
      }
      const blob = await packer(entries);
      const name = archiveFileName(value);
      const url = URL.createObjectURL(blob);
      const anchor = window.document.createElement("a");
      anchor.href = url;
      anchor.download = name;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      onStatus({ tone: "success", text: `${name} に${entries.length}枚を保存しました。` });
    } catch (error) {
      if (error instanceof BulkExportAborted) {
        onStatus({ tone: "warn", text: "書き出しを中止しました。ファイルは作成していません。" });
      } else if (error instanceof BulkExportBlocked) {
        onStatus({ tone: "error", text: `${error.message} ${error.reasons.join("、")}` });
      } else {
        onStatus({ tone: "error", text: `書き出せませんでした: ${(error as Error).message}` });
      }
    } finally {
      setRunning(false);
    }
  }

  async function share() {
    if (!ready) return;
    try {
      await navigator.share({ files: ready });
      onStatus({ tone: "success", text: `${ready.length}枚をアプリへ送りました。` });
      setReady(null);
    } catch (error) {
      if ((error as Error).name === "AbortError") return;
      onStatus({ tone: "error", text: `アプリへ送れませんでした: ${(error as Error).message}` });
    }
  }

  if (ready) {
    return (
      <span className="inline-flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => void share()}
          className="inline-flex min-h-9 items-center rounded-xl bg-violet-600 px-3 text-xs font-semibold text-white transition hover:bg-violet-500"
        >
          {ready.length}枚を送る
        </button>
        <button
          type="button"
          onClick={() => setReady(null)}
          className="inline-flex min-h-9 items-center rounded-xl border px-3 text-xs hover:bg-white/5"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          やめる
        </button>
      </span>
    );
  }

  if (running) {
    return (
      <button
        type="button"
        onClick={() => { abortRef.current = true; }}
        className="inline-flex min-h-9 items-center rounded-xl border px-3 text-xs hover:bg-white/5"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        書き出しを中止
      </button>
    );
  }
  // 1枚ずつの「PNGを書き出す」と同じ色で、出力の操作だと分かるようにする。
  // 大きさと形は見出し行のほかのボタンに合わせる（min-h-9 / px-3 / text-xs）。
  // 押せないときも読める濃さを残す。opacity で消すと、暗い背景では存在ごと見えなくなる。
  return (
    <span className="inline-flex items-center gap-1.5">
      <button
        type="button"
        disabled={Boolean(reason)}
        title={reason
          || `全${pages.length}枚を${archiveFileName(value)}にまとめます。`
            + (canExport ? "" : " 保存していない変更も含めて書き出します。")}
        onClick={() => void run(sharable ? "share" : "zip")}
        className="inline-flex min-h-9 items-center rounded-xl bg-violet-600 px-3 text-xs font-semibold text-white transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:bg-violet-600/45 disabled:text-white/80 disabled:hover:bg-violet-600/45"
      >
        {sharable
          ? <><span className="hidden sm:inline">全ページをアプリで送る</span><span className="sm:hidden">全ページを送る</span></>
          : <><span className="hidden sm:inline">全ページを書き出す（ZIP）</span><span className="sm:hidden">全ページ（ZIP）</span></>}
      </button>
      {/* スマホでもZIPが欲しいとき（ファイルAppへ保存する等）のために残す。 */}
      {sharable && (
        <button
          type="button"
          disabled={Boolean(reason)}
          onClick={() => void run("zip")}
          className="inline-flex min-h-9 items-center rounded-xl border px-3 text-xs hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-60"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          ZIP
        </button>
      )}
      {!packer && <Chip tone="info">準備中</Chip>}
    </span>
  );
}
