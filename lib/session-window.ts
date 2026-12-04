// A check-in session counts as live only this long after it was opened.
// Teachers often leave the tab without clicking "End session", and a
// forgotten session used to stay open for months: every later portal visit
// then marked the student present for that old session's date. Measured
// from opened_at (a database timestamp), not a server-computed "today",
// so the UTC server vs UTC+8 school gap doesn't matter (see CLAUDE.md).
export const SESSION_LIVE_HOURS = 8;

export function sessionLiveCutoff(now: Date = new Date()): string {
  return new Date(now.getTime() - SESSION_LIVE_HOURS * 3600_000).toISOString();
}

