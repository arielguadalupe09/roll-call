import { LOW_ATTENDANCE_THRESHOLD, type ClassStats, type Insight } from "@/lib/dashboard-insights";
import { SessionTrendChart } from "../../session-trend-chart";
import { StatusRing } from "@/app/_components/status-ring";
import { formatMissed, type AbsenceRisk } from "@/lib/absence-risk";
import FaRemindButton from "./fa-remind-button";

export default function ClassAnalytics({
  stats,
  insights,
  sessionSeries,
  lowAttendance,
  absenceWarnings = [],
  reminders = {},
  classSlug,
}: {
  // Per student: whether they have an email, and when they were last sent
  // an FA reminder (fa_reminders, migration 0052).
  reminders?: Record<string, { hasEmail: boolean; lastSent: string | null }>;
  // At or one absence from "Failure due to Absences" (lib/absence-risk.ts).
  absenceWarnings?: AbsenceRisk[];
  stats: ClassStats;
  insights: Insight[];
  sessionSeries: { date: string; rate: number }[];
  // Lowest attendance first.
  lowAttendance: { id: string; name: string; rate: number }[];
  classSlug: string;
}) {
  const trend = stats.weekTrend;

  const thresholdPct = Math.round(LOW_ATTENDANCE_THRESHOLD * 100);

  return (
    // One short row (about 3 inches tall): the average on the left, the
    // per-session chart in the middle, insights and who's below the
    // threshold on the right -- instead of stacking them into a tall card.
    <div className="mt-6 rounded-[14px] border border-line bg-card p-5">
      <div className="grid gap-6 lg:grid-cols-[12rem_minmax(0,1fr)_16rem]">
        <div>
          <p className="text-lg font-semibold text-ink">Class Analytics</p>
          <div className="mt-4 flex items-center gap-3">
            <StatusRing rate={stats.attendanceRate} />
            <div>
              <p className="text-sm text-muted">Average attendance</p>
              {trend && (
                <p className="mt-0.5 font-mono text-xs text-muted">
                  {Math.round(trend.previous * 100)}% → {Math.round(trend.current * 100)}% this week
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="min-w-0">
          <SessionTrendChart
            series={sessionSeries}
            title="Attendance per session"
            pointHrefPrefix={`/attendance/${classSlug}?date=`}
            compact
          />
        </div>

        <div className="flex min-w-0 flex-col gap-3 text-sm lg:border-l lg:border-line lg:pl-6">
          {insights.length > 0 && (
            <ul className="flex flex-col gap-2">
              {insights.map((insight, i) => (
                <li key={i} className="flex items-start gap-2 text-ink">
                  <span
                    className={`mt-1.5 block h-2 w-2 shrink-0 rounded-full ${
                      insight.severity === "warning" ? "bg-danger" : "bg-success"
                    }`}
                  />
                  {insight.text}
                </li>
              ))}
            </ul>
          )}
          {absenceWarnings.length > 0 && (
            <div className="min-h-0">
              <p className="flex items-baseline justify-between text-xs text-muted">
                <span>Failure due to absences</span>
                <span>{absenceWarnings.length}</span>
              </p>
              <ul className="mt-1.5 max-h-28 divide-y divide-line/70 overflow-y-auto pr-1 text-ink">
                {absenceWarnings.map((s) => (
                  <li
                    key={s.id}
                    className="flex items-center gap-2 py-1.5"
                    title={`${formatMissed(s.missed)} absence${s.missed === 1 ? "" : "s"} of ${s.classDates} class dates (lates count as 1/3)`}
                  >
                    <span className="min-w-0 flex-1 truncate">{s.name}</span>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${
                        s.level === "fa" ? "bg-danger/10 text-danger" : "bg-gold-soft text-ink"
                      }`}
                    >
                      {s.level === "fa" ? "FA" : "1 more = FA"}
                    </span>
                    {s.level === "next" && (
                      <FaRemindButton
                        studentId={s.id}
                        studentName={s.name}
                        hasEmail={reminders[s.id]?.hasEmail ?? false}
                        lastSent={reminders[s.id]?.lastSent ?? null}
                      />
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {lowAttendance.length > 0 ? (
            <div className="min-h-0">
              <p className="flex items-baseline justify-between text-xs text-muted">
                <span>Below {thresholdPct}% attendance</span>
                <span>{lowAttendance.length}</span>
              </p>
              {/* Numbered, name left and rate right; scrolls past ~6 names
                  so a long list doesn't stretch the card. */}
              <ol className="mt-1.5 max-h-40 divide-y divide-line/70 overflow-y-auto pr-1 text-ink">
                {lowAttendance.map((s, i) => (
                  <li key={s.id} className="flex items-center gap-2 py-1.5">
                    <span className="w-5 shrink-0 text-right text-xs tabular-nums text-muted">{i + 1}.</span>
                    <span className="min-w-0 flex-1 truncate" title={s.name}>
                      {s.name}
                    </span>
                    <span className="shrink-0 rounded-full bg-danger/10 px-2 py-0.5 text-xs font-medium tabular-nums text-danger">
                      {Math.round(s.rate * 100)}%
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          ) : (
            insights.length === 0 && <p className="text-muted">No students below {thresholdPct}% attendance.</p>
          )}
        </div>
      </div>
    </div>
  );
}
