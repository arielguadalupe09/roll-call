"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useToast } from "@/app/_components/toast";
import { useConfirm } from "@/app/_components/confirm-provider";
import Button from "@/app/_components/button";
import { Input } from "@/app/_components/input";

// The class's Zoom meeting (migration 0050). A teacher can paste a link
// they already use, or connect their Zoom account (lib/zoom.ts) and have
// GAINS create a recurring meeting there. Only a meeting created by GAINS
// can be read for attendance.
// "851 8028 5976": the meeting number, from the id GAINS saved or the
// link's /j/<number>, grouped the way Zoom shows it.
function meetingNumber(url: string, meetingId: string | null): string | null {
  const n = meetingId ?? url.match(/\/j\/(\d{9,11})/)?.[1] ?? null;
  if (!n) return null;
  return n.length === 11 ? `${n.slice(0, 3)} ${n.slice(3, 7)} ${n.slice(7)}` : n.replace(/(\d{3})(\d{3})(\d+)/, "$1 $2 $3");
}

export default function ZoomCard({
  classId,
  initialUrl,
  initialMeetingId,
  canCreate,
  connectHref,
  classSlug,
}: {
  classId: string;
  classSlug: string;
  initialUrl: string | null;
  initialMeetingId: string | null;
  // GAINS can reach this teacher's Zoom (connected, or the account app).
  canCreate: boolean;
  // Set when Connect Zoom is available and the teacher hasn't connected.
  connectHref: string | null;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const confirm = useConfirm();
  const [url, setUrl] = useState(initialUrl);
  const [meetingId, setMeetingId] = useState(initialMeetingId);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showLink, setShowLink] = useState(false);

  async function saveLink(e: React.FormEvent) {
    e.preventDefault();
    const link = draft.trim();
    if (link && !/^https:\/\/([\w-]+\.)*zoom\.(us|com)\//i.test(link)) {
      setError("That doesn't look like a Zoom link (https://...zoom.us/...).");
      return;
    }
    setBusy(true);
    setError(null);
    // A pasted link isn't one GAINS created, so it can't be read for
    // attendance: the meeting id is cleared.
    const { error: updateError } = await createClient()
      .from("classes")
      .update({ zoom_join_url: link || null, zoom_meeting_id: null })
      .eq("id", classId);
    setBusy(false);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    setUrl(link || null);
    setMeetingId(null);
    setEditing(false);
    router.refresh();
  }

  async function createMeeting() {
    if (url) {
      const ok = await confirm("This replaces the class's current Zoom link with a new meeting in your Zoom account.", {
        title: "Create a new Zoom meeting?",
        confirmLabel: "Create meeting",
      });
      if (!ok) return;
    }
    setBusy(true);
    setError(null);
    const res = await fetch("/api/zoom/meeting", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ classId }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setError(data.error ?? "Couldn't create the Zoom meeting.");
      return;
    }
    setUrl(data.joinUrl);
    setMeetingId(data.meetingId);
    showToast("Zoom meeting created");
    router.refresh();
  }

  async function copy() {
    if (!url) return;
    await navigator.clipboard.writeText(url);
    showToast("Zoom link copied");
  }

  return (
    <section className="mt-6 rounded-[14px] border border-line/70 bg-card shadow-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold text-ink">Zoom</h2>
          <p className="mt-0.5 text-sm text-muted">
            {url
              ? meetingId
                ? "Students see a Join Class button in their portal. Attendance can be taken from this meeting."
                : "Students see a Join Class button in their portal."
              : "Add the class's Zoom link so students can join from their portal."}
          </p>
          {url && !editing && (
            <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              {meetingNumber(url, meetingId) ? (
                <span className="font-medium text-ink">Meeting ID {meetingNumber(url, meetingId)}</span>
              ) : (
                <span className="font-medium text-ink">Zoom link saved</span>
              )}
              <button
                type="button"
                onClick={() => setShowLink((v) => !v)}
                className="text-xs font-medium text-navy underline underline-offset-2"
              >
                {showLink ? "Hide link" : "Show link"}
              </button>
            </p>
          )}
          {url && !editing && showLink && (
            <a href={url} target="_blank" rel="noreferrer" className="mt-1 block truncate text-xs text-muted underline underline-offset-2">
              {url}
            </a>
          )}
        </div>
        {!editing && (
          <div className="flex flex-wrap gap-2">
            {url && (
              <>
                <Button href={url} external target="_blank" size="sm">
                  Open Zoom
                </Button>
                {meetingId && canCreate && (
                  <Button href={`/attendance/${classSlug}#zoom-attendance`} variant="secondary" size="sm">
                    Take Attendance
                  </Button>
                )}
                <Button variant="secondary" size="sm" onClick={copy}>
                  Copy link
                </Button>
              </>
            )}
            {!canCreate && connectHref && (
              <Button href={connectHref} external variant={url ? "secondary" : "primary"} size="sm">
                Connect Zoom
              </Button>
            )}
            {canCreate && (
              <Button variant={url ? "secondary" : "primary"} size="sm" onClick={createMeeting} disabled={busy}>
                {busy ? "Creating..." : url ? "New meeting" : "Create Zoom meeting"}
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setDraft(url ?? "");
                setEditing(true);
                setError(null);
              }}
            >
              {url ? "Change link" : "Paste a link"}
            </Button>
          </div>
        )}
      </div>
      {editing && (
        <form onSubmit={saveLink} className="mt-3 flex flex-wrap gap-2">
          <Input
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="https://university.zoom.us/j/..."
            aria-label="Zoom link"
            className="min-w-0 flex-1"
          />
          <Button type="submit" size="sm" disabled={busy}>
            Save
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={() => setEditing(false)}>
            Cancel
          </Button>
          {url && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                setDraft("");
              }}
            >
              Clear
            </Button>
          )}
        </form>
      )}
      {error && <p className="mt-2 text-sm text-danger">{error}</p>}
    </section>
  );
}
