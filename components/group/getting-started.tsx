"use client";

import Link from "next/link";
import { useState } from "react";
import { formatLocal } from "@/lib/time";
import type { Week } from "@/lib/week";
import type { Group } from "./group-context";

const key = (groupId: string) => `mc-getting-started-${groupId}`;

function readHidden(groupId: string) {
  try {
    return typeof window !== "undefined" && window.localStorage.getItem(key(groupId)) === "hidden";
  } catch {
    return false;
  }
}

type Item = { done: boolean; title: string; body: string; href?: string; action?: string };

/**
 * Getting started (D91): a short checklist on a new group's Home, so the first few minutes
 * are obvious. It goes once everything is done, or when you hide it.
 */
export function GettingStarted({
  group,
  admin,
  members,
  recommendations,
  week,
  nextStart,
  welcome,
}: {
  group: Group;
  admin: boolean;
  members: number;
  /** null while loading */
  recommendations: number | null;
  week: Week | null;
  nextStart: Date | null;
  /** Just joined: say hello first. */
  welcome: boolean;
}) {
  const [hidden, setHidden] = useState(() => readHidden(group.id));
  const canInvite = admin || group.member_invites;
  const base = `/g/${group.id}`;

  const items: Item[] = [];
  if (canInvite) {
    items.push({
      done: members > 1,
      title: "Invite your friends",
      body:
        members > 1
          ? `${members} of you are in.`
          : "Type each friend's name to get their personal code, then send them the link and the code.",
      href: `${base}/members`,
      action: "Invite friends",
    });
  }
  items.push({
    done: (recommendations ?? 0) > 0,
    title: "Recommend a film",
    body: "One you loved, with your stars, or one you want to see. Whoever's turn it is chooses from these.",
    href: `${base}/wishlist`,
    action: "Recommend a film",
  });
  items.push({
    done: !!week,
    title: week ? "The weeks have started" : "Wait for week 1",
    body: week
      ? "Each week it's the next person's turn to choose. Watch it when you can, then rate it."
      : `Week 1 starts ${nextStart ? formatLocal(nextStart) : "soon"}. Then the first person's turn to choose begins.`,
    ...(admin && !week ? { href: `${base}/settings`, action: "Change when weeks start" } : {}),
  });

  const allDone = items.every((i) => i.done);
  if (recommendations === null || hidden || (allDone && !welcome)) return null;

  function hide() {
    try {
      window.localStorage.setItem(key(group.id), "hidden");
    } catch {
      /* private mode: hide for this visit only */
    }
    setHidden(true);
  }

  const doneCount = items.filter((i) => i.done).length;

  return (
    <section
      aria-labelledby="getting-started"
      className="paper flex flex-col gap-4 rounded-[1.6rem] border-[2.5px] border-[#1b1514] p-5 shadow-[5px_6px_0_#1b1514] sm:p-6"
      style={{ ["--paper" as string]: "var(--color-cream)" }}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="getting-started" className="font-display text-3xl uppercase leading-none">
          {welcome ? `Welcome to ${group.name}` : "Getting started"}
        </h2>
        <p className="font-hand text-xl font-semibold">
          {doneCount} of {items.length} done
        </p>
      </div>
      {welcome ? (
        <p className="max-w-prose">
          One film a week, and you all take turns to choose it. Here&rsquo;s what to do first.
        </p>
      ) : null}
      <ol className="flex flex-col gap-3">
        {items.map((it, i) => (
          <li key={it.title} className="flex gap-3">
            <span
              aria-hidden
              className={`grid size-9 shrink-0 place-items-center rounded-full border-[2.5px] border-[#1b1514] font-display text-lg ${
                it.done ? "bg-lime" : "bg-[var(--paper)]"
              }`}
            >
              {it.done ? "✓" : i + 1}
            </span>
            <div className="flex min-w-0 flex-col items-start gap-1">
              <p className={`font-bold ${it.done ? "line-through decoration-2 opacity-60" : ""}`}>
                {it.title}
                <span className="sr-only">{it.done ? " (done)" : ""}</span>
              </p>
              <p className="text-sm text-muted">{it.body}</p>
              {!it.done && it.href ? (
                <Link href={it.href} className={`btn btn-sm mt-1 ${i === items.findIndex((x) => !x.done) ? "btn-primary" : ""}`}>
                  {it.action}
                </Link>
              ) : null}
            </div>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
        <Link href="/how" className="link">
          How it works
        </Link>
        <button type="button" className="link text-muted" onClick={hide}>
          Hide this
        </button>
      </div>
    </section>
  );
}
