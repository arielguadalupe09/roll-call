"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { AttentionItem } from "@/lib/dashboard-insights";
import { formatMissed } from "@/lib/absence-risk";
import { TarsiFigure } from "@/app/_components/tarsi-art";
import { TileIcon } from "@/app/_components/tile-icon";
import FaRemindButton from "./classes/[classSlug]/fa-remind-button";

const ICON_ALERT = "M8 2.5 14 13H2L8 2.5zM8 6.5v3M8 11.2v.1";

const SHOWN = 3;

type Reminders = Record<string, { hasEmail: boolean; lastSent: string | null }>;

// The Dashboard's Needs attention KPI tile: the count, the first few
// students by name (most urgent first, from computeAttentionItems), and
// "View all" opening the whole list (a centered window, so it never covers
// the cards below half-way) with each student's class and the Remind /
// Review actions. Same shell as StatCard so the KPI row lines up.
export default function NeedsAttentionTile({ items, reminders }: { items: AttentionItem[]; reminders: Reminders }) {
  const [open, setOpen] = useState(false);
  const total = items.reduce((n, i) => n + (i.kind === "excuse" ? i.count : 1), 0);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="relative flex w-full flex-col rounded-[14px] border border-line/70 bg-card p-5 shadow-card">
      <div className="flex h-8 items-center justify-between gap-2">
        <p className="text-sm font-medium text-muted">Needs Attention</p>
        {/* The same small icon as the other KPI cards; Tarsi only shows up
            asleep when nobody is at risk (the worried pose is in "View all"). */}
        {total > 0 ? (
          <TileIcon path={ICON_ALERT} tone="danger" />
        ) : (
          <TarsiFigure pose="sleep" className="-my-3 h-14 w-[50px] shrink-0" />
        )}
      </div>
      <p
        className={`mt-3 font-display text-3xl font-semibold tabular-nums tracking-tight ${total > 0 ? "text-danger" : "text-ink"}`}
      >
        {total}
      </p>

      {items.length === 0 ? (
        <p className="mt-3 text-xs text-muted">All caught up: no students near the absence limit.</p>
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
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          className="mt-2 self-start text-xs font-semibold text-navy underline underline-offset-2"
        >
          View all {total}
        </button>
      )}

      {open && (
        // z-40: under the toast (z-50), so "Reminder sent" shows on top.
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-ink/40 p-4"
          onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Students who need attention"
            className="flex max-h-[80vh] w-full max-w-xl flex-col rounded-[14px] bg-card shadow-lg"
          >
            <div className="flex items-center justify-between gap-3 border-b border-line/70 px-5 py-4">
              <div className="flex items-center gap-3">
                <TarsiFigure pose="worried" className="h-12 w-[43px] shrink-0" />
                <p className="font-display text-lg font-semibold text-ink">
                  Needs attention <span className="ml-1 text-sm font-medium text-danger">{total}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close"
                autoFocus
                className="rounded-md px-2 text-xl leading-none text-muted hover:bg-paper hover:text-ink"
              >
                ×
              </button>
            </div>
            <ul className="divide-y divide-line/70 overflow-y-auto px-5">
              {items.map((item) => (
                <Row key={key(item)} item={item} reminder={item.kind === "next" ? reminders[item.studentId] : undefined} />
              ))}
            </ul>
            <p className="border-t border-line/70 px-5 py-3 text-xs text-muted">
              Remind emails the student that they&apos;re close to the absence limit (no numbers or grades), at most once
              a week. With no email on file, it asks for one first.
            </p>
          </div>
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
