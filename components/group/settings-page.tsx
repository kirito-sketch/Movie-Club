"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { GROUP_NAME_MAX, GROUP_NAME_MIN, TAGLINE_MAX } from "@/lib/config";
import { uploadGroupCover } from "@/lib/covers";
import { validateSchedule, type Schedule } from "@/lib/schedule";
import { publicUrl, supabase } from "@/lib/supabase/browser";
import { Button, ButtonLink, Field, Notice, Panel } from "@/components/ui";
import { useReadyGroup } from "./group-context";
import { ScheduleEditor } from "./schedule-editor";
import { SizePicker, type SizePreset } from "./size-picker";

const MODES: Record<SizePreset, { pick_mode: string; vote_mode: string; reveal_rule: string }> = {
  small: { pick_mode: "everyone", vote_mode: "ranked", reveal_rule: "all_or_deadline" },
  medium: { pick_mode: "rotation", vote_mode: "stars", reveal_rule: "share_or_deadline" },
  large: { pick_mode: "nominate", vote_mode: "stars", reveal_rule: "share_or_deadline" },
};

function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4">
      <span className="flex flex-col">
        <span>{label}</span>
        {hint ? <span className="text-sm text-muted">{hint}</span> : null}
      </span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-1 size-5 accent-[var(--color-accent)]" />
    </label>
  );
}

/** Group settings for the owner and admins (PRD 7.17). */
export function SettingsPage() {
  const { group, role, refresh } = useReadyGroup();
  const router = useRouter();
  const isAdmin = role === "owner" || role === "admin";

  const [name, setName] = useState(group.name);
  const [tagline, setTagline] = useState(group.tagline ?? "");
  const [coverPath, setCoverPath] = useState(group.cover_path);
  const [size, setSize] = useState<SizePreset>(group.size_preset);
  const [schedule, setSchedule] = useState<Schedule>({
    week_start_dow: group.week_start_dow,
    week_start_time: group.week_start_time,
    picks_close_dow: group.picks_close_dow,
    picks_close_time: group.picks_close_time,
    vote_close_dow: group.vote_close_dow,
    vote_close_time: group.vote_close_time,
    reveal_dow: group.reveal_dow,
    reveal_time: group.reveal_time,
  });
  const [timezone, setTimezone] = useState(group.timezone);
  const [memberInvites, setMemberInvites] = useState(group.member_invites);
  const [expiry, setExpiry] = useState(group.code_expiry_hours);
  const [cap, setCap] = useState(group.member_cap?.toString() ?? "");
  const [rewatches, setRewatches] = useState(group.allow_rewatches);
  const [paused, setPaused] = useState(group.paused);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "danger"; text: string } | null>(null);

  if (!isAdmin) {
    return (
      <main className="flex flex-col gap-4 px-5 py-10 lg:px-10">
        <h1 className="font-display text-5xl uppercase leading-[0.95] sm:text-6xl">Group settings</h1>
        <p className="text-muted">Only the owner and admins can change settings.</p>
      </main>
    );
  }

  const nameOk = name.trim().length >= GROUP_NAME_MIN && name.trim().length <= GROUP_NAME_MAX;
  const capNumber = cap.trim() ? Number(cap) : null;
  const capOk = capNumber === null || (Number.isInteger(capNumber) && capNumber >= 3 && capNumber <= 1000);
  const scheduleError = validateSchedule(schedule);

  async function save() {
    setBusy(true);
    setMessage(null);
    const { error } = await supabase()
      .from("groups")
      .update({
        name: name.trim(),
        tagline: tagline.trim() || null,
        cover_path: coverPath,
        size_preset: size,
        ...MODES[size],
        timezone,
        ...schedule,
        member_invites: memberInvites,
        code_expiry_hours: expiry,
        member_cap: capNumber,
        allow_rewatches: rewatches,
        paused,
      })
      .eq("id", group.id);
    setBusy(false);
    if (error) return setMessage({ tone: "danger", text: "Could not save. Check the fields and try again." });
    await refresh();
    setMessage({ tone: "ok", text: "Saved." });
  }

  return (
    <main className="flex max-w-2xl flex-col gap-8 px-5 py-8 lg:px-10">
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-5xl uppercase leading-[0.95] sm:text-6xl">Group settings</h1>
        <p className="text-muted">Changes to the schedule and size apply from next week.</p>
      </header>

      <Panel className="flex flex-col gap-5">
        <Field
          label="Group name"
          value={name}
          maxLength={GROUP_NAME_MAX}
          onChange={(e) => setName(e.target.value)}
          error={nameOk ? null : `Use ${GROUP_NAME_MIN} to ${GROUP_NAME_MAX} characters.`}
        />
        <Field label="Tagline" value={tagline} maxLength={TAGLINE_MAX} onChange={(e) => setTagline(e.target.value)} />
        <div className="flex flex-col gap-2">
          <span className="label">Cover image</span>
          <div className="flex items-center gap-4">
            {coverPath ? (
              // eslint-disable-next-line @next/next/no-img-element -- group cover from Storage
              <img src={publicUrl("group-covers", coverPath)!} alt="Current cover" className="h-20 w-36 rounded-[var(--radius-frame)] object-cover" />
            ) : (
              <span className="flex h-20 w-36 items-center justify-center rounded-[var(--radius-frame)] border border-dashed border-line text-xs text-muted">
                No cover
              </span>
            )}
            <label className="btn btn-sm">
              Upload
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    setCoverPath(await uploadGroupCover(file));
                  } catch {
                    setMessage({ tone: "danger", text: "Could not upload that image." });
                  }
                }}
              />
            </label>
            {coverPath ? (
              <Button variant="ghost" onClick={() => setCoverPath(null)}>
                Remove
              </Button>
            ) : null}
          </div>
        </div>
      </Panel>

      <section className="flex flex-col gap-4">
        <h2 className="font-display text-3xl uppercase leading-none">Size and pick mode</h2>
        <SizePicker value={size} onChange={setSize} />
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="font-display text-3xl uppercase leading-none">Schedule</h2>
        <ScheduleEditor value={schedule} onChange={setSchedule} timezone={timezone} onTimezoneChange={setTimezone} />
      </section>

      <Panel className="flex flex-col gap-5">
        <h2 className="font-display text-3xl uppercase leading-none">Invites</h2>
        <Toggle label="Members can invite" hint="Let any member make personal codes." checked={memberInvites} onChange={setMemberInvites} />
        <label className="flex flex-col gap-1.5">
          <span className="label">Codes expire after</span>
          <select
            value={expiry}
            onChange={(e) => setExpiry(Number(e.target.value))}
            className="tap max-w-xs rounded-lg border border-line bg-surface px-3"
          >
            <option value={24}>24 hours</option>
            <option value={48}>48 hours</option>
            <option value={168}>7 days</option>
          </select>
        </label>
        <Field
          label="Member cap (optional)"
          inputMode="numeric"
          value={cap}
          onChange={(e) => setCap(e.target.value.replace(/[^0-9]/g, ""))}
          error={capOk ? null : "Use a number from 3 to 1000, or leave it empty."}
          hint="When the group is full, new codes can't be made."
        />
        <div className="flex flex-col gap-2">
          <Button
            onClick={async () => {
              if (!window.confirm("Make a new group link? The old link stops working; codes already sent need the new link.")) return;
              const { error } = await supabase().rpc("regenerate_invite_token", { p_group: group.id });
              if (error) setMessage({ tone: "danger", text: "Could not change the link." });
              else {
                await refresh();
                setMessage({ tone: "ok", text: "The group has a new link." });
              }
            }}
          >
            Make a new group link
          </Button>
        </div>
      </Panel>

      <Panel className="flex flex-col gap-5">
        <h2 className="font-display text-3xl uppercase leading-none">Weeks</h2>
        <Toggle label="Allow rewatches" hint="A film the group has watched can be picked again." checked={rewatches} onChange={setRewatches} />
        <Toggle label="Pause the group" hint="For holidays: no new weeks start while paused." checked={paused} onChange={setPaused} />
      </Panel>

      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      <div className="flex gap-3">
        <Button variant="primary" busy={busy} disabled={!nameOk || !capOk || scheduleError !== null} onClick={save}>
          Save settings
        </Button>
        <ButtonLink href={`/g/${group.id}/members`}>Back to Members</ButtonLink>
      </div>

      {role === "owner" ? (
        <section className="flex flex-col gap-3 border-t border-line pt-8">
          <h2 className="label">Delete group</h2>
          <p className="text-sm text-muted">Everyone loses access. This can&rsquo;t be undone.</p>
          <div>
            <Button
              variant="danger"
              onClick={async () => {
                if (window.prompt(`Type the group name to delete it: ${group.name}`) !== group.name) return;
                const { error } = await supabase().rpc("delete_group", { p_group: group.id });
                if (error) setMessage({ tone: "danger", text: "Could not delete the group." });
                else router.replace("/");
              }}
            >
              Delete group
            </Button>
          </div>
        </section>
      ) : null}
    </main>
  );
}
