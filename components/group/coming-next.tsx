"use client";

import { Arrow, Note } from "@/components/ui/hand";

/** Empty states for tabs whose content arrives in later phases: an empty shelf with a note. */
export function EmptyTab({ title, body }: { title: string; body: string }) {
  return (
    <main className="flex flex-1 flex-col gap-3 px-6 py-8 sm:px-10 lg:py-10">
      <h1 className="font-display text-[clamp(3.4rem,10vw,6.5rem)] uppercase leading-[0.86]">{title}</h1>
      <p className="max-w-prose text-lg">{body}</p>
      <div className="mt-auto flex flex-col gap-2 pt-16" aria-hidden>
        <Note tilt={-3} className="flex items-end gap-2 self-center text-3xl">
          the first film goes here
          <Arrow dir="down-right" className="w-12" />
        </Note>
        <div className="flex items-end gap-2 px-4">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <span
              key={i}
              className="h-32 w-10 rounded-t-md border-2 border-dashed border-text/35 sm:h-40 sm:w-12"
              style={{ transform: i === 0 ? "rotate(0deg)" : undefined, opacity: i === 0 ? 1 : 0.55 }}
            />
          ))}
        </div>
        <div className="h-3 rounded-full bg-text/80 shadow-[0_6px_0_rgb(0_0_0/0.15)]" />
      </div>
    </main>
  );
}
