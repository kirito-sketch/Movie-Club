import { Suspense } from "react";
import { Reveal } from "@/components/week/reveal";
import { Splash } from "@/components/ui";

// Group data loads in the browser after the session is known, so this segment is not instant (D33).
export const instant = false;

export default function Page({ params }: PageProps<"/g/[groupId]/reveal/[weekId]">) {
  return (
    <Suspense fallback={<Splash />}>
      <Reveal params={params} />
    </Suspense>
  );
}
