import { Suspense } from "react";
import { GroupShell } from "@/components/group/group-shell";
import { Splash } from "@/components/ui";

// Group data loads in the browser after the session is known, so this segment is not instant (D33).
export const instant = false;

export default function Layout({ params, children }: LayoutProps<"/g/[groupId]">) {
  return (
    <Suspense fallback={<Splash />}>
      <GroupShell params={params}>{children}</GroupShell>
    </Suspense>
  );
}
