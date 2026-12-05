import Link from "next/link";
import { Card } from "@/app/_components/card";
import { TileIcon } from "@/app/_components/tile-icon";
import type { Period } from "@/lib/types";

const ICON_CALENDAR_ALERT = "M3 4.5h10v9H3zM3 7.5h10M5.5 2.5v3M10.5 2.5v3M8 9.5v1.5M8 12.4v.1";

export type AttendanceGap = { period: Period; label: string; reason: string };

// A term with no class dates gets no real attendance grade -- under the
// DHVSU rules that's the floor grade for everyone, which silently costs
// points (a forgotten term cutoff, or attendance not taken that term).
// Says why, what it does to grades under this class's rules, and where to
// fix it.
export default function AttendanceGapNotice({
  gaps,
  effect,
  attendanceHref,
  onOpenSetup,
}: {
  gaps: AttendanceGap[];
  effect: string;
  attendanceHref: string;
  onOpenSetup: () => void;
}) {
  const names = gaps.map((g) => g.label).join(" and ");
  return (
    <Card variant="accent" className="mb-4">
      <div className="flex items-start gap-3">
        <TileIcon path={ICON_CALENDAR_ALERT} tone="warning" />
        <div className="min-w-0">
          <h2 className="font-display text-lg font-semibold text-ink">
            {names} {gaps.length === 1 ? "has" : "have"} no attendance dates
          </h2>
          <ul className="mt-1 flex flex-col gap-0.5 text-sm text-muted">
            {gaps.map((g) => (
              <li key={g.period}>
                <span className="font-medium text-ink">{g.label}:</span> {g.reason}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-sm text-ink">{effect}</p>
          <div className="mt-3 flex flex-wrap items-center gap-4 text-sm">
            <button
              type="button"
              onClick={onOpenSetup}
              className="font-medium text-slate underline underline-offset-2 hover:text-ink"
            >
              Check the term cutoff and attendance rules in Setup
            </button>
            <Link
              href={attendanceHref}
              className="font-medium text-slate underline underline-offset-2 hover:text-ink"
            >
              Mark attendance for a date
            </Link>
          </div>
        </div>
      </div>
    </Card>
  );
}
