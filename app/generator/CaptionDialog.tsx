"use client";

import { useState } from "react";
import { SecondaryButton, TextArea, TextInput, Modal, SegmentedControl, PrimaryButton } from "./ui";

/** クリップボードへ書く。古いiOSなど Clipboard API が使えないときは選択してコピーする。 */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // 下の方法で試す
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    area.setSelectionRange(0, text.length);
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

/** 直せる下書きとコピーのボタン。直した内容は閉じるまで残る（保存はしない）。 */
export function CopyBox({ label, value, onChange, rows = 10 }: { label: string; value: string; onChange(next: string): void; rows?: number }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  async function copy() {
    const ok = await copyText(value);
    setState(ok ? "copied" : "failed");
    window.setTimeout(() => setState("idle"), 2500);
  }
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>{label}</span>
        <PrimaryButton onClick={() => void copy()} className="min-h-10 px-4">
          {state === "copied" ? "コピーしました" : state === "failed" ? "コピーできませんでした" : "コピー"}
        </PrimaryButton>
      </div>
      <TextArea value={value} rows={rows} onChange={event => onChange(event.target.value)} className="font-sans text-sm leading-6" aria-label={label} />
    </div>
  );
}

export type CaptionSection = { key: string; label: string; value: string };

/**
 * 投稿文（キャプション）をまとめて出すダイアログ。
 * メインと画像ごとを切り替え、どちらも直してからコピーできる。文書には保存しない。
 */
export function CaptionDialog({ title, description, emoji, onEmoji, main, pages, onClose }: {
  title: string;
  description?: string;
  /** 見出しの絵文字（Monthly／Japan のみ）。 */
  emoji?: string;
  onEmoji?(next: string): void;
  main: string;
  pages: CaptionSection[];
  onClose(): void;
}) {
  const [tab, setTab] = useState<"main" | "pages">("main");
  // 下書きを直したら、元（作品の内容や絵文字）が変わるまでそれを使う。
  const [edits, setEdits] = useState<Record<string, { base: string; value: string }>>({});
  const valueOf = (key: string, base: string) => edits[key]?.base === base ? edits[key].value : base;
  const change = (key: string, base: string) => (value: string) => setEdits(current => ({ ...current, [key]: { base, value } }));
  const resetAll = () => setEdits({});
  const edited = Object.keys(edits).length > 0;

  return (
    <Modal title={title} description={description} onClose={onClose}>
      <div className="space-y-4">
        {pages.length > 0 && (
          <SegmentedControl
            label="キャプションの種類"
            size="small"
            value={tab}
            onChange={next => setTab(next === "pages" ? "pages" : "main")}
            options={[{ value: "main", label: "メイン" }, { value: "pages", label: `画像ごと（${pages.length}）` }]}
          />
        )}
        {tab === "main" && (
          <>
            {onEmoji && (
              <label className="flex items-center gap-2 text-xs" style={{ color: "var(--text-secondary)" }}>
                見出しの絵文字
                <TextInput value={emoji ?? ""} onChange={event => onEmoji(event.target.value)} className="mt-0 w-20 text-center" aria-label="見出しの絵文字" />
              </label>
            )}
            <CopyBox label="メインのキャプション" value={valueOf("main", main)} onChange={change("main", main)} rows={16} />
          </>
        )}
        {tab === "pages" && pages.map(page => (
          <CopyBox key={page.key} label={page.label} value={valueOf(page.key, page.value)} onChange={change(page.key, page.value)} rows={8} />
        ))}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-[11px] leading-4" style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}>
          <span className="min-w-0 flex-1">画像の内容から作った下書きです。ここで直した文は保存されません。</span>
          {edited && <SecondaryButton onClick={resetAll} className="min-h-9 px-3 text-xs">直した文を元に戻す</SecondaryButton>}
        </div>
      </div>
    </Modal>
  );
}
