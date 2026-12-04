/** Product-wide constants. The product name lives here and nowhere else. */
export const APP_NAME = "Movie Club";
export const APP_TAGLINE = "Recommend films, take turns to choose, watch, then rate and talk.";

/** Default country for streaming data and certificates (PRD 8.18). */
export const DEFAULT_COUNTRY = "IN";

/** Personal invite codes: 6 characters, no 0/O or 1/I (PRD 8.2). */
export const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const CODE_LENGTH = 6;
/** Device codes (Profile > Add another device) and admin recovery codes: 8 characters, same alphabet. */
export const MEMBER_CODE_LENGTH = 8;
export const CODE_EXPIRY_CHOICES = [24, 48, 168] as const;
export const DEFAULT_CODE_EXPIRY_HOURS = 48;
export const MAX_CODE_ATTEMPTS_PER_HOUR = 5;
export const DEVICE_CODE_MINUTES = 10;

export const NAME_MIN = 2;
export const NAME_MAX = 30;
export const GROUP_NAME_MIN = 2;
export const GROUP_NAME_MAX = 40;
export const TAGLINE_MAX = 80;
