import { attemptContext, recordAttempt, secondsUntilAllowed, tooMany } from "@/lib/server/attempts";
import { adminClient, discardIfOrphan, requestAuthUid } from "@/lib/supabase/admin";

/** "I'm already a member": a device code or an admin's recovery code links this device (PRD 7.2). */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { code?: string } | null;
  if (!body?.code) return Response.json({ status: "bad_request" }, { status: 400 });
  const authUid = await requestAuthUid(request);
  if (!authUid) return Response.json({ status: "not_signed_in" }, { status: 401 });

  const ctx = await attemptContext(request);
  const wait = await secondsUntilAllowed(ctx);
  if (wait > 0) {
    await discardIfOrphan(authUid);
    return tooMany(wait);
  }

  const { data, error } = await adminClient().rpc("redeem_member_code", { p_code: body.code, p_auth_uid: authUid });
  if (error) return Response.json({ status: "server_error" }, { status: 500 });
  const result = data as { status: string; kind?: "device" | "recovery"; group_id?: string };
  if (result.status === "wrong") await recordAttempt(ctx, "device", false);
  if (result.status === "ok") await recordAttempt(ctx, result.kind ?? "device", true);
  const discarded = !["ok"].includes(result.status) ? await discardIfOrphan(authUid) : false;
  return Response.json({ ...result, discarded });
}
