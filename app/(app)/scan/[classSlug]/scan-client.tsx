"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { normalizeStudentNumber } from "@/lib/student-lookup";
import { todayLocalDate } from "@/lib/date";
import { playBeep } from "@/lib/beep";
import type { AttendanceStatus, ParticipationType } from "@/lib/types";
import Button from "@/app/_components/button";
import { Input } from "@/app/_components/input";
import { formatTime12h } from "@/lib/time-format";
import { TarsiFigure } from "@/app/_components/tarsi-art";
import {
  enqueueScan,
  findInRoster,
  isNetworkError,
  parseQueue,
  queueKey,
  rosterKey,
  type QueuedScan,
  type RosterEntry,
} from "@/lib/offline-scan-queue";

const READER_ID = "scan-reader";

type ScanMode = "attendance" | ParticipationType;

type Stamp = { name: string; time: string; note?: string } | null;
type PendingLog = { studentId: string; name: string } | null;
type Toast = { kind: "error" | "info"; message: string; synced?: boolean } | null;

const MODE_LABELS: Record<ScanMode, string> = {
  attendance: "Attendance",
  recitation: "Recitation",
  activity: "Activity",
};

const STATUS_ORDER: AttendanceStatus[] = ["present", "absent", "excused", "late"];

const STATUS_CONFIG: Record<
  AttendanceStatus,
  { label: string; full: string; active: string; inactive: string }
> = {
  present: {
    label: "P",
    full: "Present",
    active: "bg-success text-card border-success",
    inactive: "text-card/70 border-card/25 hover:bg-white/10",
  },
  absent: {
    label: "A",
    full: "Absent",
    active: "bg-danger text-card border-danger",
    inactive: "text-card/70 border-card/25 hover:bg-white/10",
  },
  excused: {
    label: "E",
    full: "Excused",
    active: "bg-card text-navy border-card",
    inactive: "text-card/70 border-card/25 hover:bg-white/10",
  },
  late: {
    label: "L",
    full: "Late",
    active: "bg-warning text-navy border-warning",
    inactive: "text-card/70 border-card/25 hover:bg-white/10",
  },
};

export default function ScanClient({
  classId,
  className,
}: {
  classId: string;
  className: string;
}) {
  const [date, setDate] = useState(todayLocalDate());
  const [mode, setMode] = useState<ScanMode>("attendance");
  const [attendanceStatus, setAttendanceStatus] = useState<AttendanceStatus>("present");
  const [activityLabel, setActivityLabel] = useState("");
  const [running, setRunning] = useState(false);
  const [stamp, setStamp] = useState<Stamp>(null);
  const [pendingLog, setPendingLog] = useState<PendingLog>(null);
  const [toast, setToast] = useState<Toast>(null);
  const [hardwareCode, setHardwareCode] = useState("");

  const scannerRef = useRef<import("html5-qrcode").Html5Qrcode | null>(null);
  const startPromiseRef = useRef<Promise<unknown> | null>(null);
  const processingRef = useRef(false);
  const dateRef = useRef(date);
  const modeRef = useRef(mode);
  const attendanceStatusRef = useRef(attendanceStatus);
  const activityLabelRef = useRef(activityLabel);
  const hardwareInputRef = useRef<HTMLInputElement>(null);

  // Offline support for attendance scans (lib/offline-scan-queue.ts): the
  // class roster is kept on the phone so codes resolve without a
  // connection, and scans that can't upload wait in a queue that's sent
  // as soon as the connection is back.
  const rosterRef = useRef<RosterEntry[]>([]);
  const [queued, setQueued] = useState<QueuedScan[]>([]);
  const [online, setOnline] = useState(true);
  const flushingRef = useRef(false);

  function saveQueue(next: QueuedScan[]) {
    window.localStorage.setItem(queueKey(classId), JSON.stringify(next));
    setQueued(next);
  }

  async function flushQueue() {
    if (flushingRef.current) return;
    const pending = parseQueue(window.localStorage.getItem(queueKey(classId)));
    if (!pending.length) return;
    flushingRef.current = true;
    const supabase = createClient();
    const { error } = await supabase.from("attendance").upsert(
      pending.map((q) => ({
        class_id: classId,
        student_id: q.studentId,
        date: q.date,
        method: "scan" as const,
        status: q.status,
      })),
      { onConflict: "class_id,student_id,date" },
    );
    flushingRef.current = false;
    if (error) {
      if (!isNetworkError(error.message, navigator.onLine)) {
        setToast({ kind: "error", message: `Couldn't upload saved scans: ${error.message}` });
      }
      return;
    }
    // Scans made while this upload ran stay queued for the next one.
    const now = parseQueue(window.localStorage.getItem(queueKey(classId)));
    saveQueue(now.filter((q) => !pending.some((p) => p.studentId === q.studentId && p.date === q.date && p.scannedAt === q.scannedAt)));
    setToast({ kind: "info", message: `Uploaded ${pending.length} saved scan${pending.length === 1 ? "" : "s"}.`, synced: true });
  }

  useEffect(() => {
    rosterRef.current = (() => {
      try {
        return JSON.parse(window.localStorage.getItem(rosterKey(classId)) ?? "[]") as RosterEntry[];
      } catch {
        return [];
      }
    })();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restore from browser storage after mount
    setQueued(parseQueue(window.localStorage.getItem(queueKey(classId))));
    setOnline(navigator.onLine);
    (async () => {
      const { data } = await createClient()
        .from("students")
        .select("id, name, code, student_number")
        .eq("class_id", classId);
      if (data) {
        rosterRef.current = data as RosterEntry[];
        window.localStorage.setItem(rosterKey(classId), JSON.stringify(data));
      }
      flushQueue();
    })();
    const goOnline = () => {
      setOnline(true);
      flushQueue();
    };
    const goOffline = () => setOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    const retry = setInterval(flushQueue, 20000);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
      clearInterval(retry);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per class
  }, [classId]);

  useEffect(() => {
    dateRef.current = date;
  }, [date]);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    attendanceStatusRef.current = attendanceStatus;
  }, [attendanceStatus]);

  useEffect(() => {
    activityLabelRef.current = activityLabel;
  }, [activityLabel]);

  useEffect(() => {
    return () => {
      (async () => {
        try {
          // Wait for any in-flight start() to fully settle before stopping —
          // stopping mid-start aborts the camera's play() call and leaves
          // the video element broken instead of cleanly stopped.
          await startPromiseRef.current;
          await scannerRef.current?.stop();
          await scannerRef.current?.clear();
        } catch {
          // Already stopped/never started — safe to ignore.
        }
      })();
    };
  }, []);

  const canStart = mode !== "activity" || activityLabel.trim().length > 0;

  async function startScanning() {
    if (!canStart) return;
    const { Html5Qrcode } = await import("html5-qrcode");
    const scanner = new Html5Qrcode(READER_ID);
    scannerRef.current = scanner;

    const startPromise = scanner
      .start(
        { facingMode: "environment" },
        { fps: 10, qrbox: 240, aspectRatio: 1 },
        (decodedText) => handleDecoded(decodedText),
        () => {},
      )
      .then(() => setRunning(true))
      .catch(() => {
        setToast({ kind: "error", message: "Could not start the camera." });
      });
    startPromiseRef.current = startPromise;
    await startPromise;
  }

  async function stopScanning() {
    try {
      await startPromiseRef.current;
      await scannerRef.current?.stop();
      await scannerRef.current?.clear();
    } catch {}
    setRunning(false);
  }

  function handleHardwareSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!hardwareCode.trim() || !canStart) return;
    const code = hardwareCode;
    setHardwareCode("");
    handleDecoded(code);
  }

  async function handleDecoded(code: string) {
    if (processingRef.current) return;
    processingRef.current = true;

    const supabase = createClient();
    const currentDate = dateRef.current;
    const currentMode = modeRef.current;

    // The student's own class code, or their student number -- the one QR
    // a student carries for every subject (lib/student-lookup.ts). Both are
    // letters and digits only once normalized, so they're safe in the filter.
    const value = normalizeStudentNumber(code);
    // The roster on the phone first (works offline), then the database
    // (a student added since the page loaded).
    const local = value ? findInRoster(rosterRef.current, value) : null;
    const { data: student } = local
      ? { data: local }
      : value && navigator.onLine
        ? await supabase
            .from("students")
            .select("id, name, code, student_number")
            .eq("class_id", classId)
            .or(`code.eq.${value},student_number.eq.${value}`)
            .limit(1)
            .maybeSingle()
        : { data: null };

    if (!student) {
      setToast({
        kind: "error",
        message: navigator.onLine ? `Unknown code: ${code}` : `Unknown code: ${code} (offline, using the saved class list)`,
      });
      setTimeout(() => {
        processingRef.current = false;
      }, 1200);
      return;
    }

    if (currentMode === "attendance") {
      const currentStatus = attendanceStatusRef.current;
      // Offline: straight to the queue, without waiting on a request
      // that can't succeed.
      const { error: upsertError } = !navigator.onLine
        ? { error: { message: "offline" } }
        : await supabase
            .from("attendance")
            .upsert(
              {
                class_id: classId,
                student_id: student.id,
                date: currentDate,
                method: "scan",
                status: currentStatus,
              },
              { onConflict: "class_id,student_id,date" },
            );

      let savedOffline = false;
      if (upsertError) {
        if (!isNetworkError(upsertError.message, navigator.onLine)) {
          setToast({ kind: "error", message: upsertError.message });
          setTimeout(() => {
            processingRef.current = false;
          }, 1200);
          return;
        }
        saveQueue(
          enqueueScan(parseQueue(window.localStorage.getItem(queueKey(classId))), {
            studentId: student.id,
            date: currentDate,
            status: currentStatus,
            scannedAt: new Date().toISOString(),
          }),
        );
        savedOffline = true;
      }

      playBeep();
      setToast(null);
      setStamp({
        name: student.name,
        time: formatTime12h(new Date()),
        note:
          [
            currentStatus === "present" ? null : `Marked ${STATUS_CONFIG[currentStatus].full}`,
            savedOffline ? "Saved on this phone, uploads when you're back online" : null,
          ]
            .filter(Boolean)
            .join(" · ") || undefined,
      });

      setTimeout(() => {
        processingRef.current = false;
        setStamp(null);
      }, 1500);
    } else {
      // Recitation/activity: wait for the teacher to tap a 1-5 score
      // before logging anything. processingRef stays locked until then.
      playBeep();
      setToast(null);
      setPendingLog({ studentId: student.id, name: student.name });
    }
  }

  async function submitScore(score: number) {
    if (!pendingLog) return;
    const supabase = createClient();
    const currentDate = dateRef.current;
    const currentMode = modeRef.current as ParticipationType;
    const currentLabel =
      currentMode === "activity" ? activityLabelRef.current.trim() : null;

    const { error: insertError } = await supabase
      .from("participation_logs")
      .insert({
        class_id: classId,
        student_id: pendingLog.studentId,
        type: currentMode,
        label: currentLabel,
        score,
        date: currentDate,
      });

    if (insertError) {
      setToast({ kind: "error", message: insertError.message });
      setPendingLog(null);
      processingRef.current = false;
      return;
    }


    let countQuery = supabase
      .from("participation_logs")
      .select("*", { count: "exact", head: true })
      .eq("class_id", classId)
      .eq("student_id", pendingLog.studentId)
      .eq("type", currentMode)
      .eq("date", currentDate);
    if (currentLabel) countQuery = countQuery.eq("label", currentLabel);
    const { count } = await countQuery;

    const name = pendingLog.name;
    setPendingLog(null);
    setStamp({
      name,
      time: formatTime12h(new Date()),
      note: `${MODE_LABELS[currentMode]} #${count ?? 1} today. Scored ${score}/5`,
    });
    hardwareInputRef.current?.focus();

    setTimeout(() => {
      processingRef.current = false;
      setStamp(null);
    }, 1500);
  }

  return (
    <div>
      <div className="flex flex-col items-center bg-navy px-6 py-10 text-card">
        <p className="text-sm text-gold">
          Teacher scan
        </p>
        <h1 className="mt-2 font-display text-3xl font-semibold">
          {className}
        </h1>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-1 rounded-lg border border-line/40 p-1">
          {/* No Recitation mode: recitation is graded only from the
              gradebook's Recitation items, never from scans. */}
          {(["attendance", "activity"] as ScanMode[]).map(
            (m) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                disabled={running}
                className={`rounded-lg px-3 py-1.5 text-sm transition disabled:opacity-60 ${
                  mode === m
                    ? "bg-gold text-navy font-semibold"
                    : "text-card/70 hover:bg-white/5"
                }`}
              >
                {MODE_LABELS[m]}
              </button>
            ),
          )}
        </div>

        {mode === "attendance" && (
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            {STATUS_ORDER.map((status) => (
              <button
                key={status}
                onClick={() => setAttendanceStatus(status)}
                title={`Scans will be logged as ${STATUS_CONFIG[status].full}`}
                className={`rounded-lg border px-3 py-1.5 text-sm transition ${
                  attendanceStatus === status
                    ? STATUS_CONFIG[status].active
                    : STATUS_CONFIG[status].inactive
                }`}
              >
                {STATUS_CONFIG[status].full}
              </button>
            ))}
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
          <label className="flex items-center gap-2 text-sm">
            Date
            <Input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              disabled={running}
              className="!w-auto !bg-paper !py-1 font-mono"
            />
          </label>
          {mode === "activity" && (
            <label className="flex items-center gap-2 text-sm">
              Activity name
              <Input
                type="text"
                value={activityLabel}
                onChange={(e) => setActivityLabel(e.target.value)}
                disabled={running}
                placeholder="e.g. Group presentation"
                className="!w-auto !bg-paper !py-1"
              />
            </label>
          )}
        </div>

        <form
          onSubmit={handleHardwareSubmit}
          className="mt-4 flex w-full max-w-xs flex-col items-center gap-1"
        >
          <Input
            ref={hardwareInputRef}
            type="text"
            value={hardwareCode}
            onChange={(e) => setHardwareCode(e.target.value)}
            disabled={!canStart}
            placeholder="Click here, then scan with a USB/Bluetooth scanner"
            autoComplete="off"
            className="w-full bg-paper text-center font-mono"
          />
          <p className="text-xs text-card/70">
            Hardware scanner input
          </p>
        </form>

        <div className="relative mt-8 h-72 w-72">
          <div id={READER_ID} className="loupe h-72 w-72" />
          {pendingLog && (
            <div className="stamp-in absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-full bg-paper/95 px-6 text-center">
              <p className="text-lg font-bold text-ink">
                {pendingLog.name}
              </p>
              <p className="text-xs text-muted">
                Score this {mode}
              </p>
              <div className="flex gap-1.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    onClick={() => submitScore(n)}
                    className="flex h-10 w-10 items-center justify-center rounded-full bg-gold font-mono text-lg font-bold text-navy transition hover:brightness-110"
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          )}
          {stamp && (
            <div className="stamp-in pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1 rounded-full bg-paper/95">
              <TarsiFigure pose="checkin" className="h-20 w-[71px]" />
              <p className="rotate-[-6deg] border-4 border-danger px-4 py-2 text-center text-xl font-bold uppercase text-danger">
                {stamp.name}
                <span className="block font-mono text-xs font-normal">
                  {stamp.note ?? stamp.time}
                </span>
              </p>
            </div>
          )}
        </div>

        {(!online || queued.length > 0) && (
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2 rounded-lg border border-gold/40 bg-gold/10 px-3 py-2 text-sm text-card">
            <span className={`h-2 w-2 rounded-full ${online ? "bg-success" : "bg-danger"}`} />
            {online ? "Online" : "Offline: scans are saved on this phone"}
            {queued.length > 0 && (
              <>
                <span className="text-card/60">·</span>
                {queued.length} waiting to upload
                {online && (
                  <button type="button" onClick={flushQueue} className="font-medium text-gold underline underline-offset-2">
                    Upload now
                  </button>
                )}
              </>
            )}
          </div>
        )}
        {toast && (
          <p
            className={`mt-4 flex items-center gap-2 rounded-lg px-3 py-2 text-sm ${
              toast.kind === "error"
                ? "bg-danger/30 text-card"
                : "bg-success/30 text-card"
            }`}
          >
            {toast.synced && <TarsiFigure pose="checkin" className="h-10 w-9 shrink-0" />}
            {toast.message}
          </p>
        )}

        <Button
          onClick={running ? stopScanning : startScanning}
          disabled={!running && !canStart}
          className="mt-8 px-6 py-3"
        >
          {running ? "Stop camera" : "Start camera"}
        </Button>
      </div>
    </div>
  );
}
