"use client";

import { useState } from "react";
import { getDeviceId } from "@/lib/device-id";
import Button from "@/app/_components/button";

export type ExcuseStatus = "pending" | "approved" | "rejected";

const BADGE: Record<ExcuseStatus, { label: string; className: string }> = {
  pending: { label: "Excuse sent", className: "bg-gold-soft text-ink" },
  approved: { label: "Excuse approved", className: "bg-success/10 text-success-text" },
  rejected: { label: "Excuse declined", className: "bg-danger/10 text-danger" },
};

export function ExcuseBadge({ status }: { status: ExcuseStatus }) {
  const b = BADGE[status];
  return <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${b.className}`}>{b.label}</span>;
}

// "Send an excuse" for one absence in the student's attendance history: a
// reason plus an optional photo or PDF (a letter, a medical certificate).
export default function ExcuseForm({
  getCode,
  classId,
  date,
  onSent,
  onCancel,
}: {
  // The student's active code (kept in a ref by the portal page).
  getCode: () => string;
  classId: string;
  date: string;
  onSent: () => void;
  onCancel: () => void;
}) {
  const [reason, setReason] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    setError(null);
    const form = new FormData();
    form.append("code", getCode());
    form.append("deviceId", getDeviceId());
    form.append("classId", classId);
    form.append("date", date);
    form.append("reason", reason);
    if (file) form.append("file", file);
    const res = await fetch("/api/student/excuse", { method: "POST", body: form });
    const data = await res.json().catch(() => ({}));
    setSending(false);
    if (!res.ok) {
      setError(data.error ?? "Could not send your excuse.");
      return;
    }
    onSent();
  }

  return (
    <form onSubmit={submit} className="mt-2 flex flex-col gap-2 rounded-md border border-line bg-paper p-3">
      <label className="flex flex-col gap-1 text-xs font-medium text-ink">
        Why were you absent?
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          rows={3}
          maxLength={1000}
          required
          className="rounded-md border border-line bg-card px-2.5 py-2 text-sm font-normal text-ink focus:border-navy focus:outline-none"
          placeholder="e.g. I had a fever and saw a doctor."
        />
      </label>
      <label className="flex flex-col gap-1 text-xs font-medium text-ink">
        Letter or medical certificate (optional)
        <input
          type="file"
          accept="image/*,application/pdf"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          className="text-xs font-normal"
        />
      </label>
      {error && <p className="text-xs text-danger">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={sending || !reason.trim()}>
          {sending ? "Sending..." : "Send to teacher"}
        </Button>
        <Button type="button" size="sm" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
