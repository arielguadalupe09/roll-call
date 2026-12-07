"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { todayLocalDate } from "@/lib/date";
import { formatTime12h } from "@/lib/time-format";
import type { AttendanceStatus } from "@/lib/types";
import type { ZoomMatch, ZoomUnmatched } from "@/lib/zoom-attendance";
import { useToast } from "@/app/_components/toast";
import Button from "@/app/_components/button";
import CollapsibleSection from "@/app/_components/collapsible-section";
import { Input, Select } from "@/app/_components/input";

const STATUS_LABEL: Record<AttendanceStatus, string> = {
  present: "Present",
  late: "Late",
  absent: "Absent",
  excused: "Excused",
};
const MATCHED_BY: Record<NonNullable<ZoomMatch["matchedBy"]>, string> = {
  email: "by email",
  number: "by student number",
  name: "by name",
};

// "Take attendance from Zoom": reads who joined the class's Zoom meeting on
// a date (app/api/zoom/attendance), proposes Present / Late / Absent for
// every student, and saves only what the teacher confirms (method "zoom").
export default function ZoomAttendanceImport({ classId }: { classId: string }) {
  const router = useRouter();
  const { showToast } = useToast();
  const [date, setDate] = useState(todayLocalDate());
  const [grace, setGrace] = useState("15");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ meetingStart: string; sessions: number; matches: ZoomMatch[]; unmatched: ZoomUnmatched[] } | null>(
    null,
  );
  const [statuses, setStatuses] = useState<Record<string, AttendanceStatus>>({});

  async function check() {
    setLoading(true);
    setError(null);
    setResult(null);
    const res = await fetch("/api/zoom/attendance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ classId, date, graceMinutes: Number(grace) || 0 }),
    });
    const data = await res.json().catch(() => ({}));
    setLoading(false);
    if (!res.ok) {
      setError(data.error ?? "Couldn't read the Zoom meeting.");
      return;
    }
    setResult(data);
    setStatuses(Object.fromEntries((data.matches as ZoomMatch[]).map((m) => [m.studentId, m.status])));
  }

  async function save() {
    if (!result) return;
    setSaving(true);
    const { error: upsertError } = await createClient()
      .from("attendance")
      .upsert(
        result.matches.map((m) => ({
          class_id: classId,
          student_id: m.studentId,
          date,
          method: "zoom" as const,
          status: statuses[m.studentId] ?? m.status,
        })),
        { onConflict: "class_id,student_id,date" },
      );
    setSaving(false);
    if (upsertError) {
      setError(upsertError.message);
      return;
    }
    const present = result.matches.filter((m) => (statuses[m.studentId] ?? m.status) !== "absent").length;
    showToast(`Saved attendance for ${date}: ${present} of ${result.matches.length} joined`);
    setResult(null);
    router.refresh();
  }

  const counts = result
    ? result.matches.reduce(
        (acc, m) => {
          acc[statuses[m.studentId] ?? m.status]++;
          return acc;
        },
        { present: 0, late: 0, absent: 0, excused: 0 } as Record<AttendanceStatus, number>,
      )
    : null;

  return (
    <div className="mt-6">
      <CollapsibleSection title="Take attendance from Zoom" subtitle="Reads who joined this class's Zoom meeting">
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-sm text-ink">
            Date
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="!w-auto" />
          </label>
          <label className="flex flex-col gap-1 text-sm text-ink">
            Late after (minutes)
            <Input
              type="number"
              min={0}
              max={120}
              value={grace}
              onChange={(e) => setGrace(e.target.value)}
              className="!w-24"
            />
          </label>
          <Button onClick={check} disabled={loading}>
            {loading ? "Reading Zoom..." : "Check Zoom"}
          </Button>
        </div>
        {error && <p className="mt-3 text-sm text-danger">{error}</p>}

        {result && counts && (
          <div className="mt-4">
            <p className="text-sm text-muted">
              Class started {formatTime12h(result.meetingStart)}
              {result.sessions > 1 ? ` (${result.sessions} Zoom sessions that day)` : ""}. {counts.present} present,{" "}
              {counts.late} late, {counts.absent} absent. Check the list, then save.
            </p>
            <div className="mt-3 max-h-[28rem] overflow-y-auto rounded-lg border border-line">
              <table className="w-full border-collapse text-sm">
                <thead className="sticky top-0 bg-slate-light text-xs font-semibold text-navy">
                  <tr>
                    <th className="px-3 py-2 text-left">Student</th>
                    <th className="px-3 py-2 text-left">In Zoom as</th>
                    <th className="px-3 py-2 text-left">Joined</th>
                    <th className="px-3 py-2 text-left">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {result.matches.map((m) => (
                    <tr key={m.studentId} className="border-t border-line">
                      <td className="px-3 py-2 text-ink">{m.name}</td>
                      <td className="px-3 py-2 text-muted">
                        {m.participantName ? (
                          <>
                            {m.participantName} <span className="text-xs">({MATCHED_BY[m.matchedBy!]})</span>
                          </>
                        ) : (
                          "Not found"
                        )}
                      </td>
                      <td className="px-3 py-2 text-muted">
                        {m.joinTime ? `${formatTime12h(m.joinTime)} · ${m.minutes} min` : "—"}
                      </td>
                      <td className="px-3 py-1.5">
                        <Select
                          value={statuses[m.studentId] ?? m.status}
                          onChange={(e) => setStatuses((s) => ({ ...s, [m.studentId]: e.target.value as AttendanceStatus }))}
                          aria-label={`Status for ${m.name}`}
                          className="!w-auto !py-1"
                        >
                          {(["present", "late", "absent", "excused"] as AttendanceStatus[]).map((st) => (
                            <option key={st} value={st}>
                              {STATUS_LABEL[st]}
                            </option>
                          ))}
                        </Select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {result.unmatched.length > 0 && (
              <div className="mt-3 rounded-lg bg-gold-soft px-4 py-3 text-sm text-ink">
                <p className="font-semibold">In Zoom but not matched to a student ({result.unmatched.length})</p>
                <p className="mt-1 text-muted">
                  Probably you, a guest, or a student using a nickname. Set those students above by hand.
                </p>
                <ul className="mt-2 flex flex-col gap-0.5">
                  {result.unmatched.map((u) => (
                    <li key={`${u.name}-${u.joinTime}`}>
                      {u.name}
                      {u.email ? ` (${u.email})` : ""} · joined {formatTime12h(u.joinTime)}
                      {u.reason === "ambiguous" ? " · fits more than one student" : ""}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="mt-4 flex gap-2">
              <Button onClick={save} disabled={saving}>
                {saving ? "Saving..." : `Save attendance for ${date}`}
              </Button>
              <Button variant="secondary" onClick={() => setResult(null)}>
                Cancel
              </Button>
            </div>
          </div>
        )}
      </CollapsibleSection>
    </div>
  );
}
