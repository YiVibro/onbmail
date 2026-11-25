const DAY = 86_400_000;

// Near dates show weekday + time with seconds (matches the design); far dates show the date.
export function formatWhen(iso: string): string {
  const d = new Date(iso);
  if (Math.abs(d.getTime() - Date.now()) < 6 * DAY) {
    return d.toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit", second: "2-digit" });
  }
  return d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

export function formatFull(iso: string): string {
  return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "medium" });
}

// Value format required by <input type="datetime-local"> (local time, no timezone)
export function toLocalInput(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const isEmail = (s: string) => EMAIL_RE.test(s);
