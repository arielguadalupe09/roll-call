"use client";

import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import type { Student } from "@/lib/types";
import { PAPER_SIZES, type PaperSize } from "@/lib/paper-sizes";
import Button from "@/app/_components/button";
import { Select } from "@/app/_components/input";

export default function PrintSheet({
  className,
  subject,
  students,
}: {
  className: string;
  subject: string | null;
  students: Student[];
}) {
  const [paperSize, setPaperSize] = useState<PaperSize>("long");

  return (
    <div>
      <style>{`@page { size: ${PAPER_SIZES[paperSize].css}; margin: 0.4in; }`}</style>

      <div className="no-print mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-6 py-6">
        <div>
          <h1 className="font-display text-2xl font-semibold text-ink">
            {className} — QR sheet
          </h1>
          <p className="text-ink/60">
            {subject ? `${subject} · ` : ""}One card per student. Print and cut.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-sm text-muted">
            Paper size
            <Select
              value={paperSize}
              onChange={(e) => setPaperSize(e.target.value as PaperSize)}
              className="!w-auto !py-1.5"
            >
              {Object.entries(PAPER_SIZES).map(([key, { label }]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </Select>
          </label>
          <Button variant="highlight" onClick={() => window.print()}>Print this sheet</Button>
        </div>
      </div>

      <div
        id="print-sheet"
        className="mx-auto grid max-w-4xl grid-cols-2 gap-4 bg-white p-6 sm:grid-cols-3"
      >
        {students.map((s) => (
          <div
            key={s.id}
            className="flex flex-col items-center gap-2 rounded-sm border border-gray-300 p-4 text-center"
          >
            {/* With a student number the card works in every subject and
                every teacher's class, so it isn't labelled with this one. */}
            <div className="flex h-8 w-full items-center justify-center px-1">
              {(s.student_number || subject) && (
                <p className="line-clamp-2 text-center font-mono text-xs font-semibold text-gray-500">
                  {s.student_number ? "All subjects" : subject}
                </p>
              )}
            </div>
            <QRCodeSVG value={s.student_number || s.code} size={128} />
            <div className="flex h-14 w-full items-center justify-center px-1">
              <p className="line-clamp-2 font-display text-lg font-semibold text-black">
                {s.name}
              </p>
            </div>
            <p className="font-mono text-sm tracking-widest text-gray-700">
              {s.student_number || s.code}
            </p>
          </div>
        ))}
        {students.length === 0 && (
          <p className="col-span-full text-center text-gray-500">
            No students in this class yet.
          </p>
        )}
      </div>
    </div>
  );
}
