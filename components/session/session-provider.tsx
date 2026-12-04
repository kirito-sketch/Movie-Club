"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { supabase } from "@/lib/supabase/browser";

export type Profile = {
  id: string;
  display_name: string;
  avatar_path: string | null;
  avatar_preset: string | null;
  country: string;
};

type SessionState =
  | { status: "loading" }
  | { status: "signed_out" } // no session on this device
  | { status: "no_profile"; authUid: string } // session exists but is not linked to a person
  | { status: "ready"; authUid: string; profile: Profile };

type SessionContextValue = SessionState & {
  refresh: () => Promise<void>;
  /** Creates the anonymous session. Call only after a code has been checked (PRD 8.1). */
  ensureSession: () => Promise<string>;
};

const SessionContext = createContext<SessionContextValue | null>(null);

async function loadState(): Promise<SessionState> {
  const db = supabase();
  const { data } = await db.auth.getSession();
  const uid = data.session?.user.id;
  if (!uid) return { status: "signed_out" };
  const { data: row, error } = await db
    .from("profile_sessions")
    .select("profile:profiles(id, display_name, avatar_path, avatar_preset, country)")
    .eq("auth_uid", uid)
    .maybeSingle();
  if (error) throw error;
  const profile = (row?.profile ?? null) as Profile | null;
  return profile ? { status: "ready", authUid: uid, profile } : { status: "no_profile", authUid: uid };
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>({ status: "loading" });

  const refresh = useCallback(async () => {
    setState(await loadState());
  }, []);

  useEffect(() => {
    let alive = true;
    loadState().then((s) => alive && setState(s)).catch(() => alive && setState({ status: "signed_out" }));
    const { data: sub } = supabase().auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") setState({ status: "signed_out" });
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const ensureSession = useCallback(async () => {
    const db = supabase();
    const { data } = await db.auth.getSession();
    if (data.session) return data.session.user.id;
    const { data: created, error } = await db.auth.signInAnonymously();
    if (error || !created.user) throw error ?? new Error("Could not start a session");
    return created.user.id;
  }, []);

  const value = useMemo(() => ({ ...state, refresh, ensureSession }), [state, refresh, ensureSession]);
  return <SessionContext value={value}>{children}</SessionContext>;
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession must be used inside SessionProvider");
  return ctx;
}
