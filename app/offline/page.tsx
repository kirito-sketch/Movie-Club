import type { Metadata } from "next";
import { Screen } from "@/components/ui";

export const metadata: Metadata = { title: "Offline" };

/** One shared design for offline (PRD 7.19). */
export default function Page() {
  return (
    <Screen paper="var(--color-blush)">
      <h1 className="font-display text-5xl uppercase leading-[0.95]">You&rsquo;re offline</h1>
      <p className="text-muted">Check your connection. Your group will be here when you&rsquo;re back.</p>
    </Screen>
  );
}
