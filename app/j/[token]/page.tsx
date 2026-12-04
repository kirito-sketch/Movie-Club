import type { Metadata } from "next";
import { Suspense } from "react";
import { InvitePage } from "@/components/join/invite-page";
import { Splash } from "@/components/ui";

export const metadata: Metadata = { title: "You're invited" };

export default function Page({ params }: PageProps<"/j/[token]">) {
  return (
    <Suspense fallback={<Splash />}>
      <InvitePage params={params} />
    </Suspense>
  );
}
