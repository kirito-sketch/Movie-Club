"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { use, useEffect, useState } from "react";
import { APP_NAME, CODE_LENGTH, MEMBER_CODE_LENGTH } from "@/lib/config";
import { codeProgress, readCode, readInviteMessageCode } from "@/lib/codes";
import { authHeaders, publicUrl, supabase } from "@/lib/supabase/browser";
import { useSession } from "@/components/session/session-provider";
import { AboutYouForm, uploadAvatar, type AboutYou } from "@/components/avatar/about-you-form";
import { BookObject } from "@/components/ui/book-object";
import { Arrow, Note, Sparkle } from "@/components/ui/hand";
import { Button, Notice, Splash } from "@/components/ui";

type InviteInfo = {
  name: string;
  tagline: string | null;
  cover_path: string | null;
  cover_backdrop_path: string | null;
  inviter: string | null;
};

type CheckResult = { status: string; inviter?: string; made_for?: string; retryAfter?: number };

function codeMessage(r: CheckResult, fallbackInviter: string | null): string {
  const who = r.inviter ?? fallbackInviter ?? "the person who invited you";
  switch (r.status) {
    case "wrong":
      return "That code doesn't match. Check it and try again.";
    case "expired":
      return `This code has expired. Ask ${who} for a new one.`;
    case "used":
      return `This code has already been used. Ask ${who} for a new one.`;
    case "revoked":
      return `This code was cancelled. Ask ${who} for a new one.`;
    case "full":
      return "This group is full right now. Ask an admin to make room.";
    case "blocked":
      return "You can't join this group. Ask an admin if you think this is a mistake.";
    case "too_many": {
      const minutes = Math.max(1, Math.ceil((r.retryAfter ?? 60) / 60));
      return `Too many wrong codes. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`;
    }
    default:
      return "Something went wrong. Check your connection and try again.";
  }
}

/** Join with an invite: the link shows only cover, name, tagline and inviter (PRD 7.1, 9.2). */
export function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const search = useSearchParams();
  const by = search.get("by");
  const session = useSession();
  const router = useRouter();

  const [info, setInfo] = useState<InviteInfo | null | "missing">(null);
  // "I'm already a member" sends people here with the code they typed there.
  const [code, setCode] = useState(() => readCode(search.get("code") ?? "").code);
  const [confusable, setConfusable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [verified, setVerified] = useState<CheckResult | null>(null);

  useEffect(() => {
    const q = by ? `?by=${encodeURIComponent(by)}` : "";
    fetch(`/api/invite/${encodeURIComponent(token)}${q}`)
      .then(async (res) => (res.ok ? setInfo((await res.json()) as InviteInfo) : setInfo("missing")))
      .catch(() => setInfo("missing"));
  }, [token, by]);

  // Already a member on this device: straight to Group home.
  useEffect(() => {
    if (session.status !== "ready") return;
    supabase()
      .from("groups")
      .select("id")
      .eq("invite_token", token)
      .maybeSingle()
      .then(({ data }) => {
        if (data?.id) router.replace(`/g/${data.id}`);
      });
  }, [session.status, token, router]);

  if (info === null || session.status === "loading") return <Splash />;
  if (info === "missing") {
    return (
      <main className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
        <h1 className="font-display text-4xl uppercase">This invite link doesn&rsquo;t work</h1>
        <p className="text-muted">Ask your friend to send the group link again.</p>
        <Link className="link" href="/">
          Go to {APP_NAME}
        </Link>
      </main>
    );
  }

  const inviter = verified?.inviter ?? info.inviter;
  const cover = publicUrl("group-covers", info.cover_path);

  async function redeem(about: AboutYou | null) {
    setBusy(true);
    setMessage(null);
    try {
      const uid = await session.ensureSession();
      const avatarPath = about?.photo ? await uploadAvatar(about.photo, uid) : null;
      const res = await fetch("/api/join/redeem", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(await authHeaders()) },
        body: JSON.stringify({
          token,
          code,
          name: about?.name ?? null,
          avatarPath,
          avatarPreset: about && !about.photo ? about.preset : null,
        }),
      });
      const result = (await res.json()) as CheckResult & { group_id?: string };
      if ((result.status === "ok" || result.status === "already_member") && result.group_id) {
        await session.refresh();
        router.replace(`/g/${result.group_id}?welcome=1`);
        return;
      }
      if (session.status !== "ready") await supabase().auth.signOut({ scope: "local" });
      setVerified(null);
      setMessage(codeMessage(result, info === "missing" ? null : (info?.inviter ?? null)));
    } catch {
      setMessage("Something went wrong. Check your connection and try again.");
    }
    setBusy(false);
  }

  async function check() {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/join/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, code }),
      });
      const result = (await res.json()) as CheckResult;
      if (result.status === "ok") {
        setVerified(result);
        // This device already has a profile from another group: skip "about you".
        if (session.status === "ready") await redeem(null);
        else setBusy(false);
        return;
      }
      setMessage(codeMessage(result, info === "missing" ? null : (info?.inviter ?? null)));
    } catch {
      setMessage("Something went wrong. Check your connection and try again.");
    }
    setBusy(false);
  }

  return (
    <div className="flex flex-1 flex-col items-center px-3 py-4 sm:py-10">
    <main
      className="paper page relative flex w-full max-w-2xl flex-1 flex-col items-center gap-8 overflow-hidden px-6 py-8 sm:px-12"
      style={{ ["--paper" as string]: "var(--color-blush)" }}
    >
      <p className="font-display text-lg leading-none">{APP_NAME}</p>
      <Sparkle className="absolute left-10 top-24 size-5 text-white" />
      <Sparkle className="absolute right-14 top-40 size-7 text-white" />
      <Sparkle className="absolute left-20 top-72 size-4 text-white/80" />

      <BookObject
        title={info.name}
        subtitle={info.tagline}
        coverUrl={cover}
        open={!!verified}
        size={230}
        inside={
          <div className="flex h-full flex-col justify-center gap-2 text-center font-serif">
            <span className="text-sm italic opacity-70">To:</span>
            <span className="text-2xl">{verified?.made_for ?? "you"}</span>
            <span className="text-sm italic opacity-70">from {inviter ?? "a friend"}</span>
          </div>
        }
      />

      {!verified ? (
        <section className="flex w-full max-w-sm flex-col items-center gap-5 text-center">
          <div className="flex flex-col gap-1">
            <Note tilt={-3} className="flex items-center justify-center gap-1 text-2xl">
              {inviter ? `${inviter} invited you to` : "You're invited to"}
              <Arrow dir="down-right" className="w-9 text-marker" />
            </Note>
            <h1 className="font-display text-5xl uppercase leading-[0.92] [text-wrap:balance]">{info.name}</h1>
            {info.tagline ? <p className="font-serif text-xl italic text-muted">{info.tagline}</p> : null}
          </div>
          <form
            className="flex w-full flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (code.length === CODE_LENGTH) check();
            }}
          >
            <label htmlFor="code" className="label">
              Your personal code
            </label>
            <input
              id="code"
              inputMode="text"
              autoCapitalize="characters"
              autoComplete="one-time-code"
              spellCheck={false}
              value={code}
              onChange={(e) => {
                const raw = e.target.value;
                const r = readCode(readInviteMessageCode(raw) ?? raw);
                setCode(r.code);
                setConfusable(r.confusable);
                setMessage(null);
              }}
              aria-describedby={message ? "code-msg code-help" : "code-help"}
              className="tap rounded-2xl border-2 border-text bg-raised px-4 py-3 text-center font-heavy text-2xl tracking-[0.4em] text-text shadow-[3px_3px_0_rgb(0_0_0/0.25)] focus:outline-none"
            />
            <div id="code-help" className="flex flex-col gap-1 text-sm text-muted">
              {codeProgress(code.length, CODE_LENGTH) ? <p>{codeProgress(code.length, CODE_LENGTH)}</p> : null}
              {confusable ? (
                <p>Codes never use the letters O or I or the numbers 0 or 1, so those were left out.</p>
              ) : null}
              {code.length === MEMBER_CODE_LENGTH ? (
                <p>
                  That looks like a device or recovery code. Those go in{" "}
                  <Link href="/device" className="link">
                    I&rsquo;m already a member
                  </Link>
                  .
                </p>
              ) : null}
            </div>
            {message ? (
              <p id="code-msg" role="alert" className="text-sm text-danger">
                {message}
              </p>
            ) : null}
            <Button type="submit" variant="primary" busy={busy} disabled={code.length !== CODE_LENGTH}>
              Continue
            </Button>
          </form>
          <p className="text-sm text-muted">The code is in the message your friend sent with this link.</p>
        </section>
      ) : session.status === "ready" ? (
        <div className="flex flex-col items-center gap-3">
          <Splash label="Joining" />
          {message ? <Notice tone="danger">{message}</Notice> : null}
        </div>
      ) : (
        <section className="flex w-full max-w-sm flex-col gap-5">
          <h1 className="font-display text-4xl uppercase">About you</h1>
          <AboutYouForm submitLabel="Join" busy={busy} error={message} onSubmit={(about) => redeem(about)} />
        </section>
      )}
    </main>
    </div>
  );
}
