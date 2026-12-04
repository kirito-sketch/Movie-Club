import { adminClient } from "@/lib/supabase/admin";

/**
 * The one daily Vercel cron (vercel.json). A tiny query so a quiet week never pauses the
 * free Supabase project. All deadline logic runs in Postgres via pg_cron, not here.
 */
export async function GET(request: Request) {
  if (request.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const { error } = await adminClient().from("groups").select("id", { head: true, count: "exact" }).limit(1);
  if (error) return Response.json({ ok: false }, { status: 500 });
  return Response.json({ ok: true });
}
