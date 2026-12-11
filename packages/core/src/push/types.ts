// Client-safe push types and defaults.
import type { NotifyPrefs } from "@timeo/db/schema";

export type { NotifyPrefs };

export const DEFAULT_NOTIFY_PREFS: NotifyPrefs = {
  blocks: true,
  blockLeadMin: 5,
  morning: true,
  morningMin: 7 * 60 + 30,
  workout: true,
  evening: true,
  eveningMin: 21 * 60 + 30,
  weekly: true,
  water: false,
};

export const withDefaults = (p: Partial<NotifyPrefs> | null | undefined): NotifyPrefs => ({ ...DEFAULT_NOTIFY_PREFS, ...(p ?? {}) });

/** A Firebase Installation ID, as the web SDK hands it out. Checked before it is stored. */
export const isFid = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9_-]{11,64}$/.test(v);

/** What the service worker receives and shows. */
export type PushPayload = {
  title: string;
  body?: string;
  /** where a tap takes you */
  url?: string;
  /** same tag replaces an older notification instead of stacking */
  tag?: string;
  /** notification icon, defaults to the app icon */
  icon?: string;
  /** shows without sound or vibration */
  silent?: boolean;
};
