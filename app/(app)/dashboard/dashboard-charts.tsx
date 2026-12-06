import Link from "next/link";
import {
  LOW_ATTENDANCE_THRESHOLD,
  type ClassStats,
  type StatusMix,
} from "@/lib/dashboard-insights";
import CollapsibleSection from "@/app/_components/collapsible-section";
import { tierFor, type Tier } from "@/lib/chart-tiers";
import { TierLegend } from "@/app/_components/chart-legend";
import { SessionTrendChart } from "./session-trend-chart";

const THRESHOLD_PCT = Math.round(LOW_ATTENDANCE_THRESHOLD * 100);

// Same navy/gold duotone gradient as the session chart's bars, laid
// horizontally. Literal class names so Tailwind's scanner generates them.
const HBAR_FILL: Record<Tier, string> = {
  good: "bg-linear-to-r from-chart-good to-slate",
  warning: "bg-linear-to-r from-chart-warning to-slate",
  critical: "bg-linear-to-r from-chart-critical to-gold/60",
};

/** Reason counts for the "Need attention" KPI tile, styled like the breakdown legends. */
export function AttentionBreakdown({
  items,
}: {
  items: { label: string; count: number }[];
}) {
  const visible = items.filter((i) => i.count > 0);
  if (visible.length === 0) {
    return <p className="mt-3 text-xs text-muted">All classes look healthy.</p>;
  }

  return (
    <ul className="mt-3 flex flex-col gap-1.5 text-xs text-muted">
      {visible.slice(0, 3).map((i) => (
        <li key={i.label} className="flex items-center gap-2">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-danger" />
          <span className="min-w-0 flex-1 truncate">{i.label}</span>
          <span className="font-mono font-medium tabular-nums text-ink">{i.count}</span>
        </li>
      ))}
    </ul>
  );
}

/** Up/down change in percentage points, with an arrow so it isn't color-only. */
export function DeltaChip({ previous, current, suffix }: { previous: number; current: number; suffix?: string }) {
  const pts = Math.round(current * 100) - Math.round(previous * 100);
  const tone =
    pts > 0 ? "bg-success/10 text-success-text" : pts < 0 ? "bg-danger/10 text-danger" : "bg-ink/5 text-muted";
  const arrow = pts > 0 ? "▲" : pts < 0 ? "▼" : "■";
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${tone}`}>
      <span aria-hidden="true" className="text-[8px]">
        {arrow}
      </span>
      {pts === 0 ? "No change" : `${pts > 0 ? "+" : ""}${pts} pts`}
      {suffix && <span className="font-normal opacity-80">{suffix}</span>}
    </span>
  );
}

const MIX_SEGMENTS: { key: keyof StatusMix; label: string; bg: string }[] = [
  { key: "present", label: "Present", bg: "bg-navy" },
  { key: "late", label: "Late", bg: "bg-slate" },
  { key: "excused", label: "Excused", bg: "bg-ink/20" },
  { key: "absent", label: "Absent", bg: "bg-gold" },
];

function StatusMixBar({ mix }: { mix: StatusMix }) {
  const total = MIX_SEGMENTS.reduce((sum, s) => sum + mix[s.key], 0);
  if (total === 0) return null;
  const visible = MIX_SEGMENTS.filter((s) => mix[s.key] > 0);

  return (
    <div>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <p className="text-sm font-medium text-ink/70">How check-ins turned out</p>
        <p className="text-xs text-muted tabular-nums">{total.toLocaleString()} expected check-ins</p>
      </div>
      <div className="flex h-3 w-full gap-[3px]" role="group" aria-label="Attendance status mix">
        {visible.map((s) => (
          <Link
            key={s.key}
            href={`/attendance?status=${s.key}`}
            className={`h-full rounded-[4px] transition hover:brightness-110 ${s.bg}`}
            style={{ width: `${(mix[s.key] / total) * 100}%`, minWidth: 6 }}
            title={`${s.label}: ${mix[s.key]} -- open the ${s.label.toLowerCase()} list`}
            aria-label={`${s.label}: ${mix[s.key]}`}
          />
        ))}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {MIX_SEGMENTS.map((s) => (
          <Link
            key={s.key}
            href={`/attendance?status=${s.key}`}
            className="rounded-lg bg-paper px-3 py-2 transition hover:bg-slate-light focus-visible:outline-2 focus-visible:outline-slate"
          >
            <span className="flex items-center gap-1.5 text-xs text-muted">
              <span className={`h-2 w-2 rounded-full ${s.bg}`} />
              {s.label}
            </span>
            <span className="mt-1 flex items-baseline gap-1.5">
              <span className="font-display text-xl font-semibold text-ink tabular-nums">
                {Math.round((mix[s.key] / total) * 100)}%
              </span>
              <span className="text-xs text-muted tabular-nums">{mix[s.key].toLocaleString()}</span>
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}

/**
 * Dashboard hero: attendance per week pooled across every active class, the
 * latest week as a headline number with its change from the week before,
 * and how every expected check-in turned out.
 */
export function AttendanceTrendCard({
  weekly,
  mix,
}: {
  weekly: { date: string; rate: number; sessions: number }[];
  mix: StatusMix;
}) {
  const latest = weekly.at(-1);
  const previous = weekly.at(-2);

  return (
    <section className="rounded-[10px] bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-ink">Attendance trend</h2>
          <p className="mt-0.5 text-sm text-muted">Weekly attendance across all your active classes.</p>
        </div>
        {latest && (
          <div className="text-right">
            <p className="text-xs text-muted">Latest week</p>
            <div className="mt-0.5 flex items-center justify-end gap-2">
              {previous && <DeltaChip previous={previous.rate} current={latest.rate} suffix=" vs prior" />}
              <span
                className={`font-display text-3xl font-semibold tabular-nums ${
                  latest.rate < LOW_ATTENDANCE_THRESHOLD ? "text-warning-text" : "text-ink"
                }`}
              >
                {Math.round(latest.rate * 100)}%
              </span>
            </div>
            <p className="text-xs text-muted tabular-nums">
              {latest.sessions} session{latest.sessions === 1 ? "" : "s"}
            </p>
          </div>
        )}
      </div>

      <div className="mt-2">
        <SessionTrendChart series={weekly} pointPrefix="Week of " pointHrefPrefix="/attendance?date=" />
      </div>

      {weekly.length > 0 && (
        <div className="mt-5 border-t border-line pt-5">
          <StatusMixBar mix={mix} />
        </div>
      )}
    </section>
  );
}

/**
 * Attendance rate per class as horizontal bars, lowest first so the
 * classes that need a look are on top, with the 75% bar marked on every
 * track. Each row links to the class.
 */
export function AttendanceByClassChart({ stats }: { stats: ClassStats[] }) {
  const rows = [...stats].sort((a, b) => {
    if (a.attendanceRate == null && b.attendanceRate == null) return 0;
    if (a.attendanceRate == null) return 1;
    if (b.attendanceRate == null) return -1;
    return a.attendanceRate - b.attendanceRate;
  });
  const hasNoData = rows.some((r) => r.attendanceRate == null);
  const below = rows.filter((r) => r.attendanceRate != null && r.attendanceRate < LOW_ATTENDANCE_THRESHOLD).length;

  return (
    <CollapsibleSection
      id="attendance-by-class"
      title="Attendance by class"
      subtitle={
        rows.length === 0
          ? undefined
          : below > 0
            ? `${below} of ${rows.length} classes below ${THRESHOLD_PCT}% — lowest first`
            : `Every class is at or above ${THRESHOLD_PCT}% — lowest first`
      }
      variant="primary"
    >
      {rows.length > 0 && (
        <div className="mb-2 flex justify-end">
          <TierLegend hasNoData={hasNoData} />
        </div>
      )}
      {rows.length === 0 ? (
        <p className="text-sm text-ink/60">No classes yet.</p>
      ) : (
        <ol className="flex flex-col">
          {rows.map((s) => {
            const rate = s.attendanceRate;
            const pct = rate == null ? null : Math.round(rate * 100);
            const tier = rate == null ? null : tierFor(rate);
            return (
              <li key={s.classRow.id}>
                <Link
                  href={`/dashboard/classes/${s.classRow.slug}`}
                  className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 rounded-lg px-2 py-2.5 transition-colors hover:bg-slate-light/50 focus-visible:outline-2 focus-visible:outline-slate sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_3.5rem]"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-ink group-hover:underline">
                      {s.classRow.name}
                    </span>
                    <span className="block truncate text-xs text-muted">
                      {s.studentCount} student{s.studentCount === 1 ? "" : "s"}
                      {s.lowAttendanceStudentCount > 0 && (
                        <span className="text-warning-text"> · {s.lowAttendanceStudentCount} below {THRESHOLD_PCT}%</span>
                      )}
                    </span>
                  </span>

                  <span className="relative col-span-2 row-start-2 h-2.5 rounded-[4px] bg-slate-light sm:col-span-1 sm:row-start-auto">
                    {pct != null && tier && (
                      <span
                        className={`absolute inset-y-0 left-0 rounded-[4px] ${HBAR_FILL[tier]}`}
                        style={{ width: `${Math.max(3, pct)}%` }}
                      />
                    )}
                    {/* 75% marker */}
                    <span
                      aria-hidden="true"
                      className="absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded-full bg-gold"
                      style={{ left: `${THRESHOLD_PCT}%` }}
                    />
                  </span>

                  <span
                    className={`col-start-2 row-start-1 text-right text-sm font-semibold tabular-nums sm:col-start-auto sm:row-start-auto ${
                      pct == null ? "font-normal text-muted" : tier === "critical" ? "text-warning-text" : "text-ink"
                    }`}
                  >
                    {pct == null ? "No data" : `${pct}%`}
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      )}
    </CollapsibleSection>
  );
}
