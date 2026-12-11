import type { Metadata } from "next";

export const metadata: Metadata = { title: "AOTY 決選投票" };

export default function AotyLayout({ children }: { children: React.ReactNode }) {
  return children;
}
