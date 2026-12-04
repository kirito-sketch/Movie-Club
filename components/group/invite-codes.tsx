"use client";

import { useCallback, useEffect, useState } from "react";
import { inviteLink, inviteMessage } from "@/lib/invite-message";
import { supabase } from "@/lib/supabase/browser";
import { Button, Field, Notice } from "@/components/ui";

type InviteRow = {
  id: string;
  code: string;
  made_for: string;
  status: "waiting" | "used" | "revoked";
  expires_at: string;
  created_at: string;
  creator: { display_name: string } | null;
  user: { display_name: string } | null;
};

type Shown = InviteRow & { shown: "waiting" | "used" | "expired" | "revoked" };

const STATUS_TEXT: Record<Shown["shown"], string> = {
  waiting: "Waiting",
  used: "Used",
  expired: "Expired",
  revoked: "Revoked",
};

const ERRORS: Record<string, string> = {
  group_full: "The group is full. Raise the member cap in Settings to invite more people.",
  not_allowed: "Only admins can make codes in this group.",
};

export function InviteCodes({
  groupId,
  groupName,
  inviteToken,
  myProfileId,
  canCreate,
  showList = true,
}: {
  groupId: string;
  groupName: string;
  inviteToken: string;
  myProfileId: string;
  canCreate: boolean;
  showList?: boolean;
}) {
  const [rows, setRows] = useState<Shown[] | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [fresh, setFresh] = useState<string | null>(null);

  const fetchRows = useCallback(async (): Promise<Shown[] | null> => {
    const { data, error: err } = await supabase()
      .from("invites")
      .select(
        "id, code, made_for, status, expires_at, created_at, creator:profiles!invites_created_by_fkey(display_name), user:profiles!invites_used_by_fkey(display_name)",
      )
      .eq("group_id", groupId)
      .order("created_at", { ascending: false });
    if (err) return null;
    const now = Date.now();
    return (data as unknown as InviteRow[]).map((r) => ({
      ...r,
      shown: r.status === "waiting" && new Date(r.expires_at).getTime() <= now ? "expired" : r.status,
    }));
  }, [groupId]);

  const load = useCallback(async () => {
    const r = await fetchRows();
    if (r) setRows(r);
    else setError("Could not load codes.");
  }, [fetchRows]);

  useEffect(() => {
    let alive = true;
    fetchRows().then((r) => {
      if (!alive) return;
      if (r) setRows(r);
      else setError("Could not load codes.");
    });
    return () => {
      alive = false;
    };
  }, [fetchRows]);

  async function make(forName: string) {
    setBusy(true);
    setError(null);
    const { data, error: err } = await supabase().rpc("create_invite", { p_group: groupId, p_made_for: forName });
    setBusy(false);
    if (err) return setError(ERRORS[err.message] ?? "Could not make a code. Try again.");
    setName("");
    setFresh((data as { id: string }).id);
    await load();
  }

  async function revoke(id: string) {
    const { error: err } = await supabase().rpc("revoke_invite", { p_invite: id });
    if (err) return setError("Could not revoke that code.");
    await load();
  }

  function messageFor(r: InviteRow) {
    return inviteMessage({
      groupName,
      link: inviteLink(inviteToken, myProfileId),
      code: r.code,
      expiresAt: r.expires_at,
    });
  }

  async function copy(r: InviteRow) {
    await navigator.clipboard.writeText(messageFor(r));
    setCopied(r.id);
    setTimeout(() => setCopied((c) => (c === r.id ? null : c)), 2000);
  }

  async function share(r: InviteRow) {
    const text = messageFor(r);
    if (navigator.share) {
      try {
        await navigator.share({ text });
        return;
      } catch {
        // cancelled: fall through to copy
      }
    }
    await copy(r);
  }

  return (
    <div className="flex flex-col gap-5">
      {canCreate ? (
        <form
          className="flex flex-col gap-3 sm:flex-row sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) make(name.trim());
          }}
        >
          <Field
            className="flex-1"
            label="Who is it for?"
            placeholder="Ravi"
            value={name}
            maxLength={40}
            onChange={(e) => setName(e.target.value)}
            hint="Each friend gets their own code. It works once."
          />
          <Button type="submit" variant="primary" busy={busy} disabled={!name.trim()}>
            Make a code
          </Button>
        </form>
      ) : null}
      {error ? <Notice tone="danger">{error}</Notice> : null}

      {showList && rows && rows.length > 0 ? (
        <ul className="flex flex-col divide-y divide-line rounded-xl border border-line bg-surface">
          {rows.map((r) => (
            <li key={r.id} className={`flex flex-col gap-3 p-4 ${fresh === r.id ? "bg-accent/5" : ""}`}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-serif text-lg">{r.made_for}</span>
                <span
                  className={`label ${r.shown === "waiting" ? "text-accent" : r.shown === "used" ? "text-ok" : ""}`}
                >
                  {STATUS_TEXT[r.shown]}
                  {r.shown === "used" && r.user ? ` by ${r.user.display_name}` : ""}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
                <span className="font-mono text-base tracking-[0.3em] text-text">{r.code}</span>
                <span>Made by {r.creator?.display_name ?? "a former member"}</span>
                {r.shown === "waiting" ? (
                  <span>Expires {new Date(r.expires_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</span>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-2">
                {r.shown === "waiting" ? (
                  <>
                    <Button variant="primary" onClick={() => share(r)}>
                      Share
                    </Button>
                    <Button onClick={() => copy(r)}>{copied === r.id ? "Copied" : "Copy message"}</Button>
                    <a
                      className="tap inline-flex items-center rounded-full border border-line px-5 text-sm hover:border-white/25"
                      href={`https://wa.me/?text=${encodeURIComponent(messageFor(r))}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      WhatsApp
                    </a>
                    <Button variant="ghost" onClick={() => revoke(r.id)}>
                      Revoke
                    </Button>
                  </>
                ) : r.shown !== "used" && canCreate ? (
                  <Button onClick={() => make(r.made_for)}>Make a new code</Button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      {showList && rows && rows.length === 0 ? <p className="text-sm text-muted">No codes yet.</p> : null}
    </div>
  );
}
