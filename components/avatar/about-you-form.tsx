"use client";

import { useState } from "react";
import { NAME_MAX, NAME_MIN } from "@/lib/config";
import { squareAvatar } from "@/lib/image";
import { supabase } from "@/lib/supabase/browser";
import { Button, Field, Notice } from "@/components/ui";
import { PresetArt } from "./avatar";
import { AVATAR_PRESETS } from "./presets";

/** `pictureChanged` is false when someone editing their profile left the picture alone. */
export type AboutYou = { name: string; photo: File | null; preset: string; pictureChanged: boolean };

/** Uploads a chosen photo into this device's own folder. Needs a session first. */
export async function uploadAvatar(photo: File, authUid: string): Promise<string> {
  const blob = await squareAvatar(photo);
  const path = `${authUid}/${crypto.randomUUID()}.webp`;
  const { error } = await supabase().storage.from("avatars").upload(path, blob, { contentType: "image/webp" });
  if (error) throw error;
  return path;
}

/** Name (2 to 30 characters) and avatar: upload a photo, take one, or pick an illustration (PRD 7.1). */
export function AboutYouForm({
  submitLabel,
  busy,
  error,
  onSubmit,
  initial,
}: {
  submitLabel: string;
  busy?: boolean;
  error?: string | null;
  onSubmit: (about: AboutYou) => void;
  /** Editing a profile: start from the current name and picture. */
  initial?: { name: string; preset: string | null; photoUrl: string | null };
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [preset, setPreset] = useState<string>(
    AVATAR_PRESETS.find((p) => p.id === initial?.preset)?.id ?? AVATAR_PRESETS[0].id,
  );
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [pictureChanged, setPictureChanged] = useState(!initial);
  // The saved photo shows until a new photo or an illustration is chosen.
  const savedPhoto = !pictureChanged ? (initial?.photoUrl ?? null) : null;
  const shownPhoto = preview ?? savedPhoto;
  const [touched, setTouched] = useState(false);

  function choose(file: File | null) {
    if (preview) URL.revokeObjectURL(preview);
    setPictureChanged(true);
    setPhoto(file);
    setPreview(file ? URL.createObjectURL(file) : null);
  }

  const trimmed = name.trim();
  const nameError =
    touched && (trimmed.length < NAME_MIN || trimmed.length > NAME_MAX)
      ? `Use ${NAME_MIN} to ${NAME_MAX} characters.`
      : null;

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        setTouched(true);
        if (trimmed.length < NAME_MIN || trimmed.length > NAME_MAX) return;
        onSubmit({ name: trimmed, photo, preset, pictureChanged });
      }}
    >
      <Field
        label="Your name"
        autoComplete="nickname"
        value={name}
        maxLength={NAME_MAX}
        onChange={(e) => setName(e.target.value)}
        onBlur={() => setTouched(true)}
        error={nameError}
        hint="This is how your friends will see you."
      />

      <fieldset className="flex flex-col gap-3">
        <legend className="label mb-3">Your picture</legend>
        <div className="flex items-center gap-4">
          <span className="size-20 overflow-hidden rounded-full border-2 border-text">
            {shownPhoto ? (
              // eslint-disable-next-line @next/next/no-img-element -- local preview of the chosen file
              <img src={shownPhoto} alt="Your photo" className="size-full object-cover" />
            ) : (
              <PresetArt preset={AVATAR_PRESETS.find((p) => p.id === preset)!} name={trimmed || "You"} size={80} />
            )}
          </span>
          <div className="flex flex-col gap-2">
            <label className="btn btn-sm">
              Upload a photo
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={(e) => choose(e.target.files?.[0] ?? null)}
              />
            </label>
            <label className="btn btn-sm sm:hidden">
              Take one
              <input
                type="file"
                accept="image/*"
                capture="user"
                className="sr-only"
                onChange={(e) => choose(e.target.files?.[0] ?? null)}
              />
            </label>
          </div>
        </div>
        <div className="grid grid-cols-6 gap-2" role="radiogroup" aria-label="Or pick an illustration">
          {AVATAR_PRESETS.map((p) => {
            const selected = !photo && !savedPhoto && preset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={`Illustration ${p.id.slice(1)}`}
                onClick={() => {
                  choose(null);
                  setPreset(p.id);
                }}
                className={`tap overflow-hidden rounded-full border-2 ${selected ? "border-text ring-2 ring-marker ring-offset-2 ring-offset-[var(--paper)]" : "border-transparent"}`}
              >
                <PresetArt preset={p} name={trimmed || "You"} size={48} />
              </button>
            );
          })}
        </div>
      </fieldset>

      {error ? <Notice tone="danger">{error}</Notice> : null}
      <Button type="submit" variant="primary" busy={busy}>
        {submitLabel}
      </Button>
    </form>
  );
}
