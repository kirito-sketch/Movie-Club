"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/browser";
import { TmdbImg } from "@/components/film/poster";
import { useSession } from "@/components/session/session-provider";

type Line = {
  id: string;
  kind: "wishlist_add";
  created_at: string;
  payload: { item_id: string; title_id: string; pitch: string | null };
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
    <section className="flex flex-col gap-3">
      <h2 className="label">Lately</h2>
      <ul className="flex flex-col divide-y divide-line rounded-xl border border-line bg-surface">
        {lines.map((l) =>
          l.film ? (
            <li key={l.id}>
              <Link href={`/g/${groupId}/t/${l.film.id}`} className="flex items-center gap-4 p-4 hover:bg-white/[0.03]">
                <TmdbImg path={l.film.poster_path} size="w92" alt="" className="aspect-[2/3] w-10 shrink-0 rounded" fallbackTitle={l.film.title.slice(0, 1)} />
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-sm">
                    {l.actor ? (l.actor.id === myId ? "You" : l.actor.display_name) : "A former member"} added{" "}
                    <span className="font-serif text-base">{l.film.title}</span>
                    <span className="text-muted"> · {ago(l.created_at)}</span>
                  </span>
                  {l.payload.pitch ? <span className="truncate font-serif text-sm italic text-muted">&ldquo;{l.payload.pitch}&rdquo;</span> : null}
                </span>
              </Link>
            </li>
          ) : null,
        )}
      </ul>
    </section>
  );
}
