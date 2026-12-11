import type { Metadata, Viewport } from "next";
import "./globals.css";
import Image from "next/image";
import Link from "next/link";
import Providers from "@/components/Providers";
import BottomNav from "@/components/BottomNav";
import AppFrame from "@/components/AppFrame";
import HowToUseModal from "@/components/HowToUseModal";
import { loadHowToUseSections } from "@/lib/how-to-use";
import ColumnErrorIndicator from "@/components/ColumnErrorIndicator";
import SpotifyClipboardDetector from "@/components/SpotifyClipboardDetector";
import SpotifyHeaderButton from "@/components/SpotifyHeaderButton";
import NotificationBell from "@/components/NotificationBell";
import GlobalReviewModal from "@/components/GlobalReviewModal";
import UpdateBanner from "@/components/UpdateBanner";

export const metadata: Metadata = {
  title: "月次アルバムレビュー",
  description: "グループメンバーによる月次アルバムレビューサイト",
  icons: {
    icon: [
      { url: "/favicon.ico" },
      { url: "/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon-16.png", sizes: "16x16", type: "image/png" },
    ],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
    other: [
      { rel: "icon", url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { rel: "icon", url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // ピンチでの拡大は禁止しない（読みづらい人が拡大できるように）。
  // maximumScale は iOS が入力欄にフォーカスしたとき勝手に拡大するのを防ぐために残す。
  // iOS Safari はこの指定があっても利用者のピンチ拡大を許可する
  maximumScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const howToUseSections = loadHowToUseSections();
  return (
    <html lang="ja">
      <body className="min-h-screen" style={{ backgroundColor: "var(--bg-primary)", color: "var(--text-primary)" }}>
        <Providers>
          <header
            className="sticky top-0 z-50 border-b"
            style={{
              backgroundColor: "rgba(15, 15, 19, 0.85)",
              backdropFilter: "blur(12px)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {/* 左右を同じ幅（1fr）にして、両脇の中身の幅に関係なくロゴを画面中央に置く */}
            <div className="max-w-6xl mx-auto px-4 py-2 grid grid-cols-[1fr_auto_1fr] items-center">
              {/* 左: モバイル=使い方、PC=列エラー表示 */}
              <div className="flex items-center">
                <span className="sm:hidden"><HowToUseModal sections={howToUseSections} /></span>
                <span className="hidden sm:block"><ColumnErrorIndicator /></span>
              </div>
              <Link href="/" className="hover:opacity-80 transition-opacity">
                <Image src="/logo.png" alt="流流" width={180} height={48} className="h-11 w-auto object-contain my-0" />
              </Link>
              {/* 右: モバイル=お知らせ+SpotifyFAB、PC=使い方+お知らせ+SpotifyFAB */}
              <div className="flex justify-end items-center gap-2">
                <span className="hidden sm:block"><HowToUseModal sections={howToUseSections} /></span>
                <NotificationBell />
                <SpotifyHeaderButton />
              </div>
            </div>
          </header>

          {/* 本文とフッター。ジェネレーターの編集画面だけ下余白とフッターを外す。 */}
          <AppFrame>{children}</AppFrame>

          <BottomNav />
          <SpotifyClipboardDetector />
          <GlobalReviewModal />
          <UpdateBanner />
        </Providers>
      </body>
    </html>
  );
}
