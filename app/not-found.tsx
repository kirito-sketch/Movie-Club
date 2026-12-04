import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui";

export const metadata: Metadata = { title: "Page not found" };

/** Any address the app doesn't know, including old links to pages that were removed (D82). */
export default function NotFound() {
  return (
    <div className="flex flex-1 flex-col items-center px-3 py-4 sm:py-10">
      <main
        className="paper page flex w-full max-w-xl flex-1 flex-col items-start justify-center gap-5 px-6 py-10 sm:px-10"
        style={{ ["--paper" as string]: "var(--color-blush)" }}
      >
        <p className="note text-2xl">nothing on this page</p>
        <h1 className="font-display text-5xl uppercase leading-[0.95]">This page isn&rsquo;t here</h1>
        <p className="text-muted">
          The link may be old: some pages moved when the app got simpler. Your groups and films are all still there.
        </p>
        <ButtonLink href="/" variant="primary">
          Go to my groups
        </ButtonLink>
      </main>
    </div>
  );
}
