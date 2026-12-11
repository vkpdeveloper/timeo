import type { z } from "zod";

/**
 * A tool Timi can call: a description, a zod input schema and the code that runs it.
 * Same shape the tool files have always used, with no model SDK behind it;
 * src/lib/ai/claude.ts turns these into Anthropic tool definitions.
 */
export type AppTool<S extends z.ZodType = z.ZodType, O = unknown> = {
  description: string;
  inputSchema: S;
  execute: (input: z.output<S>) => Promise<O> | O;
};

export function tool<S extends z.ZodType, O>(def: AppTool<S, O>): AppTool<S, O> {
  return def;
}
