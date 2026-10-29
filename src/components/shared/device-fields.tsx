"use client";

import { useEffect, useState } from "react";
import { getDeviceIdentity, type DeviceIdentity } from "@/lib/device-identity";

/** Hidden inputs that tell the server which device a login/sign-up comes from. */
export function DeviceFields() {
  const [id, setId] = useState<DeviceIdentity>({ deviceKey: "", fingerprint: "", details: "" });
  useEffect(() => {
    getDeviceIdentity()
      .then(setId)
      .catch(() => undefined);
  }, []);
  return (
    <>
      <input type="hidden" name="deviceKey" value={id.deviceKey} />
      <input type="hidden" name="fingerprint" value={id.fingerprint} />
      <input type="hidden" name="deviceDetails" value={id.details} />
    </>
  );
}

export function DevicePrivacyNote() {
  return (
    <p className="mt-4 text-center text-xs text-ink-500">
      🔒 Security ke liye hum is device ki jaankari (browser, screen, IP) save karte hain. Ek account ek hi device pe chalta hai.
    </p>
  );
}
