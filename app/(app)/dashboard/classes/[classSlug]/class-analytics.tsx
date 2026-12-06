import { LOW_ATTENDANCE_THRESHOLD, type ClassStats, type Insight } from "@/lib/dashboard-insights";
import { SessionTrendChart } from "../../session-trend-chart";
import { StatusRing } from "@/app/_components/status-ring";

export default function ClassAnalytics({
  stats,
  insights,
  sessionSeries,
  lowAttendanceNames,
  classSlug,
}: {
  stats: ClassStats;
  insights: Insight[];
  sessionSeries: { date: string; rate: number }[];
  lowAttendanceNames: string[];
  classSlug: string;
}) {
  const trend = stats.weekTrend;

  const thresholdPct = Math.round(LOW_ATTENDANCE_THRESHOLD * 100);

  return (
    // One short row (about 3 inches tall): the average on the left, the
    // per-session chart in the middle, insights and who's below the
    // threshold on the right -- instead of stacking them into a tall card.
    <div className="mt-6 rounded-[10px] border border-line bg-card p-5">
      <div className="grid gap-6 lg:grid-cols-[12rem_minmax(0,1fr)_16rem]">
        <div>
          <p className="font-display text-lg font-semibold text-ink">Class analytics</p>
          <div className="mt-4 flex items-center gap-3">
            <StatusRing rate={stats.attendanceRate} />
            <div>
              <p className="text-sm text-ink/70">Average attendance</p>
              {trend && (
                <p className="mt-0.5 font-mono text-xs text-ink/50">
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
          {lowAttendanceNames.length > 0 ? (
            <div className="min-h-0">
              <p className="text-xs text-muted">Below {thresholdPct}% attendance</p>
              <ul className="mt-1 max-h-28 overflow-y-auto text-ink">
                {lowAttendanceNames.map((name, i) => (
                  <li key={i} className="truncate py-0.5">
                    {name}
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            insights.length === 0 && <p className="text-muted">No students below {thresholdPct}% attendance.</p>
          )}
        </div>
      </div>
    </div>
  );
}
