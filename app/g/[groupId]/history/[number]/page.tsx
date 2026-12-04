import { Suspense } from "react";
import { WeekDetail } from "@/components/week/week-detail";
import { Splash } from "@/components/ui";

// Group data loads in the browser after the session is known, so this segment is not instant (D33).
export const instant = false;

export default function Page({ params }: PageProps<"/g/[groupId]/history/[number]">) {
  return (
    <Suspense fallback={<Splash />}>
      <WeekDetail params={params} />
    </Suspense>
  );
}
