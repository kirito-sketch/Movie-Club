"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase/browser";
import { useSession } from "@/components/session/session-provider";
import { Avatar } from "@/components/avatar/avatar";
import { Button, Notice, Panel } from "@/components/ui";
import { Arrow, Note } from "@/components/ui/hand";
import { useReadyGroup, type Role } from "./group-context";
import { InviteCodes } from "./invite-codes";

type MemberRow = {
  role: Role;
  status: "active" | "left" | "removed";
  joined_at: string;
  profile: { id: string; display_name: string; avatar_path: string | null; avatar_preset: string | null };
};

type RecoveryRow = {
  id: string;
  needs_approval: boolean;
  approved_at: string | null;
  used_at: string | null;
  expires_at: string;
  created_at: string;
  issued_by: string | null;
  target: { display_name: string } | null;
  issuer: { display_name: string } | null;
  approver: { display_name: string } | null;
};

type BlockRow = { profile: { id: string; display_name: string } | null; created_at: string };

const ROLE_LABEL: Record<Role, string> = { owner: "Owner", admin: "Admin", member: "Member" };

const ERRORS: Record<string, string> = {
  cannot_remove: "Admins can't remove the owner or other admins.",
  not_owner: "Only the owner can do that.",
  not_admin: "Only admins can do that.",
  needs_second_admin: "A different admin has to approve this code.",
};

function recoveryStatus(r: RecoveryRow) {
  if (r.used_at) return "Used";
  if (new Date(r.expires_at).getTime() <= Date.now()) return "Expired";
  if (r.needs_approval && !r.approved_at) return "Waiting for a second admin";
  return "Ready";
}

/** Scrolls itself into view once, when it first appears. */
function ScrollHere() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, []);
  return <span ref={ref} aria-hidden />;
}

/** Members, personal codes, recovery codes and the block list (PRD 7.17, 8.2, 7.2). */
export function MembersPage() {
  const { group, role, refresh } = useReadyGroup();
  const session = useSession();
  const router = useRouter();
  const me = session.status === "ready" ? session.profile.id : "";
  const isAdmin = role === "owner" || role === "admin";
  const isOwner = role === "owner";

  const [members, setMembers] = useState<MemberRow[]>([]);
  const [recovery, setRecovery] = useState<RecoveryRow[]>([]);
  const [blocks, setBlocks] = useState<BlockRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [newCode, setNewCode] = useState<{ name: string; code: string; needsApproval: boolean } | null>(null);
  const [nextOwner, setNextOwner] = useState<string>("");

  const fetchAll = useCallback(async () => {
    const db = supabase();
    const { data } = await db
      .from("memberships")
      .select("role, status, joined_at, profile:profiles!memberships_profile_id_fkey(id, display_name, avatar_path, avatar_preset)")
      .eq("group_id", group.id)
      .order("joined_at");
    const result = {
      members: ((data ?? []) as unknown as MemberRow[]).filter((m) => m.profile),
      recovery: [] as RecoveryRow[],
      blocks: [] as BlockRow[],
    };
    if (isAdmin) {
      const [rc, bl] = await Promise.all([
        db
          .from("recovery_codes")
          .select(
            "id, needs_approval, approved_at, used_at, expires_at, created_at, issued_by, target:profiles!recovery_codes_profile_id_fkey(display_name), issuer:profiles!recovery_codes_issued_by_fkey(display_name), approver:profiles!recovery_codes_approved_by_fkey(display_name)",
          )
          .eq("group_id", group.id)
          .order("created_at", { ascending: false }),
        db
          .from("blocks")
          .select("created_at, profile:profiles!blocks_profile_id_fkey(id, display_name)")
          .eq("group_id", group.id),
      ]);
      result.recovery = (rc.data ?? []) as unknown as RecoveryRow[];
      result.blocks = (bl.data ?? []) as unknown as BlockRow[];
    }
    return result;
  }, [group.id, isAdmin]);

  const apply = useCallback((r: Awaited<ReturnType<typeof fetchAll>>) => {
    setMembers(r.members);
    setRecovery(r.recovery);
    setBlocks(r.blocks);
  }, []);

  const load = useCallback(async () => apply(await fetchAll()), [apply, fetchAll]);

  useEffect(() => {
    let alive = true;
    fetchAll().then((r) => alive && apply(r));
    return () => {
      alive = false;
    };
  }, [fetchAll, apply]);

  async function run(fn: string, args: Record<string, unknown>, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return null;
    setError(null);
    const { data, error: err } = await supabase().rpc(fn, args);
    if (err) {
      setError(ERRORS[err.message] ?? "That didn't work. Try again.");
      return null;
    }
    await load();
    await refresh();
    return data ?? true;
  }

  const active = members.filter((m) => m.status === "active");
  const former = members.filter((m) => m.status !== "active");

  return (
    <main className="flex flex-col gap-12 px-6 py-8 sm:px-10 lg:py-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="relative">
          <h1 className="font-display text-[clamp(3.4rem,10vw,6.5rem)] uppercase leading-[0.86]">Members</h1>
          <Note tilt={-3} className="mt-1 flex items-center gap-1 text-2xl sm:absolute sm:-right-4 sm:top-2 sm:mt-0 sm:translate-x-full sm:whitespace-nowrap">
            <span className="sm:hidden"><Arrow dir="up" className="w-8" /></span>
            <span className="hidden sm:inline"><Arrow dir="left" className="w-10" /></span>
            {active.length} of you{group.member_cap ? `, room for ${group.member_cap}` : ""}
          </Note>
        </div>
        {isAdmin ? (
          <Link href={`/g/${group.id}/settings`} className="btn btn-sm">
            Group settings
          </Link>
        ) : null}
      </header>

      {error ? <Notice tone="danger">{error}</Notice> : null}

      <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {active.map((m, i) => {
          const self = m.profile.id === me;
          const canRemove = isAdmin && !self && m.role !== "owner" && (m.role === "member" || isOwner);
          return (
            <li
              key={m.profile.id}
              className="flex flex-col gap-4 rounded-2xl border-[2.5px] border-[#1b1514] bg-raised p-5 shadow-[5px_5px_0_#1b1514]"
              style={{ transform: `rotate(${[-0.8, 0.6, -0.4, 0.9][i % 4]}deg)` }}
            >
              <div className="flex items-center gap-4">
                <Avatar
                  name={m.profile.display_name}
                  path={m.profile.avatar_path}
                  preset={m.profile.avatar_preset}
                  size={64}
                  className="border-[2.5px] border-[#1b1514]"
                />
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="truncate text-2xl font-extrabold leading-tight tracking-tight">
                    {m.profile.display_name}
                    {self ? <span className="note ml-2 text-xl">that&rsquo;s you!</span> : null}
                  </span>
                  <span className="flex flex-wrap items-center gap-2 text-sm text-muted">
                    {m.role !== "member" ? (
                      <span className="rounded-md bg-[#1b1514] px-2 py-0.5 font-heavy text-[0.65rem] uppercase tracking-wider text-chalk">
                        {ROLE_LABEL[m.role]}
                      </span>
                    ) : null}
                    joined {new Date(m.joined_at).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}
                  </span>
                </div>
              </div>
              {!self && isAdmin ? (
                <div className="flex flex-wrap items-center gap-2 border-t-2 border-dashed border-line pt-4">
                  <Button
                    className="btn-sm"
                    onClick={async () => {
                      const r = (await run("create_recovery_code", { p_group: group.id, p_profile: m.profile.id })) as
                        | { code: string; needs_approval: boolean }
                        | null;
                      if (r) setNewCode({ name: m.profile.display_name, code: r.code, needsApproval: r.needs_approval });
                    }}
                  >
                    Recovery code
                  </Button>
                  {isOwner && m.role !== "owner" ? (
                    <Button
                      className="btn-sm"
                      onClick={() =>
                        run("set_member_role", {
                          p_group: group.id,
                          p_profile: m.profile.id,
                          p_role: m.role === "admin" ? "member" : "admin",
                        })
                      }
                    >
                      {m.role === "admin" ? "Make member" : "Make admin"}
                    </Button>
                  ) : null}
                  {isOwner && m.role !== "owner" ? (
                    <Button
                      variant="ghost"
                      onClick={() =>
                        run(
                          "transfer_ownership",
                          { p_group: group.id, p_profile: m.profile.id },
                          `Make ${m.profile.display_name} the owner? You will become an admin.`,
                        )
                      }
                    >
                      Make owner
                    </Button>
                  ) : null}
                  {canRemove ? (
                    <Button
                      variant="danger"
                      className="btn-sm"
                      onClick={() =>
                        run(
                          "remove_member",
                          { p_group: group.id, p_profile: m.profile.id },
                          `Remove ${m.profile.display_name}? They lose access now and can't rejoin until an admin unblocks them.`,
                        )
                      }
                    >
                      Remove
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>

      {newCode ? (
        <Panel className="flex scroll-mt-20 flex-col gap-2 border-[2.5px] border-[#1b1514] bg-sun shadow-[5px_5px_0_#1b1514]">
          {/* The button that made it may be far up the list: bring the code into view. */}
          <ScrollHere key={newCode.code} />
          <p className="label text-text">Recovery code for {newCode.name}</p>
          <p className="font-mono text-3xl tracking-[0.3em]">{newCode.code}</p>
          <p className="text-sm text-muted">
            Shown once. {newCode.name} enters it on their new device under &ldquo;I&rsquo;m already a member&rdquo;. It
            works for 24 hours.
            {newCode.needsApproval ? " In groups of 9 or more, a second admin must approve it first." : ""}
          </p>
          <div>
            <Button onClick={() => setNewCode(null)}>Done</Button>
          </div>
        </Panel>
      ) : null}

      {isAdmin || group.member_invites ? (
        <section className="flex flex-col gap-4">
          <h2 className="font-display text-3xl uppercase leading-none">Personal codes</h2>
          <InviteCodes
            groupId={group.id}
            groupName={group.name}
            inviteToken={group.invite_token}
            myProfileId={me}
            canCreate={isAdmin || group.member_invites}
          />
        </section>
      ) : null}

      {isAdmin && recovery.length > 0 ? (
        <section className="flex flex-col gap-4">
          <h2 className="font-display text-3xl uppercase leading-none">Recovery codes</h2>
          <p className="text-sm text-muted">Every recovery is logged with who issued it.</p>
          <ul className="flex flex-col divide-y-2 divide-dashed divide-line rounded-2xl border-[2.5px] border-[#1b1514] bg-raised">
            {recovery.map((r) => {
              const status = recoveryStatus(r);
              return (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
                  <span>
                    For <strong className="font-medium">{r.target?.display_name}</strong>, issued by{" "}
                    {r.issuer?.display_name ?? "a former member"},{" "}
                    {new Date(r.created_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
                    {r.approver ? `, approved by ${r.approver.display_name}` : ""}
                  </span>
                  <span className="flex items-center gap-3">
                    <span className="label">{status}</span>
                    {status === "Waiting for a second admin" && r.issued_by !== me ? (
                      <Button variant="primary" onClick={() => run("approve_recovery_code", { p_id: r.id })}>
                        Approve
                      </Button>
                    ) : null}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {isAdmin && blocks.length > 0 ? (
        <section className="flex flex-col gap-4">
          <h2 className="font-display text-3xl uppercase leading-none">Block list</h2>
          <ul className="flex flex-col divide-y-2 divide-dashed divide-line rounded-2xl border-[2.5px] border-[#1b1514] bg-raised">
            {blocks.map((b) =>
              b.profile ? (
                <li key={b.profile.id} className="flex items-center justify-between gap-3 p-4">
                  <span>{b.profile.display_name}</span>
                  <Button onClick={() => run("unblock_member", { p_group: group.id, p_profile: b.profile!.id })}>Unblock</Button>
                </li>
              ) : null,
            )}
          </ul>
        </section>
      ) : null}

      {former.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="font-display text-2xl uppercase leading-none">Former members</h2>
          <ul className="flex flex-wrap gap-4 text-sm text-muted">
            {former.map((m) => (
              <li key={m.profile.id}>
                {m.profile.display_name} ({m.status === "left" ? "left the group" : "removed"})
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="flex max-w-2xl flex-col gap-4 rounded-3xl border-[2.5px] border-dashed border-text/50 p-6">
        <h2 className="font-display text-3xl uppercase leading-none">Leaving?</h2>
        {isOwner && active.length > 1 ? (
          <label className="flex flex-col gap-1.5 text-sm text-muted">
            Who takes over as owner?
            <select
              value={nextOwner}
              onChange={(e) => setNextOwner(e.target.value)}
              className="tap max-w-xs rounded-xl border-[2.5px] border-[#1b1514] bg-raised px-3 font-semibold text-[#1b1514]"
            >
              <option value="">Longest-serving admin, then member</option>
              {active
                .filter((m) => m.profile.id !== me)
                .map((m) => (
                  <option key={m.profile.id} value={m.profile.id}>
                    {m.profile.display_name}
                  </option>
                ))}
            </select>
          </label>
        ) : null}
        <p className="max-w-prose text-lg leading-snug">
          Your star ratings stay yours. Your thoughts and posts stay in the group under your name, marked &ldquo;left the
          group&rdquo;.
        </p>
        <div>
          <Button
            variant="danger"
            onClick={async () => {
              const ok = await run(
                "leave_group",
                { p_group: group.id, p_next_owner: nextOwner || null },
                active.length === 1
                  ? `Leave ${group.name}? You're the only member, so the group will be deleted.`
                  : `Leave ${group.name}?`,
              );
              if (ok) router.replace("/");
            }}
          >
            Leave group
          </Button>
        </div>
      </section>
    </main>
  );
}
