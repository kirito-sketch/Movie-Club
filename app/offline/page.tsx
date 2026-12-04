import type { Metadata } from "next";

export const metadata: Metadata = { title: "Offline" };

/** One shared design for offline (PRD 7.19). */
export default function Page() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
      <h1 className="font-serif text-3xl">You&rsquo;re offline</h1>
      <p className="max-w-sm text-muted">Check your connection. Your group will be here when you&rsquo;re back.</p>
    </main>
  );
}
