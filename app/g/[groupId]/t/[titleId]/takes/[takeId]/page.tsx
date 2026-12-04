import { Suspense } from "react";
import { TakeThread } from "@/components/discussion/take-thread";
import { Splash } from "@/components/ui";

// Group data loads in the browser after the session is known, so this segment is not instant (D33).
export const instant = false;

export default function Page({ params }: PageProps<"/g/[groupId]/t/[titleId]/takes/[takeId]">) {
  return (
    <Suspense fallback={<Splash />}>
      <TakeThread params={params} />
    </Suspense>
  );
}
