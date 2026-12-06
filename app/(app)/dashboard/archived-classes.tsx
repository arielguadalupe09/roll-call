"use client";

import { useState } from "react";
import { groupByAcademicYear, shortSemester } from "@/lib/academic-year";
import type { ClassRow } from "@/lib/types";
import ArchiveButton from "./archive-button";
import DeleteClassButton from "./delete-class-button";
import Button from "@/app/_components/button";
import { Select } from "@/app/_components/input";

const ALL = "__all__";
const NONE = "__none__";

// Archived classes, grouped by academic year (newest first), with a year
// filter once there's more than one year to choose from.
export default function ArchivedClasses({ classes }: { classes: ClassRow[] }) {
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(ALL);

  if (classes.length === 0) return null;

  const groups = groupByAcademicYear(classes);
  const shown = year === ALL ? groups : groups.filter((g) => (g.year ?? NONE) === year);

  return (
    <div className="mt-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          onClick={() => setOpen((v) => !v)}
          className="text-sm text-ink/60 underline underline-offset-2 hover:text-ink"
        >
          {open ? "Hide" : "Show"} archived classes ({classes.length})
        </button>
        {open && groups.length > 1 && (
          <Select
            value={year}
            onChange={(e) => setYear(e.target.value)}
            aria-label="Academic year"
            className="!w-auto !py-1 text-sm"
          >
            <option value={ALL}>All academic years</option>
            {groups.map((g) => (
              <option key={g.year ?? NONE} value={g.year ?? NONE}>
                {g.year ? `A.Y. ${g.year}` : "No academic year"} ({g.classes.length})
              </option>
            ))}
          </Select>
        )}
      </div>

      {open && (
        <div className="mt-3 flex flex-col gap-5">
          {shown.map((g) => (
            <section key={g.year ?? NONE}>
              <div className="mb-2 flex items-center gap-2">
                <span className="shrink-0 text-xs font-semibold uppercase tracking-wide text-muted">
                  {g.year ? `A.Y. ${g.year}` : "No academic year"}
                </span>
                <span className="h-px flex-1 bg-line" aria-hidden="true" />
                <span className="text-xs text-muted">
                  {g.classes.length} class{g.classes.length === 1 ? "" : "es"}
                </span>
              </div>
              <ul className="flex flex-col gap-2">
                {g.classes.map((c) => (
                  <li
                    key={c.id}
                    className="flex flex-col gap-2 rounded-[10px] bg-card p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <span className="font-display text-lg font-semibold text-ink/70">{c.name}</span>
                      <p className="mt-0.5 text-sm text-ink/50">
                        {[c.subject || "No subject set", shortSemester(c.semester)].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <Button href={`/dashboard/classes/${c.slug}`} variant="secondary" size="sm">
                        Open →
                      </Button>
                      <ArchiveButton classId={c.id} name={c.name} archived />
                      <DeleteClassButton classId={c.id} name={c.name} />
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
