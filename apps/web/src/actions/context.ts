"use server";

import { requireUser } from "@/lib/auth";
import { getGoalOptions } from "@timeo/core/queries";

export type GoalOption = { id: string; title: string; color: string; tier: string };

/** Data client components need to render pickers (goals, today). */
export async function getPickerContext(): Promise<{ today: string; timezone: string; goals: GoalOption[] }> {
  const user = await requireUser();
  return { today: user.today, timezone: user.timezone, goals: await getGoalOptions(user.id) };
}
