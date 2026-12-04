"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/browser";
import { useSession } from "@/components/session/session-provider";
import { AboutYouForm, uploadAvatar, type AboutYou } from "@/components/avatar/about-you-form";
import { Screen, Splash } from "@/components/ui";

/** Someone without an invite: name and avatar, then Create group (PRD 7.19). */
export function StartScreen() {
  const session = useSession();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (session.status === "ready") router.replace("/groups/new");
  }, [session.status, router]);

  if (session.status === "loading" || session.status === "ready") return <Splash />;

  async function submit(about: AboutYou) {
    setBusy(true);
    setError(null);
    try {
      const uid = await session.ensureSession();
      const avatarPath = about.photo ? await uploadAvatar(about.photo, uid) : null;
      const { error: err } = await supabase().rpc("create_profile", {
        p_name: about.name,
        p_avatar_path: avatarPath,
        p_avatar_preset: about.photo ? null : about.preset,
      });
      if (err) throw err;
      await session.refresh();
      router.replace("/groups/new");
    } catch {
      setError("Something went wrong. Check your connection and try again.");
      setBusy(false);
    }
  }

  return (
    <Screen>
      <header className="flex flex-col gap-2">
        <p className="label">First, you</p>
        <h1 className="font-display text-5xl uppercase leading-[0.95] sm:text-6xl">About you</h1>
        <p className="text-muted">No sign-up. This device remembers you. Next, you name your group.</p>
      </header>
      <AboutYouForm submitLabel="Continue" busy={busy} error={error} onSubmit={submit} />
    </Screen>
  );
}
