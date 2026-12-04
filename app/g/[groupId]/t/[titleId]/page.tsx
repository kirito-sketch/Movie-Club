import { Suspense } from "react";
import { FilmBook } from "@/components/film/film-book";
import { Splash } from "@/components/ui";

// Group data loads in the browser after the session is known, so this segment is not instant (D33).
export const instant = false;

export default function Page({ params }: PageProps<"/g/[groupId]/t/[titleId]">) {
  return (
    <Suspense fallback={<Splash />}>
      <FilmBook params={params} />
    </Suspense>
  );
}
