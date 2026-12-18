"use client";

import { useState } from "react";
import { useToast } from "@/app/_components/toast";
import { createClient } from "@/lib/supabase/client";
import { normalizeEmail } from "@/lib/email";

// "Remind" beside a student one absence from FA (app/api/fa-reminder):
// emails them, then shows when; at most once a week per student. With no
// email on file it asks for one first, saves it to the student (same
// field as Edit in the class's Students list), then sends.
export default function FaRemindButton({
  studentId,
  studentName,
  hasEmail,
  lastSent,
}: {
  studentId: string;
  studentName: string;
  hasEmail: boolean;
  lastSent: string | null;
}) {
  const { showToast } = useToast();
  const [sent, setSent] = useState(lastSent);
  const [busy, setBusy] = useState(false);
  const [emailOnFile, setEmailOnFile] = useState(hasEmail);
  const [asking, setAsking] = useState(false);
  const [email, setEmail] = useState("");
  // Whether the server's last reminder is within the week, worked out once;
  // a reminder sent from here is always recent.
  const [initiallyRecent] = useState(() => (lastSent ? Date.now() - Date.parse(lastSent) < 7 * 86400_000 : false));
  const recent = sent !== lastSent || initiallyRecent;

  if (recent && sent) {
    return (
      <span className="shrink-0 text-[11px] text-muted" title="Reminders go out at most once a week">
        Reminded {new Date(sent).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
      </span>
    );
  }

  async function saveEmailAndRemind(e: React.FormEvent) {
    e.preventDefault();
    const normalized = normalizeEmail(email);
    if (!normalized) {
      showToast("That email address doesn't look right.");
      return;
    }
    setBusy(true);
    const { error } = await createClient().from("students").update({ email: normalized }).eq("id", studentId);
    if (error) {
      setBusy(false);
      showToast("Couldn't save the email.");
      return;
    }
    setEmailOnFile(true);
    setAsking(false);
    await remind();
  }

  async function remind() {
    setBusy(true);
    const res = await fetch("/api/fa-reminder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ studentId }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      showToast(data.error ?? "Couldn't send the reminder.");
      return;
    }
    setSent(data.sentAt);
    showToast(data.status === "logged" ? `Reminder for ${studentName} logged (email isn't set up)` : `Reminder sent to ${studentName}`);
  }

  if (asking) {
    return (
      <form onSubmit={saveEmailAndRemind} className="flex shrink-0 items-center gap-1">
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder={`${studentName.split(",")[0]}'s email`}
          aria-label={`Email for ${studentName}`}
          autoFocus
          className="w-40 rounded-md border border-line bg-card px-2 py-1 text-xs text-ink outline-none focus:border-navy"
        />
        <button
          type="submit"
          disabled={busy || !email.trim()}
          className="rounded-md bg-navy px-2 py-1 text-[11px] font-semibold text-card disabled:opacity-60"
        >
          {busy ? "Sending..." : "Send"}
        </button>
        <button
          type="button"
          onClick={() => setAsking(false)}
          aria-label="Cancel"
          className="rounded-md px-1 text-sm leading-none text-muted hover:text-ink"
        >
          ×
        </button>
      </form>
    );
  }

  return (
    <button
      type="button"
      onClick={emailOnFile ? remind : () => setAsking(true)}
      title={emailOnFile ? undefined : "No email on file yet. Add one to send the reminder."}
      disabled={busy}
      className="shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-semibold text-navy underline underline-offset-2 hover:bg-paper disabled:opacity-60"
    >
      {busy ? "Sending..." : "Remind"}
    </button>
  );
}
