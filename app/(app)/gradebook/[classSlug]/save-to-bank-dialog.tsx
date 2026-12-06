"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { ItemStat } from "@/lib/item-analysis";
import Button from "@/app/_components/button";
import { Input } from "@/app/_components/input";

const LETTERS = ["A", "B", "C", "D", "E"];

// Keeps an item from Item analysis in the teacher's question bank
// (question_bank, migration 0049) with its statistics, for reuse in a later
// exam. GAINS only knows the item's number, key and stats from the answer
// sheets, so the question and choices are typed here (optional: an item
// can be saved by its stats alone and filled in later from Question bank).
export default function SaveToBankDialog({
  item,
  examId,
  classId,
  optionCount,
  onClose,
  onSaved,
}: {
  item: ItemStat;
  examId: string;
  classId: string;
  optionCount: number;
  onClose: () => void;
  onSaved: (itemNumber: number) => void;
}) {
  const letters = LETTERS.slice(0, Math.max(2, Math.min(5, optionCount)));
  const [question, setQuestion] = useState("");
  const [choices, setChoices] = useState<string[]>(letters.map(() => ""));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const supabase = createClient();
    const { data: cls } = await supabase.from("classes").select("subject, name").eq("id", classId).maybeSingle();
    const { error: insertError } = await supabase.from("question_bank").insert({
      subject: (cls as { subject: string | null; name: string } | null)?.subject ?? null,
      question: question.trim(),
      choices: choices.some((c) => c.trim()) ? choices.map((c) => c.trim()) : [],
      answer: item.key,
      source_exam_id: examId,
      source_item: item.item,
      difficulty: Number(item.difficulty.toFixed(3)),
      discrimination: Number(item.discrimination.toFixed(3)),
    });
    setSaving(false);
    if (insertError) {
      setError(insertError.message);
      return;
    }
    onSaved(item.item);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-to-bank-title"
      onClick={onClose}
    >
      <form
        onSubmit={save}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-[10px] bg-card p-5 shadow-xl"
      >
        <p id="save-to-bank-title" className="font-display text-lg font-semibold text-ink">
          Save item {item.item} to your question bank
        </p>
        <p className="mt-1 text-xs text-muted">
          Difficulty {item.difficulty.toFixed(2)} · discrimination {item.discrimination.toFixed(2)} · {item.decision}
          {item.key ? ` · key ${item.key}` : ""}
        </p>
        <label className="mt-4 flex flex-col gap-1 text-sm font-medium text-ink">
          Question <span className="text-xs font-normal text-muted">(optional, you can add it later)</span>
          <textarea
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            rows={3}
            className="rounded-md border border-line bg-paper px-2.5 py-2 text-sm font-normal focus:border-navy focus:outline-none"
          />
        </label>
        <div className="mt-3 grid gap-2">
          {letters.map((l, i) => (
            <label key={l} className="flex items-center gap-2 text-sm">
              <span className={`w-5 font-mono font-semibold ${item.key === l ? "text-success-text" : "text-muted"}`}>
                {l}
              </span>
              <Input
                value={choices[i]}
                onChange={(e) => setChoices((prev) => prev.map((c, j) => (j === i ? e.target.value : c)))}
                aria-label={`Choice ${l}`}
                className="!py-1"
              />
            </label>
          ))}
        </div>
        {error && <p className="mt-3 text-sm text-danger">{error}</p>}
        <div className="mt-4 flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Saving..." : "Save to bank"}
          </Button>
        </div>
      </form>
    </div>
  );
}
