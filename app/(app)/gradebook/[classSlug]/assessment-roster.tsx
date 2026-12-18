"use client";

import EmptyState from "@/app/_components/empty-state";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type {
  Assessment,
  AssessmentCategory,
  AssessmentScore,
  Period,
  Student,
} from "@/lib/types";
import ScoreEntryTable, { savedRow, type ScoreRow } from "./score-entry-table";
import { useDebouncedRefresh } from "@/app/_components/use-debounced-refresh";
import CollapsibleSection from "@/app/_components/collapsible-section";
import { useToast } from "@/app/_components/toast";
import Button from "@/app/_components/button";
import { Input, Select } from "@/app/_components/input";
import { FormField } from "@/app/_components/form-field";
import MenuSelect from "@/app/_components/menu-select";
import { useConfirm } from "@/app/_components/confirm-provider";

const PERIOD_NAME: Record<Period, string> = { prelim: "Prelim", midterm: "Midterm", finals: "Finals" };

// Inline "Max [100]" box in an item's header; saves on Enter or leaving
// the box, and snaps back if the change is cancelled or invalid.
function MaxScoreEditor({
  value,
  lockedReason,
  onSave,
}: {
  value: number;
  lockedReason: string | null;
  onSave: (next: number) => Promise<boolean>;
}) {
  const [text, setText] = useState(String(value));
  const [prevValue, setPrevValue] = useState(value);
  if (value !== prevValue) {
    setPrevValue(value);
    setText(String(value));
  }

  async function commit() {
    const next = Number(text.trim());
    if (text.trim() === String(value)) return;
    const saved = await onSave(next);
    if (!saved) setText(String(value));
  }

  return (
    <label
      className="flex h-8 items-center gap-2 rounded-lg border border-line bg-card px-3 text-sm"
      title={lockedReason ?? "Number of items / highest possible score"}
    >
      <span className="text-muted">Max</span>
      <input
        type="text"
        inputMode="decimal"
        value={text}
        disabled={!!lockedReason}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") {
            setText(String(value));
            e.currentTarget.blur();
          }
        }}
        aria-label="Max score"
        className="w-12 bg-transparent text-center font-mono font-medium text-ink outline-none disabled:text-muted"
      />
    </label>
  );
}

export default function AssessmentRoster({
  classId,
  category,
  categoryLabel,
  students,
  initialAssessments,
  initialScores,
  usePrelims = false,
}: {
  classId: string;
  category: AssessmentCategory;
  categoryLabel: string;
  students: Student[];
  initialAssessments: Assessment[];
  initialScores: AssessmentScore[];
  usePrelims?: boolean;
}) {
  const router = useRouter();
  const refreshSoon = useDebouncedRefresh();
  const { showToast } = useToast();
  const confirm = useConfirm();
  const [assessments, setAssessments] = useState(initialAssessments);
  const [scoresByAssessment, setScoresByAssessment] = useState<
    Record<string, Record<string, ScoreRow>>
  >(() => {
    const byAssessment: Record<string, Record<string, ScoreRow>> = {};
    for (const a of initialAssessments) {
      const byStudent: Record<string, ScoreRow> = {};
      for (const s of students) byStudent[s.id] = { score: "", saving: false };
      byAssessment[a.id] = byStudent;
    }
    for (const score of initialScores) {
      const bucket = byAssessment[score.assessment_id];
      if (bucket) {
        bucket[score.student_id] = {
          score: score.score != null ? String(score.score) : "",
          saving: false,
        };
      }
    }
    return byAssessment;
  });

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [maxScore, setMaxScore] = useState("100");
  const [period, setPeriod] = useState<Period>("midterm");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setLoading(true);
    setError(null);

    const supabase = createClient();
    const { data, error: insertError } = await supabase
      .from("assessments")
      .insert({
        class_id: classId,
        category,
        title: title.trim(),
        date: date || null,
        max_score: Number(maxScore) || 100,
        period,
      })
      .select()
      .single();

    setLoading(false);

    if (insertError) {
      setError(insertError.message);
      return;
    }

    const created = data as Assessment;
    setAssessments((prev) => [created, ...prev]);
    setScoresByAssessment((prev) => ({
      ...prev,
      [created.id]: Object.fromEntries(
        students.map((s) => [s.id, { score: "", saving: false }]),
      ),
    }));
    setTitle("");
    setDate("");
    setMaxScore("100");
    setPeriod("midterm");
    router.refresh();
  }

  // Move an item (with its scores) to another term -- e.g. an activity
  // added under Midterm that belongs to Finals. Its scores then count
  // toward that term's grade and export into that term's sheet.
  // Fix an item's max score after the fact (e.g. a quiz created as /100
  // that only had 60 items). Scores stay as entered; only the max changes.
  async function handleChangeMax(a: Assessment, nextMax: number): Promise<boolean> {
    if (!Number.isFinite(nextMax) || nextMax <= 0) {
      showToast("Max score must be a number above 0.");
      return false;
    }
    if (nextMax === a.max_score) return true;
    const over = Object.values(scoresByAssessment[a.id] ?? {}).filter(
      (r) => r.score.trim() !== "" && Number(r.score) > nextMax,
    ).length;
    const ok = await confirm(
      over > 0
        ? `${over} student${over === 1 ? " has a score" : "s have scores"} above ${nextMax}. They'll count as full marks (${nextMax}/${nextMax}) until you correct them.`
        : `Scores stay as entered and are graded out of ${nextMax} instead of ${a.max_score}.`,
      { title: `Change "${a.title}" to /${nextMax}?`, confirmLabel: `Set max to ${nextMax}` },
    );
    if (!ok) return false;
    const { error: updateError } = await createClient()
      .from("assessments")
      .update({ max_score: nextMax })
      .eq("id", a.id);
    if (updateError) {
      showToast(updateError.message);
      return false;
    }
    setAssessments((prev) => prev.map((x) => (x.id === a.id ? { ...x, max_score: nextMax } : x)));
    showToast(`"${a.title}" is now out of ${nextMax}.`);
    router.refresh();
    return true;
  }

  async function handleMove(a: Assessment, next: Period) {
    if (next === a.period) return;
    const ok = await confirm(
      `Its scores move with it and count toward the ${PERIOD_NAME[next]} grade instead of ${PERIOD_NAME[a.period]}.`,
      { title: `Move "${a.title}" to ${PERIOD_NAME[next]}?`, confirmLabel: `Move to ${PERIOD_NAME[next]}` },
    );
    if (!ok) return;
    const supabase = createClient();
    const { error: moveError } = await supabase.from("assessments").update({ period: next }).eq("id", a.id);
    // An item synced from an online exam takes its term from the exam on
    // every submission -- move the exam too so it doesn't snap back.
    const { error: examError } = a.source_exam_id
      ? await supabase.from("exams").update({ period: next }).eq("id", a.source_exam_id)
      : { error: null };
    if (moveError || examError) {
      showToast((moveError ?? examError)!.message);
      return;
    }
    setAssessments((prev) => prev.map((x) => (x.id === a.id ? { ...x, period: next } : x)));
    showToast(`Moved "${a.title}" to ${PERIOD_NAME[next]}.`);
    router.refresh();
  }

  async function handleDelete(id: string) {
    const supabase = createClient();
    const { error: deleteError } = await supabase
      .from("assessments")
      .delete()
      .eq("id", id);

    if (!deleteError) {
      setAssessments((prev) => prev.filter((a) => a.id !== id));
      if (expandedId === id) setExpandedId(null);
      router.refresh();
    }
  }

  function updateScore(assessmentId: string, studentId: string, patch: Partial<ScoreRow>) {
    setScoresByAssessment((prev) => ({
      ...prev,
      [assessmentId]: {
        ...prev[assessmentId],
        [studentId]: { ...prev[assessmentId][studentId], ...patch },
      },
    }));
  }

  // Saved: clear "Unsaved", unless the box was edited again meanwhile.
  function markSaved(assessmentId: string, sent: Record<string, string>) {
    setScoresByAssessment((prev) => {
      const rows = { ...prev[assessmentId] };
      for (const [id, score] of Object.entries(sent)) rows[id] = savedRow(rows[id], score);
      return { ...prev, [assessmentId]: rows };
    });
    refreshSoon();
  }

  async function handleSaveScore(assessmentId: string, studentId: string) {
    updateScore(assessmentId, studentId, { saving: true });
    const row = scoresByAssessment[assessmentId][studentId];
    const supabase = createClient();

    const { error: upsertError } = await supabase
      .from("assessment_scores")
      .upsert(
        {
          assessment_id: assessmentId,
          student_id: studentId,
          score: row.score.trim() === "" ? null : Number(row.score),
          updated_at: new Date().toISOString(),
        },
        { onConflict: "assessment_id,student_id" },
      );

    if (upsertError) {
      updateScore(assessmentId, studentId, { saving: false });
      showToast(`Score not saved: ${upsertError.message}`);
    } else markSaved(assessmentId, { [studentId]: row.score });
  }

  // One request for every edited row, instead of a Save click per student.
  async function handleSaveAll(assessmentId: string) {
    const rows = scoresByAssessment[assessmentId] ?? {};
    const dirtyIds = Object.keys(rows).filter((id) => rows[id].dirty);
    if (dirtyIds.length === 0) return;
    for (const id of dirtyIds) updateScore(assessmentId, id, { saving: true });

    const supabase = createClient();
    const now = new Date().toISOString();
    const { error: upsertError } = await supabase.from("assessment_scores").upsert(
      dirtyIds.map((id) => ({
        assessment_id: assessmentId,
        student_id: id,
        score: rows[id].score.trim() === "" ? null : Number(rows[id].score),
        updated_at: now,
      })),
      { onConflict: "assessment_id,student_id" },
    );

    if (upsertError) for (const id of dirtyIds) updateScore(assessmentId, id, { saving: false });
    else markSaved(assessmentId, Object.fromEntries(dirtyIds.map((id) => [id, rows[id].score])));
    showToast(
      upsertError
        ? upsertError.message
        : `Saved ${dirtyIds.length} score${dirtyIds.length === 1 ? "" : "s"}`,
    );
  }

  return (
    <div className="mt-6">
      <div className="mb-3">
        <h2 className="text-lg font-semibold text-ink">In-Person {categoryLabel}</h2>
        <p className="text-xs text-muted">
          Paper or in-class. Type in the scores, paste them from a spreadsheet, or upload an Excel or Word file.
        </p>
      </div>
      <form
        onSubmit={handleAdd}
        className="flex flex-col gap-3 rounded-[14px] border border-line/70 bg-card shadow-card p-4"
      >
        <Input
          type="text"
          placeholder={`${categoryLabel} title`}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <div className="flex flex-wrap gap-3">
          <FormField label="Date (optional)" className="flex-1">
            <Input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="font-mono"
            />
          </FormField>
          <FormField label="Max score" className="w-32">
            <Input
              type="number"
              min={1}
              value={maxScore}
              onChange={(e) => setMaxScore(e.target.value)}
              className="font-mono"
            />
          </FormField>
          <FormField label="Period" className="w-36">
            <Select value={period} onChange={(e) => setPeriod(e.target.value as Period)}>
              {usePrelims && <option value="prelim">Prelim</option>}
              <option value="midterm">Midterm</option>
              <option value="finals">Finals</option>
            </Select>
          </FormField>
        </div>
        <div className="flex items-center gap-3">
          <Button type="submit" disabled={loading}>
            {loading ? "Adding..." : `Add ${categoryLabel.toLowerCase()}`}
          </Button>
          {error && <p className="text-sm text-danger">{error}</p>}
        </div>
      </form>

      {assessments.length > 0 && (
        <p className="mt-6 text-sm text-muted">
          Click a {categoryLabel.toLowerCase()} below to open it and enter scores.
        </p>
      )}
      <ul className="mt-3 flex flex-col gap-3">
        {assessments.map((a) => {
          const isOpen = expandedId === a.id;
          const rows = scoresByAssessment[a.id] ?? {};
          return (
            <li key={a.id}>
              <CollapsibleSection
                title={a.title}
                subtitle={`${a.date ? `${a.date} · ` : ""}Max score ${a.max_score} · ${PERIOD_NAME[a.period]} · ${students.length} students`}
                open={isOpen}
                onToggle={() => setExpandedId(isOpen ? null : a.id)}
                closedLabel="Enter scores"
                openLabel="Hide scores"
                actions={
                  <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                    <MaxScoreEditor
                      value={a.max_score}
                      // An online exam's item takes its max from the exam's
                      // total points on every submission.
                      lockedReason={a.source_exam_id ? "Set by the online exam's total points" : null}
                      onSave={(next) => handleChangeMax(a, next)}
                    />
                    <MenuSelect
                      label="Term"
                      value={a.period}
                      onChange={(next) => handleMove(a, next)}
                      options={[
                        ...(usePrelims || a.period === "prelim"
                          ? [{ value: "prelim" as Period, label: PERIOD_NAME.prelim }]
                          : []),
                        { value: "midterm", label: PERIOD_NAME.midterm },
                        { value: "finals", label: PERIOD_NAME.finals },
                      ]}
                    />
                    <Button variant="danger" size="sm" onClick={() => handleDelete(a.id)}>
                      Delete
                    </Button>
                  </div>
                }
              >
                <ScoreEntryTable
                  students={students}
                  rows={rows}
                  maxScore={a.max_score}
                  classId={classId}
                  title={a.title}
                  onScoreChange={(studentId, value) =>
                    updateScore(a.id, studentId, { score: value, dirty: true })
                  }
                  onSave={(studentId) => handleSaveScore(a.id, studentId)}
                  onSaveAll={() => handleSaveAll(a.id)}
                />
              </CollapsibleSection>
            </li>
          );
        })}
        {assessments.length === 0 && (
          <EmptyState as="li" message={`No ${categoryLabel.toLowerCase()} yet.`} />
        )}
      </ul>
    </div>
  );
}
