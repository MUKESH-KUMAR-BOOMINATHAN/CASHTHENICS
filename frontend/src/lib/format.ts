/** Money and date formatting for India: ₹ and 1,25,000 grouping. */

const inr0 = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const inr2 = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function toNum(v: string | number | null | undefined): number {
  if (v === null || v === undefined || v === "") return 0;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
}

/** ₹1,25,000 — paise shown only when present. */
export function rupees(v: string | number | null | undefined, opts: { paise?: boolean } = {}): string {
  const n = toNum(v);
  const abs = Math.abs(n);
  const hasPaise = Math.round(abs * 100) % 100 !== 0;
  const body = opts.paise || hasPaise ? inr2.format(abs) : inr0.format(abs);
  return `${n < 0 ? "−" : ""}₹${body}`;
}

/** Short form for tight spaces: ₹1.2L, ₹45k, ₹980. */
export function rupeesShort(v: string | number): string {
  const n = Math.abs(toNum(v));
  if (n >= 1_00_00_000) return `₹${trim(n / 1_00_00_000)}Cr`;
  if (n >= 1_00_000) return `₹${trim(n / 1_00_000)}L`;
  if (n >= 1_000) return `₹${trim(n / 1_000)}k`;
  return `₹${Math.round(n)}`;
}

function trim(x: number): string {
  return x >= 10 ? Math.round(x).toString() : x.toFixed(1).replace(/\.0$/, "");
}

/** Clean user-typed amount: keeps digits and one dot, max 2 decimals. */
export function cleanAmountInput(raw: string): string {
  let s = raw.replace(/[^\d.]/g, "");
  const dot = s.indexOf(".");
  if (dot !== -1) s = s.slice(0, dot + 1) + s.slice(dot + 1).replace(/\./g, "").slice(0, 2);
  s = s.replace(/^0+(?=\d)/, "");
  return s.slice(0, 10);
}

export function isoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function parseISO(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** Use the profile-local calendar date from the dashboard, independent of payday. */
export function showMonthEndWrapped(today: string): boolean {
  return parseISO(today).getDate() >= 26;
}

export function addDays(iso: string, n: number): string {
  const d = parseISO(iso);
  d.setDate(d.getDate() + n);
  return isoDate(d);
}

/** "Today", "Yesterday", "Mon, 17 Nov". */
export function friendlyDate(iso: string, todayIso: string): string {
  if (iso === todayIso) return "Today";
  if (iso === addDays(todayIso, -1)) return "Yesterday";
  return parseISO(iso).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
}

export function shortDate(iso: string): string {
  return parseISO(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export function weekdayLetter(iso: string): string {
  return parseISO(iso).toLocaleDateString("en-IN", { weekday: "narrow" });
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** Offline banner suffix: " · showing what was saved at 10:42", or "on 23 Dec, 10:42" for an older copy. */
export function savedAtLabel(ts: number | null, now: Date = new Date()): string {
  if (!ts) return "";
  const d = new Date(ts);
  const time = d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
  if (d.toDateString() === now.toDateString()) return ` · showing what was saved at ${time}`;
  return ` · showing what was saved on ${d.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}, ${time}`;
}
