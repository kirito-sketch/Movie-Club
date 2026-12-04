import type { NextRequest } from "next/server";
import { adminClient } from "@/lib/supabase/admin";

const UUID = /^[0-9a-f-]{36}$/i;

/** What the invite page may show before a code: cover, name, tagline, inviter (PRD 7.1). */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/invite/[token]">) {
  const { token } = await ctx.params;
  const by = request.nextUrl.searchParams.get("by");
  const { data, error } = await adminClient().rpc("invite_page", {
    p_token: token,
    p_by: by && UUID.test(by) ? by : null,
  });
  if (error) return Response.json({ error: "server_error" }, { status: 500 });
  if (!data) return Response.json({ error: "not_found" }, { status: 404 });
  // The group id stays on the server: the page only needs what is shown.
  const shown = { ...(data as Record<string, unknown>) };
  delete shown.group_id;
  return Response.json(shown, { headers: { "Cache-Control": "no-store" } });
}
