"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { use, useEffect, useRef, useState, type ReactNode } from "react";
import { APP_NAME } from "@/lib/config";
import { supabase } from "@/lib/supabase/browser";
import { useSession } from "@/components/session/session-provider";
import { Avatar } from "@/components/avatar/avatar";
import { ButtonLink, Splash } from "@/components/ui";
import { GroupProvider, useGroup } from "./group-context";

const TABS = [
  { href: "", label: "Home", icon: "M3 11l9-7 9 7v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z" },
  { href: "/wishlist", label: "Wishlist", icon: "M6 3h12v18l-6-4-6 4z" },
  { href: "/history", label: "History", icon: "M4 4h3v16H4zM9 4h3v16H9zM14.5 4.5l2.9-.8 4.1 15.5-2.9.8z" },
  { href: "/members", label: "Members", icon: "M9 11a4 4 0 100-8 4 4 0 000 8zm-7 9a7 7 0 0114 0M17 11a3 3 0 100-6M22 20a6 6 0 00-5-5.9" },
];

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
      <path d={d} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

function NoAccess() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
      <h1 className="font-serif text-3xl">You&rsquo;re not in this group</h1>
      <p className="max-w-sm text-muted">
        If you left or were removed, ask an admin for a new personal code. If this is a new device, use a device code
        from your other phone or laptop.
      </p>
      <div className="flex gap-3">
        <ButtonLink href="/">My groups</ButtonLink>
        <ButtonLink href="/device">I&rsquo;m already a member</ButtonLink>
      </div>
    </main>
  );
}

/** Group switcher: move between all groups you belong to (PRD 4). */
function GroupSwitcher({ currentId, currentName }: { currentId: string; currentName: string }) {
  const [open, setOpen] = useState(false);
  const [groups, setGroups] = useState<{ id: string; name: string }[]>([]);
  const ref = useRef<HTMLDivElement>(null);
  const session = useSession();
  const profileId = session.status === "ready" ? session.profile.id : null;

  useEffect(() => {
    if (!open || !profileId) return;
    supabase()
      .from("memberships")
      .select("group:groups(id, name)")
      .eq("profile_id", profileId)
      .eq("status", "active")
      .then(({ data }) =>
        setGroups(((data ?? []) as unknown as { group: { id: string; name: string } | null }[]).flatMap((r) => (r.group ? [r.group] : []))),
      );
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, [open, profileId]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="tap flex items-center gap-2 font-serif text-xl"
      >
        <span className="max-w-[60vw] truncate lg:max-w-[12rem]">{currentName}</span>
        <svg viewBox="0 0 24 24" className="size-4 text-muted" aria-hidden fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {open ? (
        <div role="menu" className="absolute left-0 top-full z-30 mt-2 w-64 rounded-xl border border-line bg-raised p-2 shadow-2xl">
          {groups.map((g) => (
            <Link
              key={g.id}
              role="menuitem"
              href={`/g/${g.id}`}
              onClick={() => setOpen(false)}
              className={`tap flex items-center rounded-lg px-3 text-sm hover:bg-white/5 ${g.id === currentId ? "text-accent" : ""}`}
            >
              {g.name}
            </Link>
          ))}
          <div className="my-1 border-t border-line" />
          <Link role="menuitem" href="/" className="tap flex items-center rounded-lg px-3 text-sm text-muted hover:bg-white/5">
            All groups
          </Link>
          <Link role="menuitem" href="/groups/new" className="tap flex items-center rounded-lg px-3 text-sm text-muted hover:bg-white/5">
            Create group
          </Link>
        </div>
      ) : null}
    </div>
  );
}

function Shell({ groupId, children }: { groupId: string; children: ReactNode }) {
  const state = useGroup();
  const session = useSession();
  const pathname = usePathname();
  if (state.status === "loading" || session.status === "loading") return <Splash />;
  if (state.status === "no_access" || session.status !== "ready") return <NoAccess />;

  const base = `/g/${groupId}`;
  const isActive = (href: string) =>
    href === ""
      ? pathname === base
      : pathname.startsWith(base + href) || (href === "/wishlist" && pathname.startsWith(base + "/t/"));

  return (
    <div className="flex min-h-full flex-1 lg:grid lg:grid-cols-[15rem_1fr]">
      {/* Desktop: left rail */}
      <aside className="sticky top-0 hidden h-dvh flex-col gap-8 border-r border-line px-5 py-6 lg:flex">
        <Link href="/" className="label text-text">
          {APP_NAME}
        </Link>
        <GroupSwitcher currentId={groupId} currentName={state.group.name} />
        <nav aria-label="Group" className="flex flex-col gap-1">
          {TABS.map((t) => (
            <Link
              key={t.label}
              href={base + t.href}
              aria-current={isActive(t.href) ? "page" : undefined}
              className={`tap flex items-center gap-3 rounded-lg px-3 text-sm transition ${
                isActive(t.href) ? "bg-white/5 text-text" : "text-muted hover:text-text"
              }`}
            >
              <Icon d={t.icon} />
              {t.label}
            </Link>
          ))}
        </nav>
        <Link href="/profile" className="mt-auto flex items-center gap-3 text-sm text-muted hover:text-text">
          <Avatar name={session.profile.display_name} path={session.profile.avatar_path} preset={session.profile.avatar_preset} size={32} />
          {session.profile.display_name}
        </Link>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col pb-20 lg:pb-0">
        {/* Mobile: top bar */}
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-line bg-ink/90 px-4 backdrop-blur lg:hidden">
          <GroupSwitcher currentId={groupId} currentName={state.group.name} />
          <Link href="/profile" aria-label="Profile">
            <Avatar name={session.profile.display_name} path={session.profile.avatar_path} preset={session.profile.avatar_preset} size={32} />
          </Link>
        </header>
        {children}
      </div>

      {/* Mobile: bottom bar */}
      <nav
        aria-label="Group"
        className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t border-line bg-ink/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
      >
        {TABS.map((t) => (
          <Link
            key={t.label}
            href={base + t.href}
            aria-current={isActive(t.href) ? "page" : undefined}
            className={`flex h-16 flex-col items-center justify-center gap-1 text-[0.7rem] ${
              isActive(t.href) ? "text-accent" : "text-muted"
            }`}
          >
            <Icon d={t.icon} />
            {t.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

export function GroupShell({ params, children }: { params: Promise<{ groupId: string }>; children: ReactNode }) {
  const { groupId } = use(params);
  return (
    <GroupProvider groupId={groupId}>
      <Shell groupId={groupId}>{children}</Shell>
    </GroupProvider>
  );
}
