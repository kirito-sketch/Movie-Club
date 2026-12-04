"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { GROUP_NAME_MAX, GROUP_NAME_MIN, TAGLINE_MAX } from "@/lib/config";
import { uploadGroupCover } from "@/lib/covers";
import { DEFAULT_SCHEDULE, describeTime, validateSchedule, type Schedule } from "@/lib/schedule";
import { supabase } from "@/lib/supabase/browser";
import { useSession } from "@/components/session/session-provider";
import { Button, ButtonLink, Field, Notice, Screen, Splash } from "@/components/ui";
import { InviteCodes } from "./invite-codes";
import { ScheduleEditor } from "./schedule-editor";
import { SizePicker, type SizePreset } from "./size-picker";

const STEPS = ["The group", "Size", "Schedule", "Invite"] as const;

/** Create group in 4 steps (PRD 7.4, 9.1). */
export function CreateGroup() {
  const session = useSession();
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [tagline, setTagline] = useState("");
  const [cover, setCover] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [size, setSize] = useState<SizePreset>("small");
  const [schedule, setSchedule] = useState<Schedule>(DEFAULT_SCHEDULE);
  // Group timezone defaults to the creator's (PRD 7.4).
  const [timezone, setTimezone] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ id: string; token: string } | null>(null);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (session.status === "signed_out" || session.status === "no_profile") router.replace("/start");
  }, [session.status, router]);

  function chooseCover(file: File | null) {
    if (coverPreview) URL.revokeObjectURL(coverPreview);
    setCover(file);
    setCoverPreview(file ? URL.createObjectURL(file) : null);
  }

  if (session.status !== "ready") return <Splash />;
  const me = session.profile;

  const nameOk = name.trim().length >= GROUP_NAME_MIN && name.trim().length <= GROUP_NAME_MAX;

  async function create() {
    setBusy(true);
    setError(null);
    try {
      const coverPath = cover ? await uploadGroupCover(cover) : null;
      const { data: id, error: err } = await supabase().rpc("create_group", {
        p_name: name.trim(),
        p_tagline: tagline.trim() || null,
        p_cover_path: coverPath,
        p_size_preset: size,
        p_timezone: timezone,
        p_schedule: schedule,
      });
      if (err) throw err;
      const { data: group, error: gErr } = await supabase()
        .from("groups")
        .select("id, invite_token")
        .eq("id", id as string)
        .single();
      if (gErr) throw gErr;
      setCreated({ id: group.id, token: group.invite_token });
      setStep(3);
    } catch {
      setError("Could not create the group. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <header className="flex flex-col gap-3">
        <ol className="flex gap-2" aria-label="Steps">
          {STEPS.map((s, i) => (
            <li
              key={s}
              aria-current={i === step ? "step" : undefined}
              className={`h-1 flex-1 rounded-full ${i <= step ? "bg-accent" : "bg-line"}`}
            >
              <span className="sr-only">{s}</span>
            </li>
          ))}
        </ol>
        <p className="label">
          Step {step + 1} of 4 · {STEPS[step]}
        </p>
        <h1 className="font-display text-5xl uppercase leading-[0.95] sm:text-6xl">
          {step === 0 && "Name your group"}
          {step === 1 && "How big is it?"}
          {step === 2 && "Your weekly rhythm"}
          {step === 3 && "Invite your friends"}
        </h1>
      </header>

      {step === 0 && (
        <form
          className="flex flex-col gap-6"
          onSubmit={(e) => {
            e.preventDefault();
            setTouched(true);
            if (nameOk) setStep(1);
          }}
        >
          <Field
            label="Group name"
            value={name}
            maxLength={GROUP_NAME_MAX}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => setTouched(true)}
            error={touched && !nameOk ? `Use ${GROUP_NAME_MIN} to ${GROUP_NAME_MAX} characters.` : null}
            placeholder="Sunday Night Cinema"
          />
          <Field
            label="Tagline (optional)"
            value={tagline}
            maxLength={TAGLINE_MAX}
            onChange={(e) => setTagline(e.target.value)}
            placeholder="Slow films, loud opinions"
          />
          <div className="flex flex-col gap-2">
            <span className="label">Cover image (optional)</span>
            <label className="relative flex aspect-[16/9] cursor-pointer items-center justify-center overflow-hidden rounded-[var(--radius-frame)] border border-dashed border-line bg-surface text-sm text-muted hover:border-text/50">
              {coverPreview ? (
                // eslint-disable-next-line @next/next/no-img-element -- local preview
                <img src={coverPreview} alt="Cover preview" className="absolute inset-0 size-full object-cover" />
              ) : (
                <span>Upload an image</span>
              )}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={(e) => chooseCover(e.target.files?.[0] ?? null)}
              />
            </label>
            <p className="text-sm text-muted">You can pick a film backdrop instead once films are in.</p>
          </div>
          <Button type="submit" variant="primary">
            Next
          </Button>
        </form>
      )}

      {step === 1 && (
        <div className="flex flex-col gap-6">
          <SizePicker value={size} onChange={setSize} />
          <div className="flex gap-3">
            <Button onClick={() => setStep(0)}>Back</Button>
            <Button variant="primary" className="flex-1" onClick={() => setStep(2)}>
              Next
            </Button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="flex flex-col gap-6">
          <p className="text-muted">
            Picks close {describeTime(schedule.picks_close_dow, schedule.picks_close_time)}, the vote closes{" "}
            {describeTime(schedule.vote_close_dow, schedule.vote_close_time)}, and ratings are revealed{" "}
            {describeTime(schedule.reveal_dow, schedule.reveal_time)}.
          </p>
          <ScheduleEditor value={schedule} onChange={setSchedule} timezone={timezone} onTimezoneChange={setTimezone} />
          {error ? <Notice tone="danger">{error}</Notice> : null}
          <div className="flex gap-3">
            <Button onClick={() => setStep(1)}>Back</Button>
            <Button
              variant="primary"
              className="flex-1"
              busy={busy}
              disabled={validateSchedule(schedule) !== null}
              onClick={create}
            >
              Create group
            </Button>
          </div>
        </div>
      )}

      {step === 3 && created && (
        <div className="flex flex-col gap-6">
          <p className="text-muted">
            Type each friend&rsquo;s name to get their personal code, then send them the link and the code.
          </p>
          <InviteCodes
            groupId={created.id}
            groupName={name.trim()}
            inviteToken={created.token}
            myProfileId={me.id}
            canCreate
          />
          <ButtonLink href={`/g/${created.id}`} variant="secondary">
            Go to the group
          </ButtonLink>
        </div>
      )}
    </Screen>
  );
}
