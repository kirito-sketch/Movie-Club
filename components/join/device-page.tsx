"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CODE_LENGTH, MEMBER_CODE_LENGTH } from "@/lib/config";
import { codeProgress, readCode, readInviteLink, readInviteMessageCode } from "@/lib/codes";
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

type Invite = { token: string; by: string | null; code: string | null };

function inviteHref(invite: Invite) {
  const q = new URLSearchParams();
  if (invite.by) q.set("by", invite.by);
  if (invite.code) q.set("code", invite.code);
  const s = q.toString();
  return `/j/${encodeURIComponent(invite.token)}${s ? `?${s}` : ""}`;
}

/** "I'm already a member": enter a device code or an admin's recovery code (PRD 7.2). */
export function DevicePage() {
  const session = useSession();
  const router = useRouter();
  const [code, setCode] = useState("");
  const [confusable, setConfusable] = useState(false);
  const [invite, setInvite] = useState<Invite | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  // Set once a code worked, so the "already set up" redirect below doesn't win the race.
  const linked = useRef(false);

  useEffect(() => {
    if (session.status === "ready" && !linked.current) router.replace("/");
  }, [session.status, router]);

  if (session.status === "loading" || session.status === "ready") return <Splash />;

  const looksLikeInvite = code.length === CODE_LENGTH;
  const progress = codeProgress(code.length, MEMBER_CODE_LENGTH);
  const ready = code.length === MEMBER_CODE_LENGTH;

  function onType(raw: string) {
    setMessage(null);
    // Someone pasted the whole invite message or the group link: offer to open it.
    const link = readInviteLink(raw);
    if (link) {
      setInvite({ ...link, code: readInviteMessageCode(raw) });
      setCode("");
      setConfusable(false);
      return;
    }
    const r = readCode(raw);
    if (r.code) setInvite(null);
    setCode(r.code);
    setConfusable(r.confusable);
  }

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
        linked.current = true;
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
          On a device you already use, open Profile and tap <em>Add another device</em>. Enter the 8-character code it
          shows. Lost every device? Ask a group admin for a recovery code.
        </p>
      </header>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) submit();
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
          value={code}
          onChange={(e) => onType(e.target.value)}
          aria-describedby="device-code-help"
          aria-invalid={message ? true : undefined}
          className="tap rounded-2xl border-[2.5px] border-[#1b1514] bg-raised px-4 py-3 text-center font-heavy text-2xl tracking-[0.3em] text-[#1b1514] shadow-[3px_3px_0_#1b1514] focus:border-[#1b1514] focus:outline-none"
        />
        <div id="device-code-help" className="flex flex-col gap-1 text-sm">
          {progress ? <p className="text-muted">{progress}</p> : null}
          {confusable ? (
            <p className="text-muted">
              Codes never use the letters O or I or the numbers 0 or 1, so those were left out. Check the code again.
            </p>
          ) : null}
        </div>
        {looksLikeInvite ? (
          <div role="status" className="rounded-2xl border-[2.5px] border-[#1b1514] bg-raised p-4 text-sm text-[#1b1514]">
            <p className="font-bold">That looks like an invite code.</p>
            <p>
              Invite codes have 6 characters and work with the group link. Open the group link your friend sent, then
              enter the code there. You can also paste the whole message or the link into the box above.
            </p>
          </div>
        ) : null}
        {invite ? (
          <div role="status" className="flex flex-col gap-2 rounded-2xl border-[2.5px] border-[#1b1514] bg-raised p-4 text-sm text-[#1b1514]">
            <p>
              That&rsquo;s a group invite link.
              {invite.code ? ` Your code ${invite.code} goes in on the next page.` : " Your code goes in on the next page."}
            </p>
            <Link href={inviteHref(invite)} className="btn btn-primary btn-sm self-start">
              Open the invite
            </Link>
          </div>
        ) : null}
        {message ? (
          <p role="alert" className="text-sm text-danger">
            {message}
          </p>
        ) : null}
        <Button type="submit" variant="primary" busy={busy} disabled={!ready}>
          Continue
        </Button>
      </form>
      <p className="text-sm text-muted">
        New here? <Link href="/" className="link">Go back</Link> and open the group link your friend sent, or start
        your own group.
      </p>
    </Screen>
  );
}
