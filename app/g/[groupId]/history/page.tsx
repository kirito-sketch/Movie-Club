import { Suspense } from "react";
import { HistoryShelf } from "@/components/week/history";
import { Splash } from "@/components/ui";

// Group data loads in the browser after the session is known, so this segment is not instant (D33).
export const instant = false;

export default function Page() {
  return (
    <Suspense fallback={<Splash />}>
      <HistoryShelf />
    </Suspense>
  );
}
