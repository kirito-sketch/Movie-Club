import { attemptContext, recordAttempt, secondsUntilAllowed, tooMany } from "@/lib/server/attempts";
import { adminClient } from "@/lib/supabase/admin";

/** Check a personal code without using it and without a session (PRD 8.1: no empty accounts). */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { token?: string; code?: string } | null;
  if (!body?.token || !body?.code) return Response.json({ status: "bad_request" }, { status: 400 });

  const ctx = await attemptContext(request);
  const wait = await secondsUntilAllowed(ctx);
  if (wait > 0) return tooMany(wait);

  const { data, error } = await adminClient().rpc("check_invite", { p_token: body.token, p_code: body.code });
  if (error) return Response.json({ status: "server_error" }, { status: 500 });
  const result = data as { status: string; inviter?: string; made_for?: string };
  if (result.status === "wrong") await recordAttempt(ctx, "invite", false);
  return Response.json(result);
}
