/** Display helpers. All dates are shown in Indian time. */
const TZ = "Asia/Kolkata";

export function formatDate(d: Date | string | null | undefined): string {
  if (!d) return "—";
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: TZ }).format(new Date(d));
}

export function formatDateTime(d: Date | string | null | undefined): string {
  if (!d) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: TZ,
  }).format(new Date(d));
}

export function formatRupees(paise: number): string {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: paise % 100 ? 2 : 0 }).format(paise / 100);
}

export function humanize(value: string): string {
  return value.charAt(0) + value.slice(1).toLowerCase().replace(/_/g, " ");
}

/** Phone → wa.me number: digits only, Indian 10-digit numbers get the 91 prefix. */
export function waNumber(phone: string | null | undefined): string | null {
  const digits = (phone ?? "").replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  if (digits.length >= 11) return digits.replace(/^0+/, "");
  return null;
}

/** wa.me link, optionally with a pre-filled message. */
export function waLink(phone: string | null | undefined, text?: string): string | null {
  const n = waNumber(phone);
  if (!n) return null;
  return `https://wa.me/${n}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}

/** What members actually pay: nothing while payments are off, else task 1 is free and a plan unlocks the rest. */
export function pricingLabel(paymentsEnabled: boolean, plan?: { amountPaise: number; intervalMonths: number }): string {
  if (!paymentsEnabled) return "All tasks free";
  if (!plan) return "Task 1 free";
  return `Task 1 free · ${formatRupees(plan.amountPaise)}/${plan.intervalMonths === 1 ? "month" : `${plan.intervalMonths} months`} for all`;
}
