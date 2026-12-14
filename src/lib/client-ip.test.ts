import { describe, expect, it } from "vitest";
import { clientIpFromHeaders, UNKNOWN_IP } from "./client-ip";

const h = (v: Record<string, string>) => new Headers(v);

describe("clientIpFromHeaders", () => {
  it("ignores a spoofed first X-Forwarded-For entry and uses the one our proxy added", () => {
    expect(clientIpFromHeaders(h({ "x-forwarded-for": "6.6.6.6, 203.0.113.7" }), 1)).toBe("203.0.113.7");
    expect(clientIpFromHeaders(h({ "x-forwarded-for": "6.6.6.6, 203.0.113.7, 10.0.0.2" }), 2)).toBe("203.0.113.7");
  });
  it("falls back to X-Real-IP, then to a shared bucket", () => {
    expect(clientIpFromHeaders(h({ "x-real-ip": "198.51.100.1" }), 1)).toBe("198.51.100.1");
    expect(clientIpFromHeaders(h({}), 1)).toBe(UNKNOWN_IP);
  });
  it("trusts no header when no proxy is configured", () => {
    expect(clientIpFromHeaders(h({ "x-forwarded-for": "1.2.3.4", "x-real-ip": "1.2.3.4" }), 0)).toBe(UNKNOWN_IP);
  });
  it("handles a chain shorter than the configured hops", () => {
    expect(clientIpFromHeaders(h({ "x-forwarded-for": "203.0.113.7" }), 2)).toBe("203.0.113.7");
  });
});
