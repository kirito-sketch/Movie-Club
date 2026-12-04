"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/browser";
import { GROUP_TITLE_COLUMNS, TITLE_COLUMNS, type GroupTitleRow, type TitleRow } from "@/lib/films";
import { BookCover } from "@/components/film/poster";

type Row = { week_id: string; number: number; status: string; title_id: string | null; watched: boolean };
type Item = { row: Row; title: TitleRow; gt: GroupTitleRow | null };

/**
 * Earlier films you have not watched yet (D79). Older weeks never close: watch and rate them
 * whenever you can.
 */
export function StillOpen({ groupId, currentWeekId }: { groupId: string; currentWeekId: string | null }) {
  const [items, setItems] = useState<Item[] | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const db = supabase();
      const { data } = await db.rpc("history_weeks", { p_group: groupId });
      const rows = ((data ?? []) as Row[]).filter((r) => r.status === "watching" && !r.watched && r.title_id && r.week_id !== currentWeekId);
      const ids = rows.map((r) => r.title_id!) ;
      if (!ids.length) return alive && setItems([]);
      const [{ data: titles }, { data: gts }] = await Promise.all([
        db.from("titles").select(TITLE_COLUMNS).in("id", ids),
        db.from("group_titles").select(GROUP_TITLE_COLUMNS).eq("group_id", groupId).in("title_id", ids),
      ]);
      const t = new Map(((titles ?? []) as TitleRow[]).map((x) => [x.id, x]));
      const g = new Map(((gts ?? []) as GroupTitleRow[]).map((x) => [x.title_id, x]));
      if (alive) setItems(rows.filter((r) => t.has(r.title_id!)).map((r) => ({ row: r, title: t.get(r.title_id!)!, gt: g.get(r.title_id!) ?? null })));
    })();
    return () => {
      alive = false;
    };
  }, [groupId, currentWeekId]);

  if (!items?.length) return null;
  return (
    <section className="flex flex-col gap-3" aria-labelledby="still-open">
      <h2 id="still-open" className="font-display text-3xl uppercase leading-none">
        Still to watch
      </h2>
      <p className="text-muted">Earlier films stay open. Watch and rate them whenever you like.</p>
      <ul className="flex gap-4 overflow-x-auto pb-2">
        {items.map((i) => (
          <li key={i.row.week_id} className="w-24 shrink-0">
            <Link href={`/g/${groupId}/t/${i.title.id}`} className="flex flex-col gap-1.5">
              <BookCover title={i.title} groupTitle={i.gt} size="w185" className="shadow-[4px_5px_0_rgb(0_0_0/0.22)]" />
              <span className="text-sm font-bold leading-tight">{i.title.title}</span>
              <span className="text-xs text-muted">Week {i.row.number}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
