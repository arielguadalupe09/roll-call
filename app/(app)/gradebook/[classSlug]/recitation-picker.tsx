"use client";

import { useMemo, useState } from "react";
import type { Assessment, AssessmentScore, Student } from "@/lib/types";
import { pickFairly, recitationCounts } from "@/lib/recitation-picker";
import Button from "@/app/_components/button";

// "Who's next?" above the Recitation items: picks at random among the
// students with the fewest recitation scores so far, counting picks made
// here too, so the same few hands don't get every turn. "Not here" skips a
// student for the rest of this sitting. Nothing is saved -- the score still
// goes in the recitation item below.
export default function RecitationPicker({
  students,
  assessments,
  scores,
}: {
  students: Student[];
  assessments: Assessment[];
  scores: AssessmentScore[];
}) {
  const base = useMemo(
    () =>
      recitationCounts(
        students.map((s) => s.id),
        scores,
        new Set(assessments.map((a) => a.id)),
      ),
    [students, scores, assessments],
  );
  const [extra, setExtra] = useState<Map<string, number>>(new Map());
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const [current, setCurrent] = useState<{ id: string; poolSize: number } | null>(null);
  const [history, setHistory] = useState<string[]>([]);
  const nameOf = useMemo(() => new Map(students.map((s) => [s.id, s.name])), [students]);

  function counts(withExtra = extra) {
    const c = new Map(base);
    for (const [id, n] of withExtra) c.set(id, (c.get(id) ?? 0) + n);
    return c;
  }

  function pick(skip = skipped) {
    const next = pickFairly(counts(), skip);
    if (!next) {
      setCurrent(null);
      return;
    }
    setCurrent({ id: next.id, poolSize: next.pool.length });
    setExtra((prev) => new Map(prev).set(next.id, (prev.get(next.id) ?? 0) + 1));
    setHistory((h) => [next.id, ...h].slice(0, 8));
  }

  function notHere() {
    if (!current) return;
    // Undo the turn it was counted as, and leave them out for now.
    const id = current.id;
    setExtra((prev) => new Map(prev).set(id, Math.max(0, (prev.get(id) ?? 0) - 1)));
    setHistory((h) => h.slice(1));
    const nextSkip = new Set(skipped).add(id);
    setSkipped(nextSkip);
    pick(nextSkip);
  }

  if (students.length === 0) return null;
  const everyoneSkipped = skipped.size >= students.length;

  return (
    <div className="mb-6 rounded-[14px] border border-line/70 bg-card shadow-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-lg font-semibold text-ink">Who&apos;s Next?</p>
          <p className="mt-0.5 max-w-md text-xs text-muted">
            Picks at random among the students called on least, so everyone gets a turn before anyone gets a second.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => pick()} disabled={everyoneSkipped}>
            {current ? "Pick next" : "Pick a student"}
          </Button>
          {current && (
            <Button variant="secondary" onClick={notHere}>
              Not here
            </Button>
          )}
          {(skipped.size > 0 || history.length > 0) && (
            <Button
              variant="secondary"
              onClick={() => {
                setSkipped(new Set());
                setExtra(new Map());
                setHistory([]);
                setCurrent(null);
              }}
            >
              Reset
            </Button>
          )}
        </div>
      </div>
      {current && (
        <div className="mt-4 rounded-lg bg-navy px-5 py-4 text-card">
          <p className="font-display text-2xl font-semibold">{nameOf.get(current.id)}</p>
          <p className="mt-1 text-xs text-card/70">
            {base.get(current.id) ?? 0} recitation score{(base.get(current.id) ?? 0) === 1 ? "" : "s"} so far · picked
            from {current.poolSize} student{current.poolSize === 1 ? "" : "s"} with the fewest turns
          </p>
        </div>
      )}
      {everyoneSkipped && <p className="mt-3 text-sm text-muted">Everyone is marked not here. Reset to start over.</p>}
      {history.length > 1 && (
        <p className="mt-3 truncate text-xs text-muted">
          Earlier: {history.slice(1).map((id) => nameOf.get(id)).join(", ")}
        </p>
      )}
    </div>
  );
}
