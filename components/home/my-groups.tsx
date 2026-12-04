"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { APP_NAME } from "@/lib/config";
import { publicUrl, supabase } from "@/lib/supabase/browser";
import { useSession } from "@/components/session/session-provider";
import { Avatar } from "@/components/avatar/avatar";
import { BookObject } from "@/components/ui/book-object";
import { ButtonLink, Notice, Screen, Splash } from "@/components/ui";

type GroupCard = {
  role: "owner" | "admin" | "member";
  joined_at: string;
  group: { id: string; name: string; tagline: string | null; cover_path: string | null };
};

function Wordmark() {
  return <p className="label text-center text-text">{APP_NAME}</p>;
}

/** First visit on this device: start a group, or come back with a device code (PRD 7.19, 7.2). */
function Welcome() {
  return (
    <main className="flex flex-1 flex-col items-center justify-between gap-10 px-5 py-8">
      <Wordmark />
      <BookObject title={APP_NAME} subtitle="Every film is a book" size={220} />
      <div className="flex w-full max-w-sm flex-col items-center gap-5 text-center">
        <h1 className="font-serif text-3xl [text-wrap:balance]">Start a group with your film friends</h1>
        <p className="font-serif text-lg italic text-muted">
          Pick a film each week, rate it in secret, then talk about it properly.
        </p>
        <div className="flex w-full flex-col gap-3">
          <ButtonLink href="/start" variant="primary">
            Create group
          </ButtonLink>
          <ButtonLink href="/device">I&rsquo;m already a member</ButtonLink>
        </div>
        <p className="text-sm text-muted">Got an invite? Open the link your friend sent you.</p>
      </div>
      <footer className="flex gap-6 text-xs text-faint">
        <Link href="/about" className="hover:text-text">
          About and credits
        </Link>
      </footer>
    </main>
  );
}

function MyGroups({
  profileId,
  profileName,
  avatarPath,
  avatarPreset,
}: {
  profileId: string;
  profileName: string;
  avatarPath: string | null;
  avatarPreset: string | null;
}) {
  const [groups, setGroups] = useState<GroupCard[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase()
      .from("memberships")
      .select("role, joined_at, group:groups(id, name, tagline, cover_path)")
      .eq("profile_id", profileId)
      .eq("status", "active")
      .order("joined_at", { ascending: false })
      .then(({ data, error: err }) => {
        if (err) setError("Could not load your groups.");
        else setGroups((data as unknown as GroupCard[]).filter((g) => g.group));
      });
  }, [profileId]);

  return (
    <Screen wide>
      <header className="flex items-center justify-between">
        <Wordmark />
        <Link href="/profile" className="flex items-center gap-2 text-sm text-muted hover:text-text">
          <Avatar name={profileName} path={avatarPath} preset={avatarPreset} size={36} />
          <span className="hidden sm:inline">{profileName}</span>
        </Link>
      </header>
      <h1 className="font-serif text-4xl">My groups</h1>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {groups === null && !error ? <Splash /> : null}
      {groups && groups.length === 0 ? (
        <div className="flex flex-col items-start gap-4">
          <p className="font-serif text-xl">Start a group with your film friends</p>
          <p className="text-muted">Or open the invite link a friend sent you, and enter your code.</p>
          <ButtonLink href="/groups/new" variant="primary">
            Create group
          </ButtonLink>
        </div>
      ) : null}
      {groups && groups.length > 0 ? (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {groups.map(({ group, role }) => {
            const cover = publicUrl("group-covers", group.cover_path);
            return (
              <li key={group.id}>
                <Link
                  href={`/g/${group.id}`}
                  className="group relative flex aspect-[16/10] flex-col justify-end overflow-hidden rounded-[var(--radius-frame)] border border-line bg-surface p-4"
                >
                  {cover ? (
                    // eslint-disable-next-line @next/next/no-img-element -- group cover from Storage
                    <img
                      src={cover}
                      alt=""
                      className="absolute inset-0 size-full object-cover opacity-70 transition duration-500 group-hover:scale-105"
                    />
                  ) : null}
                  <span className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent" />
                  <span className="relative flex flex-col gap-1">
                    <span className="font-serif text-2xl">{group.name}</span>
                    {group.tagline ? <span className="text-sm text-muted">{group.tagline}</span> : null}
                    {role !== "member" ? <span className="label">{role}</span> : null}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : null}
      {groups && groups.length > 0 ? (
        <div className="flex flex-wrap gap-3">
          <ButtonLink href="/groups/new">Create group</ButtonLink>
        </div>
      ) : null}
    </Screen>
  );
}

export function HomeScreen() {
  const session = useSession();
  if (session.status === "loading") return <Splash />;
  if (session.status !== "ready") return <Welcome />;
  return (
    <MyGroups
      profileId={session.profile.id}
      profileName={session.profile.display_name}
      avatarPath={session.profile.avatar_path}
      avatarPreset={session.profile.avatar_preset}
    />
  );
}
