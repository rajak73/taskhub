/**
 * Picks the client IP from proxy headers without trusting anything the client
 * can write. Each proxy *appends* the address it saw to X-Forwarded-For, so the
 * only trustworthy entries are the last `trustedHops` ones (one per proxy you
 * run). The first entry is whatever the client sent and must never be used.
 *
 *   trustedHops = 1 (default): one proxy / platform edge in front (Vercel, Nginx, Cloudflare→app).
 *   trustedHops = 2: e.g. Cloudflare → Nginx → app.
 *   trustedHops = 0: no proxy; forwarded headers are ignored entirely.
 */
type HeaderReader = { get(name: string): string | null };

export const UNKNOWN_IP = "unknown";

export function clientIpFromHeaders(h: HeaderReader, trustedHops: number): string {
  if (trustedHops <= 0) return UNKNOWN_IP;
  const chain = (h.get("x-forwarded-for") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (chain.length > 0) {
    // Fewer entries than proxies means the request skipped a proxy; the oldest entry is the best we have.
    return chain[Math.max(0, chain.length - trustedHops)];
  }
  return h.get("x-real-ip")?.trim() || UNKNOWN_IP;
}
