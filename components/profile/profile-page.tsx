"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { publicUrl, supabase } from "@/lib/supabase/browser";
import { useSession } from "@/components/session/session-provider";
import { Avatar } from "@/components/avatar/avatar";
import { AboutYouForm, uploadAvatar, type AboutYou } from "@/components/avatar/about-you-form";
import { Button, ButtonLink, Notice, Panel, Screen, Splash } from "@/components/ui";

// ISO 3166-1 alpha-2 codes; names come from the browser (Intl.DisplayNames).
const COUNTRY_CODES =
  "AD AE AF AG AL AM AO AR AT AU AZ BA BB BD BE BF BG BH BI BJ BN BO BR BS BT BW BY BZ CA CD CF CG CH CI CL CM CN CO CR CU CV CY CZ DE DJ DK DM DO DZ EC EE EG ER ES ET FI FJ FM FR GA GB GD GE GH GM GN GQ GR GT GW GY HK HN HR HT HU ID IE IL IN IQ IR IS IT JM JO JP KE KG KH KI KM KN KP KR KW KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MG MH MK ML MM MN MO MR MT MU MV MW MX MY MZ NA NE NG NI NL NO NP NR NZ OM PA PE PG PH PK PL PS PT PW PY QA RO RS RU RW SA SB SC SD SE SG SI SK SL SM SN SO SR SS ST SV SY SZ TD TG TH TJ TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VN VU WS YE ZA ZM ZW".split(
    " ",
  );

type Device = { auth_uid: string; created_at: string; last_seen_at: string };

function DeviceCode() {
  const [code, setCode] = useState<{ code: string; expiresAt: number } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!code) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [code]);

  const left = code ? Math.max(0, Math.round((code.expiresAt - now) / 1000)) : 0;

  async function make() {
    setError(null);
    const { data, error: err } = await supabase().rpc("create_device_code");
    if (err) return setError("Could not make a code. Try again.");
    const r = data as { code: string; expires_at: string };
    setCode({ code: r.code, expiresAt: new Date(r.expires_at).getTime() });
    setNow(Date.now());
  }

  return (
    <Panel className="flex flex-col gap-3">
      <h2 className="font-display text-3xl uppercase leading-none">Add another device</h2>
      <p className="text-sm text-muted">
        On the new phone or laptop, open the app, tap &ldquo;I&rsquo;m already a member&rdquo; and enter this code. Your
        profile, groups and ratings appear there.
      </p>
      {code && left > 0 ? (
        <div className="flex flex-col gap-1" aria-live="polite">
          <span className="font-mono text-4xl tracking-[0.3em]">{code.code}</span>
          <span className="text-sm text-muted">
            Works once, for {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")} more.
          </span>
        </div>
      ) : (
        <div>
          <Button variant="primary" onClick={make}>
            {code ? "Make a new code" : "Show a device code"}
          </Button>
        </div>
      )}
      {error ? <Notice tone="danger">{error}</Notice> : null}
    </Panel>
  );
}

/** Profile and account settings (PRD 7.18, 7.19). */
export function ProfilePage() {
  const session = useSession();
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "danger"; text: string } | null>(null);
  const [devices, setDevices] = useState<Device[]>([]);

  const countries = useMemo(() => {
    const names = new Intl.DisplayNames(undefined, { type: "region" });
    return COUNTRY_CODES.map((c) => ({ code: c, name: names.of(c) ?? c })).sort((a, b) => a.name.localeCompare(b.name));
  }, []);

  const fetchDevices = useCallback(async () => {
    const { data } = await supabase().from("profile_sessions").select("auth_uid, created_at, last_seen_at").order("created_at");
    return (data ?? []) as Device[];
  }, []);
  const loadDevices = useCallback(async () => setDevices(await fetchDevices()), [fetchDevices]);

  useEffect(() => {
    if (session.status === "signed_out" || session.status === "no_profile") router.replace("/");
    if (session.status !== "ready") return;
    let alive = true;
    fetchDevices().then((d) => alive && setDevices(d));
    return () => {
      alive = false;
    };
  }, [session.status, fetchDevices, router]);

  if (session.status !== "ready") return <Splash />;
  const { profile, authUid } = session;

  async function saveAbout(about: AboutYou) {
    setBusy(true);
    setMessage(null);
    try {
      // Changing only the name keeps the picture as it is.
      const picture = about.pictureChanged
        ? {
            avatar_path: about.photo ? await uploadAvatar(about.photo, authUid) : null,
            avatar_preset: about.photo ? null : about.preset,
          }
        : {};
      const { error } = await supabase()
        .from("profiles")
        .update({ display_name: about.name, ...picture })
        .eq("id", profile.id);
      if (error) throw error;
      await session.refresh();
      setEditing(false);
      setMessage({ tone: "ok", text: "Saved." });
    } catch {
      setMessage({ tone: "danger", text: "Could not save. Try again." });
    }
    setBusy(false);
  }

  async function setCountry(country: string) {
    const { error } = await supabase().from("profiles").update({ country }).eq("id", profile.id);
    if (error) return setMessage({ tone: "danger", text: "Could not save the country." });
    await session.refresh();
  }

  return (
    <Screen>
      <div className="flex items-center justify-between">
        <ButtonLink href="/" variant="ghost" className="-ml-5">
          ← My groups
        </ButtonLink>
      </div>
      <header className="flex items-center gap-4">
        <Avatar name={profile.display_name} path={profile.avatar_path} preset={profile.avatar_preset} size={72} />
        <div>
          <h1 className="font-display text-5xl uppercase leading-[0.95]">{profile.display_name}</h1>
          <button type="button" className="link text-sm" onClick={() => setEditing((e) => !e)}>
            {editing ? "Cancel" : "Change name or picture"}
          </button>
        </div>
      </header>

      {editing ? (
        <AboutYouForm
          submitLabel="Save"
          busy={busy}
          onSubmit={saveAbout}
          initial={{
            name: profile.display_name,
            preset: profile.avatar_preset,
            photoUrl: publicUrl("avatars", profile.avatar_path),
          }}
        />
      ) : null}
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}

      <DeviceCode />

      <Panel className="flex flex-col gap-3">
        <h2 className="font-display text-3xl uppercase leading-none">Your devices</h2>
        <ul className="flex flex-col divide-y divide-line">
          {devices.map((d) => (
            <li key={d.auth_uid} className="flex items-center justify-between gap-3 py-3 text-sm">
              <span>
                {d.auth_uid === authUid ? "This device" : "Another device"} · added{" "}
                {new Date(d.created_at).toLocaleDateString(undefined, { dateStyle: "medium" })}
              </span>
              {d.auth_uid !== authUid ? (
                <Button
                  variant="ghost"
                  onClick={async () => {
                    if (!window.confirm("Disconnect that device? It will need a new device code to come back.")) return;
                    await supabase().from("profile_sessions").delete().eq("auth_uid", d.auth_uid);
                    loadDevices();
                  }}
                >
                  Disconnect
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      </Panel>

      <Panel className="flex flex-col gap-3">
        <h2 className="font-display text-3xl uppercase leading-none">Country</h2>
        <p className="text-sm text-muted">Where-to-watch and age ratings follow this country.</p>
        <select
          aria-label="Country"
          value={profile.country}
          onChange={(e) => setCountry(e.target.value)}
          className="tap rounded-xl border-[2.5px] border-[#1b1514] bg-raised px-3 font-semibold text-[#1b1514]"
        >
          {countries.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </select>
      </Panel>

      <p className="text-sm text-muted">
        Keep the app installed to your home screen: on iPhone, Safari can clear a website&rsquo;s data after a week
        without a visit, and you would need a device code to get back in.
      </p>
      <ButtonLink href="/about" variant="ghost" className="self-start -ml-5">
        About and credits
      </ButtonLink>
    </Screen>
  );
}
