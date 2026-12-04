"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/browser";
import { useSession } from "@/components/session/session-provider";

type Line = {
  id: string;
  kind: "wishlist_add" | "week_winner" | "week_revealed";
  created_at: string;
  payload: { item_id?: string; title_id: string; pitch?: string | null; week_id?: string; number?: number; method?: string };
  actor: { id: string; display_name: string } | null;
};

type TitleBit = { id: string; title: string };

function ago(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

/** What the group has been doing, newest first (7.7 step 3). */
export function Activity({ groupId }: { groupId: string }) {
  const session = useSession();
  const myId = session.status === "ready" ? session.profile.id : null;
  const [lines, setLines] = useState<(Line & { film: TitleBit | null })[] | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const db = supabase();
      const { data } = await db
        .from("activity")
        .select("id, kind, created_at, payload, actor:profiles!activity_actor_id_fkey(id, display_name)")
        .eq("group_id", groupId)
        .order("created_at", { ascending: false })
        .limit(8);
      const rows = (data ?? []) as unknown as Line[];
      const ids = [...new Set(rows.map((r) => r.payload.title_id))];
      const { data: films } = ids.length
        ? await db.from("titles").select("id, title").in("id", ids)
        : { data: [] };
      const byId = new Map(((films ?? []) as TitleBit[]).map((f) => [f.id, f]));
      if (alive) setLines(rows.map((r) => ({ ...r, film: byId.get(r.payload.title_id) ?? null })));
    })();
    return () => {
      alive = false;
    };
  }, [groupId]);

  if (!lines || lines.length === 0) return null;
  // A narrow, text-only column (D85): the posters and pitches are on the cards already.
  return (
    <section className="flex flex-col gap-3" aria-labelledby="lately">
      <h2 id="lately" className="font-display text-2xl uppercase leading-none">
        Lately
      </h2>
      <ul className="flex flex-col divide-y-2 divide-dashed divide-line">
        {lines.map((l) =>
          l.film ? (
            <li key={l.id}>
              <Link href={`/g/${groupId}/t/${l.film.id}`} className="group block py-2.5 leading-snug">
                {l.kind === "wishlist_add" ? (
                  <>{l.actor ? (l.actor.id === myId ? "You" : l.actor.display_name) : "A former member"} recommended </>
                ) : l.kind === "week_winner" ? (
                  <>{l.actor ? (l.actor.id === myId ? "You" : l.actor.display_name) : "Someone"} chose </>
                ) : (
                  <>Week {l.payload.number}&rsquo;s ratings are out for </>
                )}
                <span className="font-semibold underline decoration-2 underline-offset-4 group-hover:decoration-marker">{l.film.title}</span>
                {l.kind === "week_winner" ? <span> for week {l.payload.number}</span> : null}
                <span className="block text-sm text-muted">{ago(l.created_at)}</span>
              </Link>
            </li>
          ) : null,
        )}
      </ul>
    </section>
  );
}
