"use client";

import { useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { difficultyLabel, discriminationLabel } from "@/lib/item-analysis";
import { useToast } from "@/app/_components/toast";
import { useConfirm } from "@/app/_components/confirm-provider";
import Button from "@/app/_components/button";
import { Input, Select } from "@/app/_components/input";

export type BankItem = {
  id: string;
  subject: string | null;
  question: string;
  choices: string[];
  answer: string | null;
  notes: string | null;
  source_item: number | null;
  difficulty: number | null;
  discrimination: number | null;
  created_at: string;
};

const LETTERS = ["A", "B", "C", "D", "E"];
const NO_SUBJECT = "__none__";

// Numbered questions with their choices, then the answer key -- ready to
// paste into a test paper.
function asText(items: BankItem[]): string {
  const body = items.map((it, i) => {
    const lines = [`${i + 1}. ${it.question || `(Item ${it.source_item ?? "?"}, no question text saved)`}`];
    it.choices.forEach((c, j) => c && lines.push(`   ${LETTERS[j]}. ${c}`));
    return lines.join("\n");
  });
  const key = items.map((it, i) => `${i + 1}. ${it.answer ?? "-"}`).join("   ");
  return `${body.join("\n\n")}\n\nAnswer key: ${key}\n`;
}

export default function QuestionBankClient({ initialItems }: { initialItems: BankItem[] }) {
  const { showToast } = useToast();
  const confirm = useConfirm();
  const [items, setItems] = useState(initialItems);
  const [subject, setSubject] = useState("");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<BankItem | null>(null);

  const subjects = useMemo(
    () => [...new Set(items.map((i) => i.subject ?? NO_SUBJECT))].sort((a, b) => a.localeCompare(b)),
    [items],
  );
  const shown = items.filter(
    (i) =>
      (!subject || (i.subject ?? NO_SUBJECT) === subject) &&
      (!search.trim() ||
        `${i.question} ${i.choices.join(" ")} ${i.notes ?? ""}`.toLowerCase().includes(search.trim().toLowerCase())),
  );

  async function copyShown() {
    await navigator.clipboard.writeText(asText(shown));
    showToast(`Copied ${shown.length} item${shown.length === 1 ? "" : "s"} with the answer key`);
  }

  async function saveEdit() {
    if (!draft) return;
    const { error } = await createClient()
      .from("question_bank")
      .update({ question: draft.question.trim(), choices: draft.choices.map((c) => c.trim()), answer: draft.answer, notes: draft.notes })
      .eq("id", draft.id);
    if (error) {
      showToast(error.message);
      return;
    }
    setItems((prev) => prev.map((i) => (i.id === draft.id ? draft : i)));
    setEditing(null);
    setDraft(null);
  }

  async function remove(item: BankItem) {
    const ok = await confirm("Its scores and analysis in the exam stay as they are.", {
      title: "Remove from question bank?",
      confirmLabel: "Remove",
      danger: true,
    });
    if (!ok) return;
    const { error } = await createClient().from("question_bank").delete().eq("id", item.id);
    if (error) {
      showToast(error.message);
      return;
    }
    setItems((prev) => prev.filter((i) => i.id !== item.id));
  }

  if (items.length === 0) {
    return (
      <div className="mt-8 rounded-[14px] border border-line/70 bg-card shadow-card p-6 text-sm text-muted">
        Nothing saved yet. In Gradebook → Major Exam → Item analysis, open &quot;Detailed item analysis&quot; and
        press <span className="font-medium">Save</span> on the items worth keeping (the Retain ones are a good start).
      </div>
    );
  }

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-center gap-3">
        <Select value={subject} onChange={(e) => setSubject(e.target.value)} aria-label="Subject" className="!w-auto">
          <option value="">All subjects ({items.length})</option>
          {subjects.map((s) => (
            <option key={s} value={s}>
              {s === NO_SUBJECT ? "No subject" : s} ({items.filter((i) => (i.subject ?? NO_SUBJECT) === s).length})
            </option>
          ))}
        </Select>
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search questions"
          aria-label="Search questions"
          className="min-w-0 flex-1"
        />
        <Button variant="secondary" onClick={copyShown} disabled={shown.length === 0}>
          Copy {shown.length} as text
        </Button>
      </div>

      <ol className="mt-4 flex flex-col gap-3">
        {shown.map((it, idx) => (
          <li key={it.id} className="rounded-[14px] border border-line/70 bg-card shadow-card p-4">
            {editing === it.id && draft ? (
              <div className="flex flex-col gap-2">
                <textarea
                  value={draft.question}
                  onChange={(e) => setDraft({ ...draft, question: e.target.value })}
                  rows={3}
                  placeholder="Question"
                  aria-label="Question"
                  className="rounded-md border border-line bg-paper px-2.5 py-2 text-sm focus:border-navy focus:outline-none"
                />
                {LETTERS.slice(0, Math.max(4, draft.choices.length)).map((l, j) => (
                  <label key={l} className="flex items-center gap-2 text-sm">
                    <input
                      type="radio"
                      name={`answer-${it.id}`}
                      checked={draft.answer === l}
                      onChange={() => setDraft({ ...draft, answer: l })}
                      aria-label={`${l} is the answer`}
                    />
                    <span className="w-4 font-mono font-semibold">{l}</span>
                    <Input
                      value={draft.choices[j] ?? ""}
                      onChange={(e) => {
                        const choices = [...draft.choices];
                        while (choices.length <= j) choices.push("");
                        choices[j] = e.target.value;
                        setDraft({ ...draft, choices });
                      }}
                      aria-label={`Choice ${l}`}
                      className="!py-1"
                    />
                  </label>
                ))}
                <Input
                  value={draft.notes ?? ""}
                  onChange={(e) => setDraft({ ...draft, notes: e.target.value || null })}
                  placeholder="Notes (topic, source, what to fix)"
                  aria-label="Notes"
                />
                <div className="flex gap-2">
                  <Button size="sm" onClick={saveEdit}>
                    Save
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setEditing(null);
                      setDraft(null);
                    }}
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm text-ink">
                    <span className="mr-1 font-mono text-muted">{idx + 1}.</span>
                    {it.question || <span className="italic text-muted">No question text yet (item {it.source_item})</span>}
                  </p>
                  <div className="flex shrink-0 gap-3 text-xs font-medium">
                    <button
                      type="button"
                      className="text-navy underline underline-offset-2"
                      onClick={() => {
                        setEditing(it.id);
                        setDraft({ ...it });
                      }}
                    >
                      Edit
                    </button>
                    <button type="button" className="text-danger underline underline-offset-2" onClick={() => remove(it)}>
                      Remove
                    </button>
                  </div>
                </div>
                {it.choices.some(Boolean) && (
                  <ul className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
                    {it.choices.map(
                      (c, j) =>
                        c && (
                          <li key={j} className={it.answer === LETTERS[j] ? "font-semibold text-success-text" : "text-ink/80"}>
                            {LETTERS[j]}. {c}
                          </li>
                        ),
                    )}
                  </ul>
                )}
                <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
                  {it.subject && <span>{it.subject}</span>}
                  {it.answer && <span>Key {it.answer}</span>}
                  {it.difficulty != null && (
                    <span>
                      Difficulty {Number(it.difficulty).toFixed(2)} ({difficultyLabel(Number(it.difficulty))})
                    </span>
                  )}
                  {it.discrimination != null && (
                    <span>
                      Discrimination {Number(it.discrimination).toFixed(2)} ({discriminationLabel(Number(it.discrimination))})
                    </span>
                  )}
                  {it.notes && <span className="italic">{it.notes}</span>}
                </p>
              </>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
