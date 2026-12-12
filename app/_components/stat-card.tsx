import { titleCase } from "@/lib/title-case";
import Link from "next/link";
import { StatusRing } from "./status-ring";
import { StackedBreakdownBar, type BreakdownSegment } from "./stacked-breakdown-bar";

type Figure =
  // `mono` swaps the serif headline-number treatment for tabular figures --
  // for a count that reads as live/tabular data (e.g. a filtered result
  // count) rather than a one-off headline stat.
  | { kind: "number"; value: string | number; danger?: boolean; mono?: boolean }
  | { kind: "ring"; rate: number | null; caption?: string }
  | { kind: "breakdown"; segments: BreakdownSegment[] };

// The shared shell for every stat/KPI tile in the app: a flat white surface
// with no border or shadow, separated from the page by fill alone -- plus one
// of three "figure" shapes so a single rate becomes a ring, a raw count stays
// a number, and a composite breakdown becomes a stacked bar, instead of each
// card picking its own bespoke chart.
export function StatCard({
  label,
  href,
  icon,
  figure,
  footnote,
  onClick,
  active = false,
  className = "",
}: {
  label: string;
  href?: string;
  // Instead of href: the card is a button, e.g. filtering a table on the
  // same page. `active` outlines the card whose filter is applied.
  onClick?: () => void;
  active?: boolean;
  icon?: React.ReactNode;
  figure: Figure;
  footnote?: React.ReactNode;
  className?: string;
}) {
  // A breakdown with clickable segments can't sit inside a link/button
  // (nested interactive elements), so then the segments are the targets
  // and the card's own href/onClick is ignored. The shell is a flex column
  // so a <button> tile (which centers its content vertically) lines up with
  // div/link tiles in the same grid row.
  const segmentsInteractive = figure.kind === "breakdown" && figure.segments.some((s) => s.onSelect);
  const interactive = !segmentsInteractive && (href != null || onClick != null);
  const shellClass = `group flex w-full flex-col rounded-[14px] border border-line/70 bg-card p-5 text-left shadow-card transition ${
    interactive
      ? "cursor-pointer hover:-translate-y-px hover:border-line hover:shadow-md focus-visible:outline-2 focus-visible:outline-slate"
      : ""
  } ${active ? "border-slate/50 bg-slate-light/40" : ""} ${className}`;

  const content = (
    <>
      {/* Fixed height so the figures line up across a row of cards, with or
          without an icon. */}
      <div className="flex h-8 items-center justify-between gap-2">
        <p className="text-sm font-medium text-muted">{titleCase(label)}</p>
        {icon}
      </div>
      <div className="mt-3">
        {figure.kind === "number" && (
          <p
            className={`text-3xl font-semibold tabular-nums tracking-tight ${figure.mono ? "font-mono" : "font-display"} ${
              figure.danger ? "text-danger" : "text-ink"
            }`}
          >
            {figure.value}
          </p>
        )}
        {figure.kind === "ring" && (
          <div className="flex items-center gap-3">
            <StatusRing rate={figure.rate} size={64} />
            {figure.caption && <p className="text-xs text-muted">{figure.caption}</p>}
          </div>
        )}
        {figure.kind === "breakdown" && (
          <>
            <p className="font-display text-3xl font-semibold tabular-nums tracking-tight text-ink">
              {figure.segments.reduce((sum, s) => sum + s.count, 0)}
            </p>
            <div className="mt-3">
              <StackedBreakdownBar segments={figure.segments} />
            </div>
          </>
        )}
      </div>
      {footnote}
    </>
  );

  if (!interactive) return <div className={shellClass}>{content}</div>;
  if (!href) {
    return (
      <button type="button" onClick={onClick} aria-pressed={active} className={shellClass}>
        {content}
      </button>
    );
  }
  if (href.startsWith("#")) {
    return (
      <a href={href} className={shellClass}>
        {content}
      </a>
    );
  }
  return (
    <Link href={href} className={shellClass}>
      {content}
    </Link>
  );
}
