import { CODE_ALPHABET } from "@/lib/config";

/** Characters people often type by mistake that no code ever uses. */
const NEVER_USED = "O0I1";

/**
 * Tidy what someone typed or pasted into a code box. Spaces, dashes and dots are dropped and
 * letters become capitals. Characters a code never uses (O, 0, I, 1) are reported, not guessed.
 */
export function readCode(raw: string): { code: string; confusable: boolean; other: boolean } {
  const upper = raw.toUpperCase().replace(/[\s\-_.]/g, "");
  let code = "";
  let confusable = false;
  let other = false;
  for (const ch of upper) {
    if (CODE_ALPHABET.includes(ch)) code += ch;
    else if (NEVER_USED.includes(ch)) confusable = true;
    else other = true;
  }
  return { code, confusable, other };
}

/** Find the invite token (and who sent it) in a pasted group link or a whole invite message. */
export function readInviteLink(raw: string): { token: string; by: string | null } | null {
  const m = raw.match(/\/j\/([A-Za-z0-9_-]+)(\?[^\s#]*)?/);
  if (!m) return null;
  const by = (m[2] ?? "").match(/[?&]by=([0-9a-fA-F-]{36})/);
  return { token: m[1], by: by ? by[1] : null };
}

/** The code in a pasted invite message ("Enter your code: ABC123"), if there is one. */
export function readInviteMessageCode(raw: string): string | null {
  const m = raw.match(/code:\s*([A-Za-z0-9]{6})\b/i);
  return m ? m[1].toUpperCase() : null;
}

/** Help under a code box: "8 characters, 5 so far". Null once the length is right. */
export function codeProgress(length: number, want: number): string | null {
  if (length === 0) return `${want} characters`;
  if (length < want) return `${want} characters, ${length} so far`;
  if (length > want) return `${want} characters, that's ${length}`;
  return null;
}
