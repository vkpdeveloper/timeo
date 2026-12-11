import { z } from "zod";

/** The Timeo server's settings, checked once at start so a missing value fails loudly. */
const schema = z.object({
  NODE_ENV: z.string().default("production"),
  PORT: z.coerce.number().int().positive().default(8787),
  REDIS_URL: z.string().url(),
  TURSO_DATABASE_URL: z.string().min(1),
  /** Where the Next app runs; the only origins allowed to call the API from a browser. */
  APP_ORIGINS: z
    .string()
    .default("https://timeo.ordinity.com")
    .transform((s) => s.split(",").map((o) => o.trim()).filter(Boolean)),
  /** Optional: serve HTTPS straight from Bun with these PEM files (no proxy container). */
  TLS_CERT_FILE: z.string().optional(),
  TLS_KEY_FILE: z.string().optional(),
  /** How many assistant runs one worker process runs at once. */
  WORKER_CONCURRENCY: z.coerce.number().int().positive().default(8),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error("Timeo server: bad environment\n" + parsed.error.issues.map((i) => `- ${i.path.join(".")}: ${i.message}`).join("\n"));
  process.exit(1);
}

export const env = parsed.data;

/** Warn about settings that are optional but change behaviour. */
export function warnAboutEnv(proc: string) {
  if (!process.env.AI_KEY_ENCRYPTION_KEY)
    console.warn(`[${proc}] AI_KEY_ENCRYPTION_KEY is not set: users can't save a Claude key, so Timi can't run for anyone.`);
  if (!process.env.FIREBASE_PRIVATE_KEY) console.warn(`[${proc}] Firebase is not set up (FIREBASE_*): no push notifications.`);
}
