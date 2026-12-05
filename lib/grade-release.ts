import type { DhvsuGrade } from "./dhvsu-grade";
import type { Period } from "./types";

// What the student portal may show of a computed grade: a term's grade
// (and equivalent) only once the teacher has released that term, and the
// final rating once the last term (Finals) is released (grade_releases):
// releasing Finals is releasing the final grade, even if an earlier term
// was never released on its own.
export function releasedGrade(computed: DhvsuGrade, termPeriods: Period[], released: Set<Period>) {
  const lastTerm = termPeriods[termPeriods.length - 1];
  const finalReleased = lastTerm != null && released.has(lastTerm);
  const termEquivalents: Partial<Record<Period, number | "FA">> = {};
  for (const p of termPeriods) {
    const eq = computed.termEquivalents[p];
    if (released.has(p) && eq != null) termEquivalents[p] = eq;
  }
  return {
    prelim: released.has("prelim") ? computed.prelim : null,
    midterm: released.has("midterm") ? computed.midterm : null,
    finals: released.has("finals") ? computed.finals : null,
    final: finalReleased ? computed.final : null,
    equivalent: finalReleased ? computed.equivalent : null,
    termEquivalents,
    released: termPeriods.filter((p) => released.has(p)),
  };
}
