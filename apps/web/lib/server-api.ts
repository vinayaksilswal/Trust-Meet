// Server-side reads of public API data (community names for page titles and share previews).
// Mirrors the proxy's target resolution so it works locally and on Vercel.

export async function serverApi<T>(path: string, revalidate = 60): Promise<T | null> {
  const deployed = process.env.VERCEL === "1" && process.env.VERCEL_ENV !== "development";
  const configured = process.env.TRUST_MEET_API_URL ?? (deployed ? undefined : process.env.CONVIYA_API_URL ?? "http://127.0.0.1:8000");
  if (!configured) return null;
  const base = new URL(configured);
  if (!base.pathname.endsWith("/")) base.pathname += "/";
  const headers = new Headers();
  const secret = process.env.TRUST_MEET_WEB_PROXY_SECRET;
  if (secret) headers.set("x-trust-meet-proxy-key", secret);
  try {
    const response = await fetch(new URL(path.replace(/^\//, ""), base), {
      headers, next: { revalidate }, signal: AbortSignal.timeout(5000), redirect: "error",
    });
    return response.ok ? await response.json() as T : null;
  } catch {
    return null;
  }
}
