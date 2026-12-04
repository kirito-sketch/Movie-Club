"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { supabase } from "@/lib/supabase/browser";
import { useSession } from "@/components/session/session-provider";

export type Group = {
  id: string;
  name: string;
  tagline: string | null;
  cover_path: string | null;
  timezone: string;
  invite_token: string;
  size_preset: "small" | "medium" | "large";
  pick_mode: string;
  vote_mode: string;
  reveal_rule: string;
  member_invites: boolean;
  code_expiry_hours: number;
  member_cap: number | null;
  allow_rewatches: boolean;
  paused: boolean;
  week_start_dow: number;
  week_start_time: string;
  picks_close_dow: number;
  picks_close_time: string;
  vote_close_dow: number;
  vote_close_time: string;
  reveal_dow: number;
  reveal_time: string;
  created_at: string;
};

export type Role = "owner" | "admin" | "member";

type GroupState =
  | { status: "loading" }
  | { status: "no_access" }
  | { status: "ready"; group: Group; role: Role; refresh: () => Promise<void> };

const GroupContext = createContext<GroupState>({ status: "loading" });

/** Times come back as HH:MM:SS; the UI works in HH:MM. */
function trimTimes(g: Group): Group {
  const t = (v: string) => v.slice(0, 5);
  return {
    ...g,
    week_start_time: t(g.week_start_time),
    picks_close_time: t(g.picks_close_time),
    vote_close_time: t(g.vote_close_time),
    reveal_time: t(g.reveal_time),
  };
}

type Loaded = { groupId: string; group: Group; role: Role } | { groupId: string; none: true };

export function GroupProvider({ groupId, children }: { groupId: string; children: ReactNode }) {
  const session = useSession();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const profileId = session.status === "ready" ? session.profile.id : null;

  const fetchGroup = useCallback(async (): Promise<Loaded> => {
    const db = supabase();
    // RLS returns the group only to active members: anything else is "no access" (PRD 7.19).
    const [{ data: group }, { data: membership }] = await Promise.all([
      db.from("groups").select("*").eq("id", groupId).maybeSingle(),
      db
        .from("memberships")
        .select("role")
        .eq("group_id", groupId)
        .eq("profile_id", profileId ?? "")
        .eq("status", "active")
        .maybeSingle(),
    ]);
    if (!group || !membership) return { groupId, none: true };
    return { groupId, group: trimTimes(group as Group), role: membership.role as Role };
  }, [groupId, profileId]);

  const refresh = useCallback(async () => {
    setLoaded(await fetchGroup());
  }, [fetchGroup]);

  useEffect(() => {
    if (!profileId) return;
    let alive = true;
    fetchGroup().then((r) => alive && setLoaded(r));
    return () => {
      alive = false;
    };
  }, [fetchGroup, profileId]);

  const state: GroupState = useMemo(() => {
    if (session.status === "signed_out" || session.status === "no_profile") return { status: "no_access" };
    if (!loaded || loaded.groupId !== groupId) return { status: "loading" };
    if ("none" in loaded) return { status: "no_access" };
    return { status: "ready", group: loaded.group, role: loaded.role, refresh };
  }, [session.status, loaded, groupId, refresh]);

  return <GroupContext value={state}>{children}</GroupContext>;
}

export function useGroup() {
  return useContext(GroupContext);
}

/** For pages under the group shell, which renders only when the group is ready. */
export function useReadyGroup() {
  const state = useContext(GroupContext);
  if (state.status !== "ready") throw new Error("Group is not ready");
  return state;
}
