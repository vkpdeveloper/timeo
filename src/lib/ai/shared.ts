// Client-safe AI types and labels.

/** Timi runs on Claude Haiku 5.5 through the Anthropic API, for every user and feature. */
export const DEFAULT_AI_MODEL = "claude-haiku-5-5";
export const AI_MODEL_NAME = "Claude Haiku 5.5";
/** Reasoning effort for every run. Medium is Haiku 5.5's own default. */
export const DEFAULT_AI_EFFORT: Effort = "medium";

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
  parts: import("@/db/schema").AiPart[];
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
