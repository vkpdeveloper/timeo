import "server-only";

/*
 * Calls from the Next app to the Timeo server (server/ in this repo), made on
 * the signed-in user's behalf with their session token as a bearer token.
 * TIMEO_API_URL is unset until the server is running; callers fall back then.
 */

export const timeoApiUrl = () => process.env.TIMEO_API_URL?.trim().replace(/\/+$/, "") || null;

export async function timeoApi(path: string, token: string, init: RequestInit = {}) {
  const base = timeoApiUrl();
  if (!base) throw new Error("TIMEO_API_URL is not set");
  const headers = new Headers(init.headers);
  headers.set("authorization", `Bearer ${token}`);
  if (init.body) headers.set("content-type", "application/json");
  return fetch(`${base}${path}`, { ...init, headers, cache: "no-store", signal: init.signal ?? AbortSignal.timeout(20_000) });
}
