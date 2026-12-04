import { Suspense } from "react";
import { GroupShell } from "@/components/group/group-shell";
import { Splash } from "@/components/ui";

export default function Layout({ params, children }: LayoutProps<"/g/[groupId]">) {
  return (
    <Suspense fallback={<Splash />}>
      <GroupShell params={params}>{children}</GroupShell>
    </Suspense>
  );
}
