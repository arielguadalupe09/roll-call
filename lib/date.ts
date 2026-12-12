export function todayLocalDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

// One "Dec 5, 2026" / "Sat, Dec 5, 2026" format for every user-visible
// school date, so dates don't show up as "2026-12-05" on one page and
// "12/5/2026" on another. The input is a "YYYY-MM-DD" school date, read as
// a local date (not UTC midnight, which would show the day before west of
// UTC). The locale is pinned like formatTime12h so server and client agree.
export function formatDateLabel(iso: string, options: { weekday?: boolean } = {}): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString("en-US", {
    ...(options.weekday ? { weekday: "short" } : {}),
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
