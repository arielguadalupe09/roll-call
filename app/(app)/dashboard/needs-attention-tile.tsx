"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { AttentionItem } from "@/lib/dashboard-insights";
import { formatMissed } from "@/lib/absence-risk";
import { TileIcon } from "@/app/_components/tile-icon";
import FaRemindButton from "./classes/[classSlug]/fa-remind-button";

const ICON_ALERT = "M8 2.5 14 13H2L8 2.5zM8 6.5v3M8 11.2v.1";
const SHOWN = 3;

type Reminders = Record<string, { hasEmail: boolean; lastSent: string | null }>;

// The Dashboard's Needs attention KPI tile: the count, the first few
// students by name (most urgent first, from computeAttentionItems), and
// "View all" opening the whole list with each student's class and the
// Remind / Review actions. Same shell as StatCard so the KPI row lines up.
export default function NeedsAttentionTile({ items, reminders }: { items: AttentionItem[]; reminders: Reminders }) {
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const total = items.reduce((n, i) => n + (i.kind === "excuse" ? i.count : 1), 0);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onDown = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [open]);

  return (
    <div ref={boxRef} className="relative flex w-full flex-col rounded-[14px] border border-line/70 bg-card p-5 shadow-card">
      <div className="flex h-8 items-center justify-between gap-2">
        <p className="text-sm font-medium text-muted">Needs Attention</p>
        <TileIcon path={ICON_ALERT} tone="danger" />
      </div>
      <p
        className={`mt-3 font-display text-3xl font-semibold tabular-nums tracking-tight ${total > 0 ? "text-danger" : "text-ink"}`}
      >
        {total}
      </p>

      {items.length === 0 ? (
        <p className="mt-3 text-xs text-muted">No students near the absence limit.</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-1.5 text-xs">
          {items.slice(0, SHOWN).map((item) => (
            <li key={key(item)} className="flex items-center gap-2">
              <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dot(item)}`} />
              <Link
                href={item.kind === "excuse" ? `/attendance/${item.classRow.slug}` : `/dashboard/classes/${item.classRow.slug}`}
                className="min-w-0 flex-1 truncate text-ink hover:underline"
                title={item.kind === "excuse" ? undefined : `${item.name} · ${item.classRow.name}`}
              >
                {item.kind === "excuse" ? `Excuse letters · ${item.classRow.name}` : item.name}
              </Link>
              <span className="shrink-0 font-medium tabular-nums text-muted">{shortReason(item)}</span>
            </li>
          ))}
        </ul>
      )}

      {items.length > SHOWN && (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="mt-2 self-start text-xs font-semibold text-navy underline underline-offset-2"
        >
          View all {total}
        </button>
      )}

      {open && (
        <div
          role="dialog"
          aria-label="Students who need attention"
          className="absolute right-0 top-full z-30 mt-2 flex max-h-[26rem] w-[min(24rem,calc(100vw-2rem))] flex-col rounded-[14px] border border-line/70 bg-card shadow-lg"
        >
          <p className="border-b border-line/70 px-4 py-3 text-sm font-semibold text-ink">Needs attention</p>
          <ul className="divide-y divide-line/70 overflow-y-auto px-4">
            {items.map((item) => (
              <Row key={key(item)} item={item} reminder={item.kind === "next" ? reminders[item.studentId] : undefined} />
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function key(item: AttentionItem): string {
  return item.kind === "excuse" ? `excuse-${item.classRow.id}` : `${item.kind}-${item.studentId}`;
}

function dot(item: AttentionItem): string {
  return item.kind === "fa" ? "bg-danger" : item.kind === "excuse" ? "bg-navy" : "bg-warning";
}

function shortReason(item: AttentionItem): string {
  if (item.kind === "low") return `${Math.round(item.rate * 100)}%`;
  if (item.kind === "excuse") return String(item.count);
  return item.kind === "fa" ? "FA" : "1 more = FA";
}

function Row({ item, reminder }: { item: AttentionItem; reminder?: { hasEmail: boolean; lastSent: string | null } }) {
  if (item.kind === "excuse") {
    return (
      <li className="flex items-center gap-3 py-2.5">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-ink">
            {item.count} excuse letter{item.count === 1 ? "" : "s"} waiting
          </p>
          <p className="truncate text-xs text-muted">{item.classRow.name}</p>
        </div>
        <Link
          href={`/attendance/${item.classRow.slug}`}
          className="shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-semibold text-navy underline underline-offset-2 hover:bg-paper"
        >
          Review
        </Link>
      </li>
    );
  }

  const chip =
    item.kind === "low"
      ? { text: `${Math.round(item.rate * 100)}% attendance`, className: "bg-warning/10 text-warning-text" }
      : item.kind === "fa"
        ? { text: "FA", className: "bg-danger/10 text-danger" }
        : { text: "1 more = FA", className: "bg-gold-soft text-ink" };
  const title =
    item.kind === "low"
      ? undefined
      : `${formatMissed(item.missed)} absence${item.missed === 1 ? "" : "s"} of ${item.classDates} class dates (lates count as 1/3)`;

  return (
    <li className="flex items-center gap-3 py-2.5" title={title}>
      <div className="min-w-0 flex-1">
        <Link href={`/dashboard/classes/${item.classRow.slug}`} className="block truncate text-sm font-medium text-ink hover:underline">
          {item.name}
        </Link>
        <p className="truncate text-xs text-muted">{item.classRow.name}</p>
      </div>
      <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${chip.className}`}>{chip.text}</span>
      {item.kind === "next" && (
        <FaRemindButton
          studentId={item.studentId}
          studentName={item.name}
          hasEmail={reminder?.hasEmail ?? false}
          lastSent={reminder?.lastSent ?? null}
        />
      )}
    </li>
  );
}
