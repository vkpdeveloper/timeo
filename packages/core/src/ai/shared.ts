// Client-safe AI types and labels.

/** Timi runs on Claude Haiku 5.5 through the Anthropic API, on each user's own key. */
export const DEFAULT_AI_MODEL = "claude-haiku-5-5";
export const AI_MODEL_NAME = "Claude Haiku 5.5";
/** Reasoning effort for every run. Medium is Haiku 5.5's own default. */
export const DEFAULT_AI_EFFORT: Effort = "medium";

/** Shown wherever Timi or an agent can't run because the user hasn't added a Claude key. */
export const NEEDS_KEY_MESSAGE = "Add your Claude API key in Settings → Assistant to use Timi.";
/** The status the run API answers with when the user has no key, so apps can prompt for one. */
export const NEEDS_KEY_STATUS = 409;

/** Shown while the Timeo server isn't configured: Timi only runs there, where users' keys can be opened. */
export const NO_SERVER_MESSAGE = "Timi isn't connected yet. It starts working once Timeo's server is live.";
export const NO_SERVER_STATUS = 503;

export type Effort = "low" | "medium" | "high" | "xhigh" | "max";

/** What a write tool returns alongside its own result: the rows it saved. */
export type SavedItem = { label: string; icon?: string };

/** A background assistant run as the history UI sees it. */
export type AssistantRun = {
  id: string;
  input: string;
  reply: string | null;
  status: "running" | "done" | "error";
  error: string | null;
  parts: import("@timeo/db/schema").AiPart[];
  saved: number;
  undone: boolean;
  model: string;
  ms: number | null;
  createdAt: number;
};

/** The signed-in user's own Claude key, as apps see it. The key itself never leaves the server. */
export type AiKeyStatus = {
  hasKey: boolean;
  last4: string | null;
  verifiedAt: number | null;
};
