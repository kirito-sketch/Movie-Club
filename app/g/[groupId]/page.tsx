import { Suspense } from "react";
import { GroupHome } from "@/components/group/group-home";
import { Splash } from "@/components/ui";

export default function Page() {
  return (
    <Suspense fallback={<Splash />}>
      <GroupHome />
    </Suspense>
  );
}
