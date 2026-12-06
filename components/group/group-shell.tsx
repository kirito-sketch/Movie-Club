"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { use, useEffect, useRef, useState, type ReactNode } from "react";
import { APP_NAME } from "@/lib/config";
import { supabase } from "@/lib/supabase/browser";
import { useSession } from "@/components/session/session-provider";
import { Avatar } from "@/components/avatar/avatar";
import { ButtonLink, Splash } from "@/components/ui";
import { Circled } from "@/components/ui/hand";
import { GroupProvider, useGroup } from "./group-context";

// Each part of the group has its own page colour (DESIGN.md).
const TABS = [
  { href: "", label: "Home", paper: "var(--color-lime)", icon: "M3 11l9-7 9 7v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z" },
  { href: "/wishlist", label: "Recommend", paper: "var(--color-sun)", icon: "M6 3h12v18l-6-4-6 4z" },
  { href: "/history", label: "History", paper: "var(--color-teal)", icon: "M4 4h3v16H4zM9 4h3v16H9zM14.5 4.5l2.9-.8 4.1 15.5-2.9.8z" },
  { href: "/members", label: "Members", paper: "var(--color-blush)", icon: "M9 11a4 4 0 100-8 4 4 0 000 8zm-7 9a7 7 0 0114 0M17 11a3 3 0 100-6M22 20a6 6 0 00-5-5.9" },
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
    <main
      className="paper page m-3 flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center sm:m-10"
      style={{ ["--paper" as string]: "var(--color-blush)" }}
    >
      <h1 className="font-display text-4xl uppercase">You&rsquo;re not in this group</h1>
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
        className="tap flex items-center gap-2 font-hand text-[1.7rem] font-semibold leading-none text-chalk"
      >
        <span className="max-w-[60vw] truncate lg:max-w-[12rem]">{currentName}</span>
        <svg viewBox="0 0 24 24" className="size-4 text-muted" aria-hidden fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {open ? (
        <div
          role="menu"
          className="paper page absolute left-0 top-full z-30 mt-2 w-64 p-2"
          style={{ ["--paper" as string]: "var(--color-cream)", borderRadius: 18 }}
        >
          {groups.map((g) => (
            <Link
              key={g.id}
              role="menuitem"
              href={`/g/${g.id}`}
              onClick={() => setOpen(false)}
              className={`tap flex items-center rounded-xl px-3 font-semibold hover:bg-black/5 ${g.id === currentId ? "underline decoration-marker decoration-2 underline-offset-4" : ""}`}
            >
              {g.name}
            </Link>
          ))}
          <div className="my-1 border-t border-line" />
          <Link role="menuitem" href="/" className="tap flex items-center rounded-xl px-3 text-muted hover:bg-black/5">
            All groups
          </Link>
          <Link role="menuitem" href="/groups/new" className="tap flex items-center rounded-xl px-3 text-muted hover:bg-black/5">
            Create group
          </Link>
          <Link role="menuitem" href="/how" className="tap flex items-center rounded-xl px-3 text-muted hover:bg-black/5">
            How it works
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
      : pathname.startsWith(base + href) ||
        (href === "/wishlist" && pathname.startsWith(base + "/t/")) ||
        // Settings are reached from Members.
        (href === "/members" && pathname.startsWith(base + "/settings"));

  const current = TABS.find((t) => isActive(t.href));
  // The film book lays out its own two pages on the table.
  const thread = pathname.startsWith(base + "/t/") && pathname.includes("/takes/");
  const ownPages = pathname.startsWith(base + "/t/") && !thread;
  // A take's thread is the pink picture-book page.
  const paper = thread ? "var(--color-blush)" : (current?.paper ?? "var(--color-cream)");

  return (
    <div className="flex min-h-full flex-1 lg:grid lg:grid-cols-[15.5rem_1fr]">
      {/* Desktop: chalk notes on the table */}
      <aside className="sticky top-0 hidden h-dvh flex-col gap-7 px-6 py-7 lg:flex">
        <Link href="/" className="font-display text-2xl leading-none text-chalk">
          {APP_NAME}
        </Link>
        <GroupSwitcher currentId={groupId} currentName={state.group.name} />
        <nav aria-label="Group" className="flex flex-col gap-1">
          {TABS.map((t) => {
            const active = isActive(t.href);
            return (
              <Link
                key={t.label}
                href={base + t.href}
                aria-current={active ? "page" : undefined}
                className={`tap group flex items-center gap-3 py-1 font-display text-[1.55rem] uppercase leading-none transition ${
                  active ? "" : "text-chalk/55 hover:text-chalk"
                }`}
                style={active ? { color: t.paper } : undefined}
              >
                {active ? <Circled>{t.label}</Circled> : <span className="px-2">{t.label}</span>}
              </Link>
            );
          })}
        </nav>
        <Link href="/profile" className="mt-auto flex items-center gap-3 font-hand text-2xl font-semibold text-chalk/80 hover:text-chalk">
          <Avatar name={session.profile.display_name} path={session.profile.avatar_path} preset={session.profile.avatar_preset} size={36} />
          {session.profile.display_name}
        </Link>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col pb-24 lg:pb-0">
        {/* Mobile: top bar on the table */}
        <header className="sticky top-0 z-20 flex items-center justify-between bg-ink/85 px-4 backdrop-blur lg:hidden">
          <GroupSwitcher currentId={groupId} currentName={state.group.name} />
          <Link href="/profile" aria-label="Profile">
            <Avatar name={session.profile.display_name} path={session.profile.avatar_path} preset={session.profile.avatar_preset} size={34} />
          </Link>
        </header>
        {ownPages ? (
          children
        ) : (
          <div className="flex flex-1 flex-col px-2.5 pb-3 sm:px-4 lg:py-5 lg:pl-0 lg:pr-5">
            <div
              className={"paper page flex flex-1 flex-col overflow-hidden"}
              style={{ ["--paper" as string]: paper, ...(current?.href === "/history" ? { ["--ink-note" as string]: "#1b1514" } : {}) }}
            >
              {children}
            </div>
          </div>
        )}
      </div>

      {/* Mobile: bottom bar on the table */}
      <nav
        aria-label="Group"
        className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 bg-ink/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
      >
        {TABS.map((t) => {
          const active = isActive(t.href);
          return (
            <Link
              key={t.label}
              href={base + t.href}
              aria-current={active ? "page" : undefined}
              className={`flex h-16 flex-col items-center justify-center gap-1 font-display text-[0.8rem] uppercase ${
                active ? "" : "text-chalk/55"
              }`}
              style={active ? { color: t.paper } : undefined}
            >
              <Icon d={t.icon} />
              {t.label}
            </Link>
          );
        })}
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
