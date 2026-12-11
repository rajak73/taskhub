import { headers } from "next/headers";
import { clientIpFromHeaders } from "@/lib/client-ip";
import { env } from "@/server/env";

/** The caller's IP for rate limits and login logs (see lib/client-ip.ts for the trust rules). */
export async function clientIp(): Promise<string> {
  return clientIpFromHeaders(await headers(), env().TRUSTED_PROXY_HOPS);
}
