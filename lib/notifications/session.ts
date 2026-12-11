import "server-only";
import { NextResponse } from "next/server";
import { guardMember } from "@/lib/member-auth";

/**
 * ログイン中の許可メンバーのメールを返す。違えばそのまま返せるエラー応答。
 * 判定は通常APIと同じ guardMember（書き込みは同一オリジンに限る）。書き込みのルートは request を渡すこと
 */
export async function requireMemberEmail(request?: Request): Promise<string | NextResponse> {
  const gate = await guardMember(request);
  return gate.ok ? gate.email : gate.response;
}
