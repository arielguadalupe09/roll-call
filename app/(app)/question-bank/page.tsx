import { createClient } from "@/lib/supabase/server";
import QuestionBankClient, { type BankItem } from "./question-bank-client";

// Items kept from Item analysis (question_bank, migration 0049), by subject.
export default async function QuestionBankPage() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("question_bank")
    .select("id, subject, question, choices, answer, notes, source_item, difficulty, discrimination, created_at")
    .order("created_at", { ascending: false })
    .limit(2000);

  return (
    <div className="px-4 pt-4 pb-6 sm:px-8 sm:pt-5 sm:pb-10">
      <div className="mx-auto max-w-4xl">
        <h1 className="font-display text-3xl font-semibold text-ink">Question bank</h1>
        <p className="mt-1 text-ink/70">
          Exam items you kept from Item analysis, with how they performed. Copy a set into your next exam.
        </p>
        <QuestionBankClient initialItems={(data as BankItem[] | null) ?? []} />
      </div>
    </div>
  );
}
