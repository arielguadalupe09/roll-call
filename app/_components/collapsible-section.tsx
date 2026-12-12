"use client";

import { useEffect, useState, type ReactNode } from "react";
import { CardHeader } from "./card";

const SHELL_CLASSES = {
  default: "border border-line/70 bg-card p-5 shadow-card",
  flat: "p-4",
  // Flat white surface for sections sitting directly on the page background.
  primary: "border border-line/70 bg-card p-6 shadow-card",
} as const;

export default function CollapsibleSection({
  title,
  subtitle,
  open: openProp,
  onToggle,
  defaultOpen = false,
  actions,
  id,
  children,
  variant = "default",
  openLabel,
  closedLabel,
}: {
  title: string;
  subtitle?: string;
  open?: boolean;
  onToggle?: () => void;
  defaultOpen?: boolean;
  actions?: ReactNode;
  id?: string;
  children: ReactNode;
  variant?: keyof typeof SHELL_CLASSES;
  // Text shown beside the chevron; defaults to "Hide"/"Show".
  openLabel?: string;
  closedLabel?: string;
}) {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const isControlled = openProp !== undefined;
  const open = isControlled ? openProp : internalOpen;
  const toggle = onToggle ?? (() => setInternalOpen((v) => !v));

  // Sections default closed, but a few pages link straight into one (e.g.
  // the Dashboard's "Needs attention" KPI tile links to #insights) -- honor
  // that by opening on arrival instead of scrolling to a section that then
  // shows nothing until the teacher also finds and clicks the chevron.
  useEffect(() => {
    if (id && !isControlled && window.location.hash === `#${id}`) {
      // Syncing from the URL (an external system) on mount, not a
      // render-triggered state cascade -- the case the lint rule's own
      // guidance calls out as fine.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setInternalOpen(true);
    }
  }, [id, isControlled]);

  return (
    <div id={id} className={`scroll-mt-6 rounded-[14px] ${SHELL_CLASSES[variant]}`}>
      <CardHeader title={title} subtitle={subtitle} actions={actions} chevron={{ open, onToggle: toggle, openLabel, closedLabel }} />
      {open && <div className="mt-3">{children}</div>}
    </div>
  );
}
