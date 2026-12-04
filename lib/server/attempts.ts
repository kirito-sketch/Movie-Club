import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { MAX_CODE_ATTEMPTS_PER_HOUR } from "@/lib/config";
import { adminClient } from "@/lib/supabase/admin";

const DEVICE_COOKIE = "mc_device";
/** A shared network (home Wi-Fi, office) gets more room than one device. */
const MAX_PER_IP = MAX_CODE_ATTEMPTS_PER_HOUR * 4;

export type CodeKind = "invite" | "device" | "recovery";

export type AttemptContext = { deviceKey: string; ipHash: string | null };

/** Identify this device (a long-lived random cookie) and its network (a salted IP hash). */
export async function attemptContext(request: Request): Promise<AttemptContext> {
  const jar = await cookies();
  let deviceKey = jar.get(DEVICE_COOKIE)?.value;
  if (!deviceKey || !/^[a-f0-9]{32}$/.test(deviceKey)) {
    deviceKey = randomBytes(16).toString("hex");
    jar.set(DEVICE_COOKIE, deviceKey, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
  }
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip");
  const salt = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  const ipHash = ip ? createHash("sha256").update(salt + ip).digest("hex") : null;
  return { deviceKey, ipHash };
}

/**
 * Wrong codes in the last hour for this device or network (PRD 8.2: 5 per hour per device;
 * 8.19: device and recovery codes share the limit). Returns seconds to wait, or 0.
 */
export async function secondsUntilAllowed(ctx: AttemptContext): Promise<number> {
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const db = adminClient();
  const byDevice = await db
    .from("code_attempts")
    .select("attempted_at")
    .eq("device_key", ctx.deviceKey)
    .eq("success", false)
    .gte("attempted_at", since)
    .order("attempted_at", { ascending: true });
  if (byDevice.error) throw byDevice.error;
  const deviceRows = byDevice.data ?? [];

  let ipRows: { attempted_at: string }[] = [];
  if (ctx.ipHash) {
    const byIp = await db
      .from("code_attempts")
      .select("attempted_at")
      .eq("ip_hash", ctx.ipHash)
      .eq("success", false)
      .gte("attempted_at", since)
      .order("attempted_at", { ascending: true });
    if (byIp.error) throw byIp.error;
    ipRows = byIp.data ?? [];
  }

  const waitFor = (rows: { attempted_at: string }[], max: number) => {
    if (rows.length < max) return 0;
    // The window frees up when the oldest counted failure turns one hour old.
    const oldest = new Date(rows[rows.length - max].attempted_at).getTime();
    return Math.max(1, Math.ceil((oldest + 60 * 60 * 1000 - Date.now()) / 1000));
  };
  return Math.max(waitFor(deviceRows, MAX_CODE_ATTEMPTS_PER_HOUR), waitFor(ipRows, MAX_PER_IP));
}

export async function recordAttempt(ctx: AttemptContext, kind: CodeKind, success: boolean) {
  const { error } = await adminClient()
    .from("code_attempts")
    .insert({ device_key: ctx.deviceKey, ip_hash: ctx.ipHash, kind, success });
  if (error) throw error;
}

export function tooMany(seconds: number) {
  return Response.json({ status: "too_many", retryAfter: seconds }, { status: 429, headers: { "Retry-After": String(seconds) } });
}
