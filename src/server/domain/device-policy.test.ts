import { describe, expect, it } from "vitest";
import { decideLogin, deviceLabel, type DeviceFacts } from "./device-policy";

const facts = (over: Partial<DeviceFacts> = {}): DeviceFacts => ({
  isAdmin: false,
  deviceBanned: false,
  fingerprintMatchesBanned: false,
  linkStatus: null,
  hasOtherActiveDevice: false,
  usedByOtherAccount: false,
  ...over,
});

describe("decideLogin", () => {
  it("binds the first device and allows it afterwards", () => {
    expect(decideLogin(facts())).toBe("BIND");
    expect(decideLogin(facts({ linkStatus: "ACTIVE" }))).toBe("ALLOW");
  });

  it("locks on a second device", () => {
    expect(decideLogin(facts({ hasOtherActiveDevice: true }))).toBe("NEW_DEVICE");
    // still pending (admin hasn't decided) → stays locked
    expect(decideLogin(facts({ linkStatus: "PENDING" }))).toBe("NEW_DEVICE");
  });

  it("locks when the device belongs to another account", () => {
    expect(decideLogin(facts({ usedByOtherAccount: true }))).toBe("SHARED_DEVICE");
  });

  it("bans beat everything for members; admins are never locked", () => {
    expect(decideLogin(facts({ deviceBanned: true, linkStatus: "ACTIVE" }))).toBe("DEVICE_BANNED");
    expect(decideLogin(facts({ fingerprintMatchesBanned: true, linkStatus: "ACTIVE" }))).toBe("BANNED_LOOKALIKE");
    expect(decideLogin(facts({ isAdmin: true, deviceBanned: true, hasOtherActiveDevice: true }))).toBe("ALLOW");
  });

  it("respects an admin block on this device", () => {
    expect(decideLogin(facts({ linkStatus: "BLOCKED" }))).toBe("DEVICE_BLOCKED");
  });
});

describe("deviceLabel", () => {
  it("names browser and OS", () => {
    expect(deviceLabel("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36")).toBe(
      "Chrome on macOS",
    );
    expect(deviceLabel("Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:131.0) Gecko/20100101 Firefox/131.0")).toBe("Firefox on Windows");
    expect(deviceLabel(null)).toBe("Browser on unknown OS");
  });
});
