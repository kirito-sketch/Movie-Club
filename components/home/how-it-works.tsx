import type { ReactNode } from "react";

type Step = { title: string; body: ReactNode; paper: string };

const STEPS: Step[] = [
  {
    title: "Start a group",
    body: "Give it a name and choose when each week starts, like Sunday at 8pm. You are its admin.",
    paper: "var(--color-lime)",
  },
  {
    title: "Invite your friends",
    body: "Type a friend's name to get their personal code, then send them the group link and the code. No sign-up, no passwords.",
    paper: "var(--color-sun)",
  },
  {
    title: "Recommend films",
    body: "Anyone can add a film they loved, with their stars, or one they want to see, with a line on why.",
    paper: "var(--color-blush)",
  },
  {
    title: "Take turns choosing",
    body: "Each week it is the next person's turn. They choose this week's film from the recommendations, or any film.",
    paper: "var(--color-teal)",
  },
  {
    title: "Watch, rate, talk",
    body: "Watch it whenever you can, mark it watched and give it stars. Then the discussion opens for everyone who has seen it.",
    paper: "var(--color-tomato)",
  },
];

/**
 * The whole idea in five steps (D91). Shown on the welcome page, on /how, and on My groups
 * while you are in no group. Each step is a small coloured card with a big marker number.
 */
export function HowItWorks({ className = "" }: { className?: string }) {
  return (
    <ol className={`grid gap-4 sm:grid-cols-2 ${className}`}>
      {STEPS.map((s, i) => (
        <li
          key={s.title}
          className="paper relative flex flex-col gap-2 rounded-[1.4rem] border-[2.5px] border-[#1b1514] p-5 shadow-[4px_5px_0_#1b1514]"
          style={{ ["--paper" as string]: s.paper, transform: `rotate(${[-1, 0.8, -0.6, 1, -0.8][i]}deg)` }}
        >
          <span aria-hidden className="font-display text-5xl leading-none">
            {i + 1}
          </span>
          <h3 className="font-display text-2xl uppercase leading-none">{s.title}</h3>
          <p className="leading-snug">{s.body}</p>
        </li>
      ))}
    </ol>
  );
}

/** Ways in, for someone who is not in a group on this device yet. */
export function WaysIn() {
  return (
    <dl className="grid gap-5 sm:grid-cols-3">
      <div className="flex flex-col gap-1">
        <dt className="font-display text-xl uppercase leading-none">New here, no invite?</dt>
        <dd className="text-muted">Tap Create group. You&rsquo;ll name the group, then invite your friends.</dd>
      </div>
      <div className="flex flex-col gap-1">
        <dt className="font-display text-xl uppercase leading-none">A friend invited you?</dt>
        <dd className="text-muted">Open the link they sent you and type the 6-character code from their message.</dd>
      </div>
      <div className="flex flex-col gap-1">
        <dt className="font-display text-xl uppercase leading-none">New phone or browser?</dt>
        <dd className="text-muted">
          Tap I&rsquo;m already a member. Get the 8-character code from Profile, Show a device code, on a device you already
          use, or ask an admin for one.
        </dd>
      </div>
    </dl>
  );
}
