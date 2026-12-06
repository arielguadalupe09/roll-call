import { GRADE_EQUIVALENT } from "./dhvsu-tables";
import type { Period } from "./types";

// "What do I need on Finals?" for the student portal. Uses only what the
// student can already see -- the term grades the teacher has released --
// plus the term weights, so it never hints at an unreleased grade.
//
// Final rating = FLOOR(sum of term grade x term weight) (lib/dhvsu-grade.ts),
// so reaching rating R needs the sum >= R, i.e.
//   finals >= (R - known part) / finals weight.

export type WhatIfTarget = {
  equivalent: number;
  descriptive: string;
  // Lowest final rating giving this equivalent.
  rating: number;
  // Finals term grade needed (2 decimals, rounded up); null = out of reach
  // (over 100); 0 = already secured by the earlier terms alone.
  needed: number | null;
};

export type WhatIfInput = {
  usePrelims: boolean;
  weights: Record<Period, number>; // percents, as in grading_configs
  released: Partial<Record<Period, number | null>>;
};

// Null when it doesn't apply: Finals already released (the final grade is
// out), an earlier term not released yet, or Finals carries no weight.
export function finalsNeeded(input: WhatIfInput): WhatIfTarget[] | null {
  const earlier: Period[] = input.usePrelims ? ["prelim", "midterm"] : ["midterm"];
  if (input.released.finals != null) return null;
  const finalsWeight = (Number(input.weights.finals) || 0) / 100;
  if (finalsWeight <= 0) return null;
  let known = 0;
  for (const p of earlier) {
    const g = input.released[p];
    if (g == null) return null;
    known += g * ((Number(input.weights[p]) || 0) / 100);
  }

  // Lowest rating per passing equivalent, best grade first (1.00 ... 3.00).
  const lowest = new Map<number, { rating: number; descriptive: string }>();
  for (const [rating, eq, descriptive] of GRADE_EQUIVALENT) {
    if (eq >= 5) continue;
    const cur = lowest.get(eq);
    if (!cur || rating < cur.rating) lowest.set(eq, { rating, descriptive });
  }
  return [...lowest.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([equivalent, { rating, descriptive }]) => {
      const raw = (rating - known) / finalsWeight;
      const needed = raw <= 0 ? 0 : raw > 100 + 1e-9 ? null : Math.ceil(raw * 100 - 1e-6) / 100;
      return { equivalent, descriptive, rating, needed };
    });
}
