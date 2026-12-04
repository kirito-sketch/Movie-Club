import { attemptContext, recordAttempt, secondsUntilAllowed, tooMany } from "@/lib/server/attempts";
import { adminClient, discardIfOrphan, requestAuthUid } from "@/lib/supabase/admin";

type Body = { token?: string; code?: string; name?: string; avatarPath?: string | null; avatarPreset?: string | null };

/** Use a personal code with this device's fresh session: profile (if new) plus membership. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Body | null;
  if (!body?.token || !body?.code) return Response.json({ status: "bad_request" }, { status: 400 });
  const authUid = await requestAuthUid(request);
  if (!authUid) return Response.json({ status: "not_signed_in" }, { status: 401 });

  const ctx = await attemptContext(request);
  const wait = await secondsUntilAllowed(ctx);
  if (wait > 0) {
    await discardIfOrphan(authUid);
    return tooMany(wait);
  }

  const { data, error } = await adminClient().rpc("redeem_invite", {
    p_token: body.token,
    p_code: body.code,
    p_auth_uid: authUid,
    p_name: body.name ?? null,
    p_avatar_path: body.avatarPath ?? null,
    p_avatar_preset: body.avatarPreset ?? null,
  });
  if (error) return Response.json({ status: "server_error" }, { status: 500 });
  const result = data as { status: string; group_id?: string };
  if (result.status === "wrong") await recordAttempt(ctx, "invite", false);
  if (result.status === "ok") await recordAttempt(ctx, "invite", true);
  const discarded = !["ok", "already_member"].includes(result.status) ? await discardIfOrphan(authUid) : false;
  return Response.json({ ...result, discarded });
}
