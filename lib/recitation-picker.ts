// "Who's next?" for recitation: a random pick among the students called on
// least so far, so everyone gets a turn before anyone gets a second one.
// Counts come from recitation scores already in the gradebook plus picks
// made this sitting.

export function recitationCounts(
  studentIds: string[],
  scores: { assessment_id: string; student_id: string; score: number | null }[],
  recitationAssessmentIds: Set<string>,
): Map<string, number> {
  const counts = new Map(studentIds.map((id) => [id, 0]));
  for (const s of scores) {
    if (s.score == null || !recitationAssessmentIds.has(s.assessment_id)) continue;
    if (counts.has(s.student_id)) counts.set(s.student_id, counts.get(s.student_id)! + 1);
  }
  return counts;
}

// The student ids tied for the fewest turns (excluding `skip`, e.g. absent
// today), and one of them at random. Null when nobody's left.
export function pickFairly(
  counts: Map<string, number>,
  skip: Set<string> = new Set(),
  random: () => number = Math.random,
): { id: string; pool: string[] } | null {
  let min = Infinity;
  for (const [id, n] of counts) if (!skip.has(id) && n < min) min = n;
  if (min === Infinity) return null;
  const pool = [...counts].filter(([id, n]) => !skip.has(id) && n === min).map(([id]) => id);
  return { id: pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))], pool };
}
