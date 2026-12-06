"use client";

import { useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import gsap from "gsap";
import { LOW_ATTENDANCE_THRESHOLD } from "@/lib/dashboard-insights";
import { tierFor, type Tier } from "@/lib/chart-tiers";
import { TierLegend } from "@/app/_components/chart-legend";

function shortDate(date: string): string {
  return new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

const GRIDLINES = [0, 25, 50, 100];

// Each point gets an equal column, capped so a few points sit as a compact,
// centered group (bar ~55% of its column, max 24px) instead of spreading
// across the whole plot. The x-axis reuses the same columns so dates stay
// under their bars.
const COLUMN_MAX = "max-w-12";

// Same navy/gold duotone as TIER_BG (lib/chart-tiers.ts), as bars (rounded tops, near-square base) with
// a vertical gradient: full tone at the baseline, fading lighter toward the
// cap. Literal class names so Tailwind's scanner generates them.
const BAR_FILL: Record<Tier, string> = {
  good: "bg-linear-to-t from-chart-good to-slate",
  warning: "bg-linear-to-t from-chart-warning to-slate",
  critical: "bg-linear-to-t from-chart-critical to-gold/55",
};

const BADGE: Record<Tier, string> = {
  good: "bg-navy text-card",
  warning: "bg-navy text-card",
  critical: "bg-gold text-navy",
};

const BADGE_ARROW: Record<Tier, string> = {
  good: "border-t-navy",
  warning: "border-t-navy",
  critical: "border-t-gold",
};

/** Indices that get a date under them: first, last, and evenly spaced between. */
function tickIndices(count: number, maxTicks = 6): Set<number> {
  if (count <= maxTicks) return new Set(Array.from({ length: count }, (_, i) => i));
  const step = Math.ceil((count - 1) / (maxTicks - 1));
  const ticks = new Set<number>([0, count - 1]);
  // Skip a tick that would crowd the last label.
  for (let i = step; i < count - 1 - step / 2; i += step) ticks.add(i);
  return ticks;
}

/**
 * Per-session attendance as slim gradient bars (navy = meeting the 75%
 * bar, gold = below it) on faint dashed gridlines, with the threshold as a
 * dashed gold line. One bar is always "active" -- the latest session by
 * default, or whichever the pointer/keyboard focus is on -- and carries a
 * floating value badge, a ring on its cap, and a highlighted date; the rest
 * soften. Bars grow in on mount (skipped under prefers-reduced-motion).
 * With pointHrefPrefix, each bar is a link to that date (prefix + date),
 * and the badge names the date as well as the rate.
 */
export function SessionTrendChart({
  series,
  title,
  pointPrefix = "",
  pointHrefPrefix,
  compact = false,
}: {
  series: { date: string; rate: number }[];
  // A shorter plot, e.g. the class page's analytics card (kept to ~3 in).
  compact?: boolean;
  title?: string;
  // Read before each point's date by screen readers, e.g. "Week of ".
  pointPrefix?: string;
  // e.g. "/attendance/<class>?date=": makes each bar open that date.
  pointHrefPrefix?: string;
}) {
  const plotRef = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState<number | null>(null);

  useLayoutEffect(() => {
    if (!plotRef.current) return;
    const mm = gsap.matchMedia(plotRef);
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      gsap.from("[data-session-bar]", {
        scaleY: 0,
        transformOrigin: "bottom center",
        duration: 0.7,
        stagger: 0.03,
        ease: "power3.out",
      });
      gsap.from("[data-session-badge]", { autoAlpha: 0, y: 6, duration: 0.3, delay: 0.5 });
    });
    return () => mm.revert();
  }, [series]);

  const header = (
    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
      {title ? <p className="text-sm font-medium text-ink/70">{title}</p> : <span />}
      {series.length > 0 && <TierLegend />}
    </div>
  );

  if (series.length === 0) {
    return (
      <div>
        {header}
        <p className="text-sm text-ink/60">No sessions recorded yet.</p>
      </div>
    );
  }

  const thresholdPct = Math.round(LOW_ATTENDANCE_THRESHOLD * 100);
  const ticks = tickIndices(series.length);
  const active = hovered ?? series.length - 1;

  return (
    <div>
      {header}
      {/* pt leaves room for the badge above a 100% bar */}
      <div ref={plotRef} className={`flex gap-3 ${compact ? "pt-8" : "pt-10"}`}>
        {/* Y axis */}
        <div aria-hidden="true" className={`relative ${compact ? "h-28" : "h-40"} w-8 shrink-0 text-[10px] leading-none text-ink/35`}>
          {GRIDLINES.map((g) => (
            <span key={g} className="absolute right-0 translate-y-1/2 tabular-nums" style={{ bottom: `${g}%` }}>
              {g}%
            </span>
          ))}
        </div>

        <div className="min-w-0 flex-1">
          <div className={`relative ${compact ? "h-28" : "h-40"}`}>
            {GRIDLINES.map((g) => (
              <div
                key={g}
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 border-t border-dashed border-line"
                style={{ bottom: `${g}%` }}
              />
            ))}

            {/* 75% threshold */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 border-t border-dashed border-gold/80"
              style={{ bottom: `${thresholdPct}%` }}
            >
              <span className="absolute -left-3 -translate-x-full -translate-y-1/2 text-[10px] font-semibold leading-none text-warning-text">
                {thresholdPct}%
              </span>
            </div>

            <div
              className="relative flex h-full items-end justify-center"
              // Links inside role="img" would be hidden from screen readers.
              role={pointHrefPrefix ? "group" : "img"}
              aria-label={`Attendance rate per session, ${series.length} sessions`}
              onMouseLeave={() => setHovered(null)}
            >
              {series.map((point, i) => {
                const pct = Math.round(point.rate * 100);
                const tier = tierFor(point.rate);
                const isActive = i === active;
                const height = Math.max(4, pct);
                const columnProps = {
                  "aria-label": `${pointPrefix}${shortDate(point.date)}: ${pct}% present${
                    pointHrefPrefix ? ". Open this date's attendance" : ""
                  }`,
                  className: `relative flex h-full min-w-0 flex-1 items-end justify-center outline-none ${
                    pointHrefPrefix ? "cursor-pointer" : "cursor-default"
                  } ${COLUMN_MAX}`,
                  onMouseEnter: () => setHovered(i),
                  onFocus: () => setHovered(i),
                  onBlur: () => setHovered(null),
                };
                const inner = (
                  <>
                    <div
                      data-session-bar
                      className={`w-[55%] min-w-1 max-w-6 rounded-t-md rounded-b-[2px] transition-[opacity,box-shadow] duration-200 ${BAR_FILL[tier]} ${
                        isActive ? "opacity-100 shadow-[0_6px_16px_-6px_rgba(20,33,61,0.55)]" : "opacity-45"
                      }`}
                      style={{ height: `${height}%` }}
                    />

                    {isActive && (
                      <>
                        {/* cap ring */}
                        <span
                          aria-hidden="true"
                          className={`pointer-events-none absolute left-1/2 z-[2] h-2.5 w-2.5 -translate-x-1/2 translate-y-1/2 rounded-full border-2 bg-card ${
                            tier === "critical" ? "border-gold" : "border-navy"
                          }`}
                          style={{ bottom: `calc(${height}% - 5px)` }}
                        />
                        {/* floating value badge */}
                        <div
                          data-session-badge
                          aria-hidden="true"
                          className="pointer-events-none absolute left-1/2 z-[3] -translate-x-1/2"
                          style={{ bottom: `calc(${height}% + 10px)` }}
                        >
                          <div
                            className={`whitespace-nowrap rounded-full px-2.5 py-1 text-center text-[11px] font-semibold leading-none tabular-nums shadow-md ${BADGE[tier]}`}
                          >
                            {pointHrefPrefix ? `${shortDate(point.date)} · ${pct}%` : `${pct}%`}
                          </div>
                          <div
                            className={`mx-auto h-0 w-0 border-x-[5px] border-t-[5px] border-x-transparent ${BADGE_ARROW[tier]}`}
                          />
                        </div>
                      </>
                    )}
                  </>
                );
                return pointHrefPrefix ? (
                  <Link
                    key={point.date}
                    href={`${pointHrefPrefix}${point.date}`}
                    title={`Open ${shortDate(point.date)} attendance`}
                    {...columnProps}
                  >
                    {inner}
                  </Link>
                ) : (
                  <div key={point.date} tabIndex={0} {...columnProps}>
                    {inner}
                  </div>
                );
              })}
            </div>
          </div>

          {/* X axis: equal-width columns matching the bars above */}
          <div aria-hidden="true" className="relative mt-3 flex h-3 justify-center text-[10px] leading-none">
            {series.map((point, i) => {
              const isActive = i === active;
              if (!ticks.has(i) && !isActive) return <div key={point.date} className={`min-w-0 flex-1 ${COLUMN_MAX}`} />;
              // The active date draws over any neighbouring tick (bg-card).
              return (
                <div key={point.date} className={`relative min-w-0 flex-1 ${COLUMN_MAX}`}>
                  <span
                    className={`absolute top-0 left-1/2 -translate-x-1/2 whitespace-nowrap ${
                      isActive ? "z-[1] rounded-full bg-card font-semibold text-navy" : "text-ink/40"
                    }`}
                  >
                    {shortDate(point.date)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
