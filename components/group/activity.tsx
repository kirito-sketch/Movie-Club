"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/browser";
import { TmdbImg } from "@/components/film/poster";
import { useSession } from "@/components/session/session-provider";

type Line = {
  id: string;
  kind: "wishlist_add" | "week_winner" | "week_revealed";
  created_at: string;
  payload: { item_id?: string; title_id: string; pitch?: string | null; week_id?: string; number?: number; method?: string };
  actor: { id: string; display_name: string } | null;
};

type TitleBit = { id: string; title: string; year: number | null; poster_path: string | null };

function ago(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

/** What the group has been doing, newest first (7.7 step 3). Never shows sealed data. */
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
        ? await db.from("titles").select("id, title, year, poster_path").in("id", ids)
        : { data: [] };
      const byId = new Map(((films ?? []) as TitleBit[]).map((f) => [f.id, f]));
      if (alive) setLines(rows.map((r) => ({ ...r, film: byId.get(r.payload.title_id) ?? null })));
    })();
    return () => {
      alive = false;
    };
  }, [groupId]);

  if (!lines || lines.length === 0) return null;
  return (
    <section className="flex flex-col gap-4">
      <h2 className="font-display text-3xl uppercase leading-none">Lately</h2>
      <ul className="flex flex-col divide-y-2 divide-dashed divide-line">
        {lines.map((l) =>
          l.film ? (
            <li key={l.id}>
              <Link
                href={l.kind === "week_revealed" && l.payload.week_id ? `/g/${groupId}/reveal/${l.payload.week_id}` : `/g/${groupId}/t/${l.film.id}`}
                className="group flex items-center gap-4 py-3"
              >
                <TmdbImg path={l.film.poster_path} size="w92" alt="" className="aspect-[2/3] w-12 shrink-0 rounded-md shadow-[3px_3px_0_rgb(0_0_0/0.25)] transition group-hover:-rotate-3" fallbackTitle={l.film.title.slice(0, 1)} />
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-lg leading-snug">
                    {l.kind === "wishlist_add" ? (
                      <>{l.actor ? (l.actor.id === myId ? "You" : l.actor.display_name) : "A former member"} added </>
                    ) : l.kind === "week_winner" ? (
                      <>Week {l.payload.number} is </>
                    ) : (
                      <>Week {l.payload.number}&rsquo;s ratings are out for </>
                    )}
                    <span className="font-semibold underline decoration-2 underline-offset-4 group-hover:decoration-marker">{l.film.title}</span>
                    {l.kind === "week_winner" ? (
                      <span>
                        {l.payload.method === "admin" ? ", chosen by admin" : l.actor ? `, picked by ${l.actor.id === myId ? "you" : l.actor.display_name}` : ", from the Wishlist"}
                      </span>
                    ) : null}
                    <span className="text-muted"> · {ago(l.created_at)}</span>
                  </span>
                  {l.payload.pitch ? <span className="note truncate text-xl">&ldquo;{l.payload.pitch}&rdquo;</span> : null}
                </span>
              </Link>
            </li>
          ) : null,
        )}
      </ul>
    </section>
  );
}
