"use client";

import { useState } from "react";
import { useToast } from "@/app/_components/toast";

// "Remind" beside a student one absence from FA (app/api/fa-reminder):
// emails them, then shows when; at most once a week per student.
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
  // Whether the server's last reminder is within the week, worked out once;
  // a reminder sent from here is always recent.
  const [initiallyRecent] = useState(() => (lastSent ? Date.now() - Date.parse(lastSent) < 7 * 86400_000 : false));
  const recent = sent !== lastSent || initiallyRecent;

  if (!hasEmail) {
    return (
      <span className="shrink-0 text-[11px] text-muted" title="Add the student's email in Students to send reminders">
        No email
      </span>
    );
  }
  if (recent && sent) {
    return (
      <span className="shrink-0 text-[11px] text-muted" title="Reminders go out at most once a week">
        Reminded {new Date(sent).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
      </span>
    );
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

  return (
    <button
      type="button"
      onClick={remind}
      disabled={busy}
      className="shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-semibold text-navy underline underline-offset-2 hover:bg-paper disabled:opacity-60"
    >
      {busy ? "Sending..." : "Remind"}
    </button>
  );
}
