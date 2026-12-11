import "server-only";
import data from "./exercise-catalog.json";
import type { CatalogEntry } from "./exercise-catalog";
import { EXERCISE_LIBRARY } from "./fitness-library";

export const CATALOG = data as CatalogEntry[];
const byId = new Map(CATALOG.map((e) => [e.id, e]));
const key = (s: string) => s.trim().toLowerCase();
// Common names that the library spells differently
const ALIASES: Record<string, string> = {
  "barbell row": "bent-over-barbell-row",
  "incline dumbbell chest press": "incline-dumbbell-press",
  "alternating hammer curl": "alternate-hammer-curl",
  "overhead cable triceps extension": "cable-rope-overhead-triceps-extension",
  "low-to-high cable fly": "low-cable-crossover",
  "rope triceps pushdown": "triceps-pushdown-rope-attachment",
  "cable triceps extension": "triceps-pushdown",
  "chest-supported row": "dumbbell-incline-row",
  "reverse pec deck": "reverse-machine-flyes",
  "neutral-grip lat pulldown": "v-bar-pulldown",
  "dumbbell lateral raise": "side-lateral-raise",
  "standing calf raise": "standing-calf-raises",
  "dumbbell romanian deadlift": "stiff-legged-dumbbell-deadlift",
  "bulgarian split squat": "split-squat-with-dumbbells",
  "lying leg curl": "lying-leg-curls",
  "hip abduction": "thigh-abductor",
};
const byName = new Map<string, string>([
  ...CATALOG.map((e) => [key(e.name), e.id] as const),
  ...EXERCISE_LIBRARY.filter((e) => e.catalog).map((e) => [key(e.name), e.catalog!] as const),
  ...Object.entries(ALIASES),
]);

export const catalogEntry = (id: string | null | undefined) => (id ? byId.get(id) : undefined);

/** The catalogue entry an exercise name means, when the name says so exactly. */
export const catalogIdFor = (name: string) => byName.get(key(name)) ?? null;
