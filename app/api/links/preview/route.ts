import { adminClient, requestAuthUid } from "@/lib/supabase/admin";
import { unfurl } from "@/lib/server/unfurl";

/**
 * Unfurl a link for a Making Of card (8.14, 9.5 step 2): title, site and image. Only for
 * signed-in members' devices, and never towards private addresses (lib/server/unfurl.ts).
 * A page that will not unfurl still gets a plain card, so failures answer 200 with no fields.
 */
export async function POST(request: Request) {
  const authUid = await requestAuthUid(request);
  if (!authUid) return Response.json({ error: "not_signed_in" }, { status: 401 });
  const { count } = await adminClient().from("profile_sessions").select("auth_uid", { count: "exact", head: true }).eq("auth_uid", authUid);
  if (!count) return Response.json({ error: "no_profile" }, { status: 403 });

  const body = (await request.json().catch(() => null)) as { url?: unknown } | null;
  const url = typeof body?.url === "string" ? body.url.trim() : "";
  if (!/^https?:\/\/\S+$/i.test(url) || url.length > 2000) return Response.json({ error: "bad_url" }, { status: 400 });
  try {
    return Response.json({ preview: await unfurl(url) }, { headers: { "Cache-Control": "private, max-age=3600" } });
  } catch (e) {
    if ((e as Error).message === "bad_url") return Response.json({ error: "bad_url" }, { status: 400 });
    return Response.json({ preview: {} });
  }
}
