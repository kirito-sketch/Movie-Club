"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { APP_NAME } from "@/lib/config";
import { publicUrl, supabase } from "@/lib/supabase/browser";
import { useSession } from "@/components/session/session-provider";
import { Avatar } from "@/components/avatar/avatar";
import { BookObject } from "@/components/ui/book-object";
import { ButtonLink, Notice, Screen, Splash } from "@/components/ui";
import { Arrow, Note, Scribble, Sparkle } from "@/components/ui/hand";
import { HowItWorks, WaysIn } from "./how-it-works";

/** Each group gets its own cover colour, picked from its id so it never changes. */
const COVER_COLOURS = ["var(--color-lime)", "var(--color-sun)", "var(--color-blush)", "var(--color-teal)", "var(--color-tomato)"];
function coverColour(id: string) {
  let n = 0;
  for (const c of id) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  return COVER_COLOURS[n % COVER_COLOURS.length];
}

type GroupCard = {
  role: "owner" | "admin" | "member";
  joined_at: string;
  group: { id: string; name: string; tagline: string | null; cover_path: string | null };
};

function Wordmark() {
  return <p className="font-display text-xl leading-none text-text">{APP_NAME}</p>;
}

/** First visit on this device: start a group, or come back with a device code (PRD 7.19, 7.2).
 *  Built like a magazine cover: marker lettering on a lime page with a red note in the margin. */
function Welcome() {
  return (
    <div className="flex flex-1 flex-col items-center px-3 py-4 sm:py-10">
      <main
        className="paper page relative flex w-full max-w-3xl flex-1 flex-col gap-8 overflow-hidden px-6 pb-10 pt-12 sm:px-12 sm:pt-16"
        style={{ ["--paper" as string]: "var(--color-lime)" }}
      >
        <div className="relative">
          <Note tilt={-4} className="mb-2 flex items-center gap-1 text-2xl sm:absolute sm:-top-8 sm:left-[44%] sm:mb-0 sm:text-3xl">
            <Arrow dir="down-left" className="w-10 text-marker" />
            for you and your film friends
          </Note>
          <h1 className="font-display text-[clamp(3.6rem,15vw,8.5rem)] uppercase leading-[0.86] tracking-tight">
            Movie
            <br />
            Club
          </h1>
        </div>
        <div className="grid gap-8 sm:grid-cols-[1fr_auto] sm:items-end">
          <p className="max-w-md font-serif text-[clamp(1.5rem,4.4vw,2.3rem)] leading-[1.08] [text-wrap:balance]">
            Take turns to choose a film each week, watch it, rate it, then talk about it properly.
          </p>
          <div className="-rotate-3 self-center justify-self-center">
            <BookObject title="Every film is a book" size={150} />
          </div>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <ButtonLink href="/start" variant="primary" className="sm:px-8">
            Create group
          </ButtonLink>
          <ButtonLink href="/device" variant="secondary">
            I&rsquo;m already a member
          </ButtonLink>
        </div>
        <div className="flex flex-col gap-1">
          <Note tilt={-1} className="text-2xl">Got an invite? Open the link your friend sent you.</Note>
          <Scribble className="w-56 text-marker" />
        </div>
        <a href="#how" className="link self-start font-bold">
          How it works
        </a>
        <Sparkle className="absolute right-8 top-10 size-6 text-[#1b1514]/50" />
        <Sparkle className="absolute right-24 top-24 size-4 text-[#1b1514]/40" />
      </main>

      {/* The second page: what happens, step by step, and which button is yours. */}
      <section
        id="how"
        aria-labelledby="how-title"
        className="paper page relative mt-4 flex w-full max-w-3xl flex-col gap-8 px-6 pb-10 pt-10 sm:px-12"
        style={{ ["--paper" as string]: "var(--color-cream)" }}
      >
        <div className="flex flex-col gap-1">
          <h2 id="how-title" className="font-display text-5xl uppercase leading-none">
            How it works
          </h2>
          <Scribble className="w-52 text-marker" />
        </div>
        <HowItWorks />
        <div className="flex flex-col gap-4 border-t-2 border-dashed border-text/40 pt-6">
          <h2 className="font-display text-3xl uppercase leading-none">Which button is yours?</h2>
          <WaysIn />
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <ButtonLink href="/start" variant="primary">
            Create group
          </ButtonLink>
          <ButtonLink href="/device">I&rsquo;m already a member</ButtonLink>
        </div>
        <footer className="flex gap-6 text-sm text-muted">
          <Link href="/about" className="link">
            About and credits
          </Link>
        </footer>
      </section>
    </div>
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
      <div className="flex flex-col gap-1">
        <h1 className="font-display text-6xl uppercase leading-none">My groups</h1>
        <Scribble className="w-60 text-marker" />
      </div>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {groups === null && !error ? <Splash /> : null}
      {groups && groups.length === 0 ? (
        <div className="flex flex-col items-start gap-6">
          <div className="flex flex-col gap-2">
            <p className="text-2xl font-extrabold">You&rsquo;re not in a group yet</p>
            <p className="text-muted">
              Start one for you and your film friends, or open the invite link a friend sent you and type the code from
              their message.
            </p>
          </div>
          <ButtonLink href="/groups/new" variant="primary">
            Create group
          </ButtonLink>
          <h2 className="font-display text-3xl uppercase leading-none">How it works</h2>
          <HowItWorks className="w-full lg:grid-cols-3" />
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
                  className="paper page group relative flex aspect-[16/10] flex-col justify-end overflow-hidden p-5 transition hover:-translate-y-1 hover:rotate-[-1deg]"
                  style={{ ["--paper" as string]: coverColour(group.id), borderRadius: 20 }}
                >
                  {cover ? (
                    // eslint-disable-next-line @next/next/no-img-element -- group cover from Storage
                    <img
                      src={cover}
                      alt=""
                      className="absolute inset-0 size-full object-cover opacity-70 transition duration-500 group-hover:scale-105"
                    />
                  ) : null}
                  {cover ? <span className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" /> : null}
                  <span className={`relative flex flex-col gap-1 ${cover ? "text-chalk" : ""}`}>
                    <span className="font-display text-3xl uppercase leading-[0.95]">{group.name}</span>
                    {group.tagline ? <span className="note text-xl" style={cover ? { color: "inherit" } : undefined}>{group.tagline}</span> : null}
                    {role !== "member" ? <span className="label" style={cover ? { color: "inherit" } : undefined}>{role}</span> : null}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : null}
      {groups && groups.length > 0 ? (
        <div className="flex flex-wrap items-center gap-5">
          <ButtonLink href="/groups/new">Create group</ButtonLink>
          <Link href="/how" className="link text-sm">
            How it works
          </Link>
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
