import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

// Reads TURSO_* from the web app's .env.local or a .env next to this file; real env wins.
config({ path: ["../../apps/web/.env.local", ".env.local", ".env"], quiet: true });

export default defineConfig({
  schema: "./src/schema.ts",
  out: "./drizzle",
  dialect: "turso",
  dbCredentials: {
    url: process.env.TURSO_DATABASE_URL!,
    authToken: process.env.TURSO_AUTH_TOKEN,
  },
});
