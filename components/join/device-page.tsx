"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { authHeaders, supabase } from "@/lib/supabase/browser";
import { useSession } from "@/components/session/session-provider";
import { Button, Screen, Splash } from "@/components/ui";

const MESSAGES: Record<string, string> = {
  wrong: "That code doesn't match. Check it and try again.",
  expired: "This code has expired. Make a new one on your other device.",
  used: "This code has already been used. Make a new one.",
  pending_approval: "A second admin still needs to approve this recovery code.",
  revoked: "This code no longer works. Ask an admin for a new one.",
  has_profile: "This device already belongs to someone. Open the app's Profile on the other device instead.",
};

/** "I'm already a member": enter a device code or an admin's recovery code (PRD 7.2). */
export function DevicePage() {
  const session = useSession();
  const router = useRouter();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (session.status === "ready") router.replace("/");
  }, [session.status, router]);

  if (session.status === "loading" || session.status === "ready") return <Splash />;

  async function submit() {
    setBusy(true);
    setMessage(null);
    try {
      await session.ensureSession();
      const res = await fetch("/api/device/redeem", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(await authHeaders()) },
        body: JSON.stringify({ code }),
      });
      const result = (await res.json()) as { status: string; retryAfter?: number; group_id?: string };
      if (result.status === "ok") {
        await session.refresh();
        router.replace(result.group_id ? `/g/${result.group_id}` : "/");
        return;
      }
      // The server removed the empty session; forget it here too (PRD 8.1).
      await supabase().auth.signOut({ scope: "local" });
      if (result.status === "too_many") {
        const m = Math.max(1, Math.ceil((result.retryAfter ?? 60) / 60));
        setMessage(`Too many wrong codes. Try again in ${m} minute${m === 1 ? "" : "s"}.`);
      } else {
        setMessage(MESSAGES[result.status] ?? "Something went wrong. Try again.");
      }
    } catch {
      setMessage("Something went wrong. Check your connection and try again.");
    }
    setBusy(false);
  }

  return (
    <Screen>
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-5xl uppercase leading-[0.95] sm:text-6xl">I&rsquo;m already a member</h1>
        <p className="text-muted">
          On a device you already use, open Profile and tap <em>Add another device</em>. Enter the code it shows. Lost
          every device? Ask a group admin for a recovery code.
        </p>
      </header>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (code.length === 8) submit();
        }}
      >
        <label htmlFor="device-code" className="label">
          Device or recovery code
        </label>
        <input
          id="device-code"
          autoCapitalize="characters"
          autoComplete="one-time-code"
          spellCheck={false}
          maxLength={8}
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^ABCDEFGHJKLMNPQRSTUVWXYZ23456789]/g, ""))}
          className="tap rounded-2xl border-[2.5px] border-[#1b1514] bg-raised px-4 py-3 text-center font-heavy text-2xl tracking-[0.4em] text-[#1b1514] shadow-[3px_3px_0_#1b1514] focus:border-[#1b1514] focus:outline-none"
        />
        {message ? (
          <p role="alert" className="text-sm text-danger">
            {message}
          </p>
        ) : null}
        <Button type="submit" variant="primary" busy={busy} disabled={code.length !== 8}>
          Continue
        </Button>
      </form>
    </Screen>
  );
}
