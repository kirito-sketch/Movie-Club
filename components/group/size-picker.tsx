"use client";

export type SizePreset = "small" | "medium" | "large";

export const SIZE_PRESETS: { id: SizePreset; name: string; size: string; how: string }[] = [
  { id: "small", name: "Small", size: "3 to 8 people", how: "Everyone recommends a film each week; ranked vote." },
  { id: "medium", name: "Medium", size: "9 to 30 people", how: "4 members pick each week, in rotation; 3-star vote." },
  { id: "large", name: "Large", size: "31 or more", how: "Anyone nominates, members upvote, the top 4 go to a 3-star vote." },
];

/** Size presets fill in pick mode and vote mode (PRD 8.3). */
export function SizePicker({ value, onChange }: { value: SizePreset; onChange: (v: SizePreset) => void }) {
  return (
    <div role="radiogroup" aria-label="Group size" className="flex flex-col gap-3">
      {SIZE_PRESETS.map((p) => {
        const checked = value === p.id;
        return (
          <button
            key={p.id}
            type="button"
            role="radio"
            aria-checked={checked}
            onClick={() => onChange(p.id)}
            className={`flex flex-col items-start gap-1 rounded-2xl border-[2.5px] border-[#1b1514] p-4 text-left text-[#1b1514] transition ${
              checked ? "bg-sun shadow-[5px_5px_0_#1b1514]" : "bg-raised shadow-[2px_2px_0_#1b1514] hover:shadow-[4px_4px_0_#1b1514]"
            }`}
          >
            <span className="flex w-full items-baseline justify-between">
              <span className="text-xl font-extrabold">{p.name}</span>
              <span className="label">{p.size}</span>
            </span>
            <span className="text-sm text-muted">{p.how}</span>
          </button>
        );
      })}
    </div>
  );
}
