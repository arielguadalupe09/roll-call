"use client";

import { useEffect, useRef, useState } from "react";
import { getDeviceId } from "@/lib/device-id";
import Button from "@/app/_components/button";

export type ExcuseStatus = "pending" | "approved" | "rejected";

const BADGE: Record<ExcuseStatus, { label: string; className: string }> = {
  pending: { label: "Excuse sent", className: "bg-gold-soft text-ink" },
  approved: { label: "Excuse approved", className: "bg-success/10 text-success-text" },
  rejected: { label: "Excuse declined", className: "bg-danger/10 text-danger" },
};

// Phone photos run 3-8 MB, over the 4 MB upload limit: scale to at most
// 1600 px on the long side as a JPEG, which keeps a letter readable at a
// few hundred KB. PDFs and anything that fails to decode go as they are.
async function shrinkImage(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.size < 700 * 1024) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
    if (!blob) return file;
    return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file;
  }
}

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
  const [preview, setPreview] = useState<string | null>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Revoke the preview's blob URL when it's replaced or the form closes.
  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  function attach(next: File | null) {
    setFile(next);
    setPreview(next && next.type.startsWith("image/") ? URL.createObjectURL(next) : null);
  }

  async function pick(list: FileList | null) {
    const chosen = list?.[0];
    if (!chosen) return;
    setError(null);
    const ready = await shrinkImage(chosen);
    if (ready.size > 4 * 1024 * 1024) {
      setError("That file is over 4 MB. Try a photo instead, or a smaller PDF.");
      return;
    }
    attach(ready);
  }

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
      <div className="flex flex-col gap-1.5">
        <p className="text-xs font-medium text-ink">Excuse letter or medical certificate (optional)</p>
        {/* Two inputs: "capture" opens the camera straight away on phones;
            the other lets them pick a saved photo or a PDF. */}
        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            pick(e.target.files);
            e.target.value = "";
          }}
        />
        <input
          ref={fileRef}
          type="file"
          accept="image/*,application/pdf"
          className="hidden"
          onChange={(e) => {
            pick(e.target.files);
            e.target.value = "";
          }}
        />
        {file ? (
          <div className="flex items-center gap-3 rounded-md border border-line bg-card p-2">
            {preview ? (
              // eslint-disable-next-line @next/next/no-img-element -- local blob preview
              <img src={preview} alt="Attached excuse" className="h-16 w-16 shrink-0 rounded object-cover" />
            ) : (
              <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded bg-paper text-xs font-semibold text-muted">
                PDF
              </span>
            )}
            <span className="min-w-0 flex-1 truncate text-xs text-ink">{file.name}</span>
            <button
              type="button"
              onClick={() => attach(null)}
              className="shrink-0 text-xs font-medium text-danger underline underline-offset-2"
            >
              Remove
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" size="sm" variant="secondary" onClick={() => cameraRef.current?.click()}>
              Take a photo
            </Button>
            <Button type="button" size="sm" variant="secondary" onClick={() => fileRef.current?.click()}>
              Upload file
            </Button>
          </div>
        )}
      </div>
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
