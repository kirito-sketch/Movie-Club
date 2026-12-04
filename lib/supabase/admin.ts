import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let admin: SupabaseClient | undefined;

/** Service-role client. Server routes only; bypasses row-level security. */
export function adminClient(): SupabaseClient {
  if (!admin) {
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set");
    admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return admin;
}

/** The auth uid behind a request's Bearer token, verified with Supabase Auth. */
export async function requestAuthUid(request: Request): Promise<string | null> {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return null;
  const { data, error } = await adminClient().auth.getUser(token);
  if (error || !data.user) return null;
  return data.user.id;
}

/**
 * PRD 8.1: no empty accounts pile up. When a code fails for a device that has no profile
 * yet, delete the anonymous user that was created for the attempt.
 */
export async function discardIfOrphan(authUid: string): Promise<boolean> {
  const db = adminClient();
  const { count, error } = await db
    .from("profile_sessions")
    .select("auth_uid", { count: "exact", head: true })
    .eq("auth_uid", authUid);
  if (error || (count ?? 0) > 0) return false;
  const { error: delError } = await db.auth.admin.deleteUser(authUid);
  return !delError;
}
