/**
 * Browser side of the one-account-one-device rule.
 *
 * The device id is a random value kept in three places (cookie, localStorage,
 * IndexedDB). Whichever survives is copied back to the others, so clearing
 * one of them doesn't make the browser look new. A fingerprint (hash of
 * screen, GPU, fonts rendering, timezone, …) helps the server recognise the
 * device even if all three are wiped.
 */

const NAME = "th_device";
const VALID = /^[A-Za-z0-9-]{16,64}$/;

export type DeviceIdentity = { deviceKey: string; fingerprint: string; details: string };

function newKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16)); // works on plain http too, unlike randomUUID
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("").replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, "$1-$2-$3-$4-$5");
}

function readCookie(): string | null {
  const m = document.cookie.match(new RegExp(`(?:^|; )${NAME}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : null;
}

function writeCookie(value: string) {
  document.cookie = `${NAME}=${encodeURIComponent(value)}; path=/; max-age=${60 * 60 * 24 * 400}; SameSite=Lax`;
}

function readLocal(): string | null {
  try {
    return localStorage.getItem(NAME);
  } catch {
    return null;
  }
}

function writeLocal(value: string) {
  try {
    localStorage.setItem(NAME, value);
  } catch {
    // blocked storage — the other two copies still work
  }
}

function idb<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  return new Promise((resolve) => {
    try {
      const open = indexedDB.open("taskhub", 1);
      open.onupgradeneeded = () => open.result.createObjectStore("kv");
      open.onerror = () => resolve(null);
      open.onsuccess = () => {
        try {
          const req = run(open.result.transaction("kv", mode).objectStore("kv"));
          req.onsuccess = () => resolve(req.result ?? null);
          req.onerror = () => resolve(null);
        } catch {
          resolve(null);
        }
      };
    } catch {
      resolve(null);
    }
  });
}

async function sha256(text: string): Promise<string> {
  if (!crypto.subtle) return "";
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

function canvasSignal(): string {
  try {
    const c = document.createElement("canvas");
    c.width = 240;
    c.height = 60;
    const ctx = c.getContext("2d");
    if (!ctx) return "";
    ctx.textBaseline = "top";
    ctx.font = "16px Arial";
    ctx.fillStyle = "#f60";
    ctx.fillRect(100, 1, 62, 20);
    ctx.fillStyle = "#069";
    ctx.fillText("TaskHub device ✓ 123", 2, 15);
    ctx.fillStyle = "rgba(102, 204, 0, 0.7)";
    ctx.fillText("TaskHub device ✓ 123", 4, 17);
    return c.toDataURL();
  } catch {
    return "";
  }
}

function gpu(): string {
  try {
    const gl = document.createElement("canvas").getContext("webgl") as WebGLRenderingContext | null;
    if (!gl) return "";
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    return info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
  } catch {
    return "";
  }
}

export async function getDeviceIdentity(): Promise<DeviceIdentity> {
  const stored = await idb<string>("readonly", (s) => s.get(NAME) as IDBRequest<string>);
  const deviceKey = [readCookie(), readLocal(), stored].find((v): v is string => Boolean(v && VALID.test(v))) ?? newKey();
  writeCookie(deviceKey);
  writeLocal(deviceKey);
  void idb("readwrite", (s) => s.put(deviceKey, NAME));

  const nav = navigator as Navigator & { deviceMemory?: number };
  const details = {
    screen: `${screen.width}x${screen.height}@${window.devicePixelRatio}`,
    colorDepth: screen.colorDepth,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    languages: navigator.languages?.join(",") || navigator.language,
    platform: navigator.platform,
    cores: navigator.hardwareConcurrency,
    memoryGb: nav.deviceMemory,
    touch: navigator.maxTouchPoints,
    gpu: gpu(),
  };
  const fingerprint = await sha256([navigator.userAgent, JSON.stringify(details), canvasSignal()].join("||"));
  return { deviceKey, fingerprint, details: JSON.stringify(details) };
}
