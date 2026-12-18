import type { ReactNode } from "react";
import { TarsiFigure, type TarsiPose } from "./tarsi-art";

/** "Nothing here yet", with Tarsi. `children` go under the message (an
 *  action button or a hint). compact: a smaller Tarsi, for cards and side
 *  panels. */
export default function EmptyState({
  message,
  children,
  pose = "sleep",
  compact = false,
  as: Tag = "div",
  className = "",
}: {
  message: ReactNode;
  children?: ReactNode;
  pose?: TarsiPose;
  compact?: boolean;
  /** "li" inside a list. */
  as?: "div" | "li";
  className?: string;
}) {
  return (
    <Tag
      className={`flex list-none flex-col items-center text-center ${compact ? "gap-2 py-4" : "gap-3 py-8"} ${className}`}
    >
      <TarsiFigure pose={pose} className={compact ? "h-20 w-[71px]" : "h-28 w-[99px]"} />
      <div className="text-sm text-muted">{message}</div>
      {children}
    </Tag>
  );
}
