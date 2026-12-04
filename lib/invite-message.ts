import { APP_NAME } from "@/lib/config";

export function siteOrigin() {
  if (typeof window !== "undefined") return window.location.origin;
  return process.env.NEXT_PUBLIC_SITE_URL ?? "";
}

/** The group link. `by` names who is inviting; the link alone never lets anyone in (PRD 8.2). */
export function inviteLink(token: string, byProfileId: string) {
  return `${siteOrigin()}/j/${token}?by=${byProfileId}`;
}

/** A ready message with the link and the code, for WhatsApp or SMS. */
export function inviteMessage(opts: { groupName: string; link: string; code: string; expiresAt: string }) {
  const until = new Date(opts.expiresAt).toLocaleString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
  return [
    `Join "${opts.groupName}" on ${APP_NAME}.`,
    `1. Open ${opts.link}`,
    `2. Enter your code: ${opts.code}`,
    `The code works once, just for you, until ${until}.`,
  ].join("\n");
}
