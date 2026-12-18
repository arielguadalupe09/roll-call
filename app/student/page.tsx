"use client";

import { TarsiSays } from "@/app/_components/tarsi";
import { TarsiFigure } from "@/app/_components/tarsi-art";
import EmptyState from "@/app/_components/empty-state";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { formatDateLabel } from "@/lib/date";
import { gradeDescriptive } from "@/lib/dhvsu-grade";
import { getDeviceId } from "@/lib/device-id";
import CollapsibleSection from "@/app/_components/collapsible-section";
import StudentCodeEntry from "@/app/_components/student-code-entry";
import Button from "@/app/_components/button";
import { Card, CardHeader } from "@/app/_components/card";
import { Input, Select } from "@/app/_components/input";
import PortalTopBar, { PortalBottomTabs, type PortalTab } from "@/app/_components/portal-topbar";
import { toSentenceCase } from "@/lib/text-format";
import {
  STUDENT_CODE_KEY,
  STUDENT_CODE_CONFIRMED_KEY,
  type AssessmentEntry,
  type StudentProfile as Profile,
} from "@/lib/student-profile";
import { EXAM_KIND_LABEL, type AttendanceStatus, type Period, type SubmissionStatus } from "@/lib/types";
import { StatusRing } from "@/app/_components/status-ring";
import ExcuseForm, { ExcuseBadge } from "./excuse-form";

type Step = "code" | "profile";

// display-mode doesn't change mid-session, so this never needs to notify
// subscribers -- useSyncExternalStore still gives the correct hydration-safe
// answer: false on the server (and briefly on the client, matching it),
// then the real value once mounted, without a manual effect+setState.
function subscribeNoop() {
  return () => {};
}
function getIsStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    // iOS Safari's own flag -- there's no `display-mode` media query support there.
    (window.navigator as { standalone?: boolean }).standalone === true
  );
}
function getIsStandaloneServer() {
  return false;
}

const NOTICE_PERIOD: Record<Period, string> = { prelim: "Prelim", midterm: "Midterm", finals: "Finals" };

function formatEquivalent(value: number | "FA"): string {
  return value === "FA" ? "FA" : value.toFixed(2);
}

// A term's own equivalent and descriptive, e.g. "2.75 · Pass".
function TermRemark({ equivalent }: { equivalent: number | "FA" | null | undefined }) {
  if (equivalent == null) return null;
  return (
    <span className="block font-sans text-xs font-normal text-muted">
      {formatEquivalent(equivalent)} · {gradeDescriptive(equivalent)}
    </span>
  );
}

function formatGrade(value: number | null): string {
  return value == null ? "Not yet graded" : value.toFixed(2);
}

const RECENT_TONE: Record<AttendanceStatus, string> = {
  present: "text-success-text",
  late: "text-warning-text",
  excused: "text-navy",
  absent: "text-danger",
};

const STATUS_LABEL: Record<AttendanceStatus, string> = {
  present: "Present",
  absent: "Absent",
  excused: "Excused",
  late: "Late",
};

const SUBMISSION_STATUS_LABEL: Record<SubmissionStatus, string> = {
  missing: "Not submitted",
  submitted: "Submitted",
  graded: "Graded",
};

const EXAM_STATUS_LABEL: Record<string, string> = {
  not_started: "Not started",
  in_progress: "In progress",
  submitted: "Submitted",
};

function AssessmentSection({ title, entries }: { title: string; entries: AssessmentEntry[] }) {
  return (
    <CollapsibleSection title={title} subtitle={`${entries.length} recorded`}>
      {entries.length === 0 ? (
        <p className="text-sm text-muted">Nothing recorded yet.</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {entries.map((e, i) => (
            <li key={i} className="flex items-center justify-between gap-3 text-sm text-ink">
              <span className="min-w-0 flex-1">
                {e.title}
                {e.date && <span className="ml-2 text-xs text-muted">{formatDateLabel(e.date)}</span>}
              </span>
              <span className="whitespace-nowrap text-muted">
                {e.score == null ? "Not yet graded" : `${e.score}/${e.maxScore}`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </CollapsibleSection>
  );
}

// Opt-in "your grade is posted" emails (/api/student/email, lib/notify.ts).
// The email never contains the grade itself, only a link back here.
function GradeEmailCard({
  getCode,
  email,
  onSaved,
}: {
  getCode: () => string;
  email: string | null;
  onSaved: (email: string | null) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(email ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(next: string) {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/student/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: getCode(), deviceId: getDeviceId(), email: next }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Couldn't save your email. Try again.");
        return;
      }
      onSaved(data.email ?? null);
      setValue(data.email ?? "");
      setEditing(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader
        title="Email me when grades are posted"
        subtitle="We'll only say a grade is out. Your grades stay here, behind your code."
      />
      {email && !editing ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="truncate text-ink">{email}</span>
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>
              Change
            </Button>
            <Button size="sm" variant="secondary" disabled={saving} onClick={() => save("")}>
              Remove
            </Button>
          </div>
        </div>
      ) : (
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (value.trim()) save(value);
          }}
        >
          <Input
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="you@example.com"
            aria-label="Email address"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className="min-w-0 flex-1"
          />
          <Button size="sm" type="submit" disabled={saving || !value.trim()}>
            {saving ? "Saving..." : "Save"}
          </Button>
          {email && (
            <Button size="sm" variant="secondary" type="button" onClick={() => setEditing(false)}>
              Cancel
            </Button>
          )}
        </form>
      )}
      {error && <p className="mt-2 text-sm text-danger">{error}</p>}
    </Card>
  );
}

// "DIMAALA, LEA FAITH C." -> ", Lea" (first given name, capitalized).
function welcomeName(name: string | null | undefined): string {
  const given = name?.split(",")[1]?.trim().split(/\s+/)[0];
  if (!given) return "";
  return `, ${given.charAt(0).toUpperCase()}${given.slice(1).toLowerCase()}`;
}

export default function StudentProfilePage() {
  const [step, setStep] = useState<Step>("code");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [rememberedProfile, setRememberedProfile] = useState<Profile | null>(null);
  const [tab, setTab] = useState<PortalTab>("overview");
  const [uploading, setUploading] = useState<Record<string, boolean>>({});
  const [submitErrors, setSubmitErrors] = useState<Record<string, string>>({});
  const [pendingFiles, setPendingFiles] = useState<Record<string, File | null>>({});
  const [resubmitting, setResubmitting] = useState<Record<string, boolean>>({});
  // Read once after mount (not inline during render, which the linter
  // flags as an impure render read) -- exam availability windows don't
  // need second-by-second freshness, just roughly "now" for the session.
  const [nowMs, setNowMs] = useState(0);
  const [installPrompt, setInstallPrompt] = useState<Event | null>(null);
  const installed = useSyncExternalStore(subscribeNoop, getIsStandalone, getIsStandaloneServer);

  const activeCodeRef = useRef("");
  // From the projector QR (/student?room=123456): sent with every profile
  // load until it checks the student in.
  const [urlRoomCode, setUrlRoomCode] = useState<string | null>(null);
  const urlRoomCodeRef = useRef<string | null>(null);

  // Chrome/Android only offers "Add to Home Screen" as a full install (not
  // just a bookmark shortcut) once a service worker is registered for this
  // scope -- see public/checkin-sw.js for why it does nothing beyond that.
  // Carried over from the old standalone /checkin page now that this route
  // covers both jobs.
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/checkin-sw.js").catch(() => {});
    }

    function onBeforeInstallPrompt(e: Event) {
      e.preventDefault();
      setInstallPrompt(e);
    }
    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
  }, []);

  async function handleInstallClick() {
    const promptEvent = installPrompt as Event & {
      prompt: () => Promise<void>;
      userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
    };
    if (!promptEvent) return;
    await promptEvent.prompt();
    await promptEvent.userChoice;
    setInstallPrompt(null);
  }

  useEffect(() => {
    const id = requestAnimationFrame(() => setNowMs(Date.now()));
    return () => cancelAnimationFrame(id);
  }, []);

  // classId picks one of the student's subjects when their student number
  // covers several; it defaults to the subject already on screen.
  async function refreshProfile(rawCode: string, classId = profile?.classId, roomCode = urlRoomCodeRef.current) {
    const res = await fetch("/api/student/profile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: rawCode, deviceId: getDeviceId(), classId, roomCode }),
    });
    const data = await res.json();
    if (res.ok) setProfile(data as Profile);
    return res.ok;
  }

  // The absence (date) whose excuse form is open in Attendance history.
  const [excuseDate, setExcuseDate] = useState<string | null>(null);
  const [roomCodeInput, setRoomCodeInput] = useState("");
  const [submittingRoomCode, setSubmittingRoomCode] = useState(false);
  async function submitRoomCode(e: React.FormEvent) {
    e.preventDefault();
    if (!activeCodeRef.current) return;
    setSubmittingRoomCode(true);
    await refreshProfile(activeCodeRef.current, profile?.classId, roomCodeInput);
    setSubmittingRoomCode(false);
    setRoomCodeInput("");
  }

  const [switchingSubject, setSwitchingSubject] = useState(false);
  async function switchSubject(classId: string) {
    if (!activeCodeRef.current || classId === profile?.classId) return;
    setSwitchingSubject(true);
    const ok = await refreshProfile(activeCodeRef.current, classId);
    setSwitchingSubject(false);
    if (ok) setTab("overview");
  }

  // A remembered code from a *previous, closed* session is only ever a
  // suggestion -- it's staged into rememberedProfile and requires an
  // explicit "Continue" click before its grades/attendance are shown. This
  // device's browser storage has no idea whether the person now holding it
  // is still the same student who last used it (a shared classroom tablet,
  // a borrowed phone), so auto-loading straight into the profile would leak
  // the previous student's data to whoever opens the page next.
  //
  // A code confirmed *within this same still-open browser session* (e.g.
  // redirected here straight from the login page's Student tab, or
  // reloading right after confirming) skips the prompt -- sessionStorage
  // doesn't survive the browser/tab actually closing, so it can't be used
  // to trust a code across a full close-and-reopen the way localStorage's
  // persistence would.
  useEffect(() => {
    const url = new URL(window.location.href);
    const room = url.searchParams.get("room");
    if (room) {
      urlRoomCodeRef.current = room;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from the URL on mount
      setUrlRoomCode(room);
      url.searchParams.delete("room");
      window.history.replaceState({}, "", url.toString());
    }
    const remembered = window.localStorage.getItem(STUDENT_CODE_KEY);
    if (!remembered) return;
    const confirmedThisSession = window.sessionStorage.getItem(STUDENT_CODE_CONFIRMED_KEY) === remembered;
    let cancelled = false;

    (async () => {
      const res = await fetch("/api/student/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: remembered, deviceId: getDeviceId(), roomCode: room }),
      });
      const data = await res.json();
      if (cancelled) return;

      if (!res.ok) {
        // A remembered code stopped working (e.g. device reset by a
        // teacher) -- fall back to asking for it again instead of looping.
        window.localStorage.removeItem(STUDENT_CODE_KEY);
        return;
      }
      if (confirmedThisSession) {
        activeCodeRef.current = remembered;
        setProfile(data as Profile);
        setStep("profile");
      } else {
        setRememberedProfile(data as Profile);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  function continueAsRemembered() {
    const remembered = window.localStorage.getItem(STUDENT_CODE_KEY);
    if (!rememberedProfile || !remembered) return;
    window.sessionStorage.setItem(STUDENT_CODE_CONFIRMED_KEY, remembered);
    activeCodeRef.current = remembered;
    setProfile(rememberedProfile);
    setStep("profile");
  }

  function notRemembered() {
    window.localStorage.removeItem(STUDENT_CODE_KEY);
    window.sessionStorage.removeItem(STUDENT_CODE_CONFIRMED_KEY);
    setRememberedProfile(null);
  }

  async function turnInAssignment(assignmentId: string) {
    const file = pendingFiles[assignmentId];
    if (!file || !activeCodeRef.current) return;
    setUploading((prev) => ({ ...prev, [assignmentId]: true }));
    setSubmitErrors((prev) => ({ ...prev, [assignmentId]: "" }));

    const formData = new FormData();
    formData.append("code", activeCodeRef.current);
    formData.append("deviceId", getDeviceId());
    formData.append("assignmentId", assignmentId);
    formData.append("file", file);

    const res = await fetch("/api/student/submit-assignment", {
      method: "POST",
      body: formData,
    });
    const data = await res.json();

    if (!res.ok) {
      setUploading((prev) => ({ ...prev, [assignmentId]: false }));
      setSubmitErrors((prev) => ({ ...prev, [assignmentId]: data.error ?? "Could not submit file." }));
      return;
    }

    await refreshProfile(activeCodeRef.current);
    setUploading((prev) => ({ ...prev, [assignmentId]: false }));
    setPendingFiles((prev) => ({ ...prev, [assignmentId]: null }));
    setResubmitting((prev) => ({ ...prev, [assignmentId]: false }));
  }

  function switchCode() {
    window.localStorage.removeItem(STUDENT_CODE_KEY);
    window.sessionStorage.removeItem(STUDENT_CODE_CONFIRMED_KEY);
    setProfile(null);
    setRememberedProfile(null);
    setStep("code");
  }

  // The latest grade the teacher has released: the final rating once it's
  // out, else the last released term.
  const latestGrade = (() => {
    if (!profile) return null;
    const fg = profile.finalGrade;
    if (fg.final != null) return { label: "Final grade", value: fg.final, equivalent: fg.equivalent ?? null };
    const order: Period[] = ["finals", "midterm", "prelim"];
    for (const p of order) {
      const v = fg[p];
      if (v != null && (!fg.released || fg.released.includes(p))) {
        return { label: NOTICE_PERIOD[p], value: v, equivalent: fg.termEquivalents?.[p] ?? null };
      }
    }
    return null;
  })();

  // Overview's top row: the attendance ring beside the latest released grade.
  const attendanceCard = profile && (
    <div className="grid grid-cols-2 gap-3">
      <button
        type="button"
        onClick={() => setTab("attendance")}
        className="flex flex-col items-center justify-center gap-1 rounded-2xl bg-card p-4 text-center transition hover:shadow-md"
      >
        <StatusRing rate={profile.attendancePercent == null ? null : profile.attendancePercent / 100} size={84} />
        <span className="mt-1 text-sm text-muted">Attendance</span>
      </button>
      <button
        type="button"
        onClick={() => setTab("grades")}
        className="flex flex-col justify-center gap-0.5 rounded-2xl bg-card p-4 text-left transition hover:shadow-md"
      >
        <span className="text-sm text-muted">{latestGrade?.label ?? "Grades"}</span>
        {latestGrade ? (
          <>
            <span className="font-mono text-3xl font-bold text-navy">
              {latestGrade.equivalent != null ? formatEquivalent(latestGrade.equivalent) : latestGrade.value}
            </span>
            {latestGrade.equivalent != null && (
              <span className="text-sm font-semibold text-success-text">{gradeDescriptive(latestGrade.equivalent)}</span>
            )}
          </>
        ) : (
          <span className="text-sm font-medium text-ink">Not released yet</span>
        )}
      </button>
    </div>
  );

  // The last few class days, with Send excuse on an absence (it opens the
  // form in Attendance history).
  const recentDaysCard = profile && profile.attendanceEntries.length > 0 && (
    <section className="rounded-2xl bg-card p-4">
      <div className="flex items-baseline justify-between">
        <p className="font-semibold text-ink">Recent days</p>
        <button type="button" onClick={() => setTab("attendance")} className="text-sm font-medium text-navy underline underline-offset-2">
          All
        </button>
      </div>
      <ul className="mt-2 flex flex-col">
        {[...profile.attendanceEntries]
          .reverse()
          .slice(0, 4)
          .map((entry) => {
            const excuse = profile.excuses?.find((x) => x.date === entry.date);
            const canExcuse = entry.status === "absent" && excuse?.status !== "pending" && !!profile.classId;
            return (
              <li key={entry.date} className="flex items-center justify-between gap-2 border-t border-line/70 py-2 text-sm first:border-t-0">
                <span>{formatDateLabel(entry.date, { weekday: true })}</span>
                <span className="flex items-center gap-2">
                  {excuse && <ExcuseBadge status={excuse.status} />}
                  {canExcuse && (
                    <button
                      type="button"
                      onClick={() => {
                        setExcuseDate(entry.date);
                        setTab("attendance");
                      }}
                      className="text-xs font-semibold text-navy underline underline-offset-2"
                    >
                      Send excuse
                    </button>
                  )}
                  <span className={`font-medium ${RECENT_TONE[entry.status]}`}>{STATUS_LABEL[entry.status]}</span>
                </span>
              </li>
            );
          })}
      </ul>
    </section>
  );

  // A term the teacher hasn't released yet reads as such, not as ungraded.
  const termGrade = (period: Period) =>
    profile && profile.finalGrade.released && !profile.finalGrade.released.includes(period)
      ? "Not yet released"
      : formatGrade(profile?.finalGrade[period] ?? null);

  const gradesCard = profile && (
    <Card>
      <CardHeader title="Grades" />
      <dl className="grid grid-cols-2 gap-3 text-sm">
        {profile.usePrelims && (
          <div>
            <dt className="text-muted">Prelim</dt>
            <dd className="font-mono font-medium">
              {termGrade("prelim")}
              <TermRemark equivalent={profile.finalGrade.termEquivalents?.prelim} />
            </dd>
          </div>
        )}
        <div>
          <dt className="text-muted">Midterm</dt>
          <dd className="font-mono font-medium">
              {termGrade("midterm")}
              <TermRemark equivalent={profile.finalGrade.termEquivalents?.midterm} />
            </dd>
        </div>
        <div>
          <dt className="text-muted">Finals</dt>
          <dd className="font-mono font-medium">
              {termGrade("finals")}
              <TermRemark equivalent={profile.finalGrade.termEquivalents?.finals} />
            </dd>
        </div>
      </dl>
      <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
        <dt className="font-medium text-ink">Final grade</dt>
        <dd className="font-mono text-base font-semibold text-ink">
          {profile.finalGrade.final == null
            ? profile.finalGrade.released
              ? "Not yet released"
              : "Not yet graded"
            : `${profile.finalGrade.final}${profile.finalGrade.equivalent != null ? ` · ${formatEquivalent(profile.finalGrade.equivalent)} ${gradeDescriptive(profile.finalGrade.equivalent)}` : ""}`}
        </dd>
      </div>
      {profile.whatIf && profile.whatIf.length > 0 && (
        <div className="mt-4 border-t border-line pt-3">
          <p className="text-sm font-medium text-ink">What you need on Finals</p>
          <p className="mt-0.5 text-xs text-muted">
            The Finals term grade that gets you each final grade, based on your released{" "}
            {profile.usePrelims ? "Prelim and Midterm" : "Midterm"}.
          </p>
          <ul className="mt-2 grid grid-cols-3 gap-1.5 text-xs">
            {profile.whatIf.map((t) => (
              <li
                key={t.equivalent}
                className={`flex flex-col rounded-md border px-2 py-1.5 ${
                  t.needed == null ? "border-line text-ink/40" : t.equivalent === 3 ? "border-gold/60 bg-gold-soft" : "border-line"
                }`}
              >
                <span className="font-mono font-semibold">{formatEquivalent(t.equivalent)}</span>
                <span className="font-mono">
                  {t.needed == null ? "Out of reach" : t.needed === 0 ? "Secured" : `${t.needed % 1 === 0 ? t.needed : t.needed.toFixed(2)}+`}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[11px] text-muted">
            A guide only: your teacher&apos;s computed grade is final, and too many absences still mean FA.
          </p>
        </div>
      )}
    </Card>
  );

  const attendanceHistoryCard = profile && (
    <CollapsibleSection
      title="Attendance history"
      subtitle={`${profile.attendanceEntries.length} session${profile.attendanceEntries.length === 1 ? "" : "s"}`}
      defaultOpen
    >
      {profile.attendanceEntries.length === 0 ? (
        <EmptyState compact message="No sessions recorded yet." />
      ) : (
        <ul className="flex flex-col gap-1.5">
          {[...profile.attendanceEntries].reverse().map((entry) => {
            const excuse = profile.excuses?.find((x) => x.date === entry.date);
            // Absences can be excused; an approved one already reads Excused.
            const canExcuse =
              entry.status === "absent" && excuse?.status !== "pending" && !!profile.classId;
            return (
              <li key={entry.date} className="text-sm text-ink">
                <div className="flex items-center justify-between gap-2">
                  <span>{formatDateLabel(entry.date, { weekday: true })}</span>
                  <span className="flex items-center gap-2">
                    {excuse && <ExcuseBadge status={excuse.status} />}
                    {canExcuse && excuseDate !== entry.date && (
                      <button
                        type="button"
                        onClick={() => setExcuseDate(entry.date)}
                        className="text-xs font-medium text-navy underline underline-offset-2"
                      >
                        {excuse?.status === "rejected" ? "Send again" : "Send excuse"}
                      </button>
                    )}
                    <span className="text-muted">{STATUS_LABEL[entry.status]}</span>
                  </span>
                </div>
                {excuseDate === entry.date && (
                  <ExcuseForm
                    getCode={() => activeCodeRef.current}
                    classId={profile.classId!}
                    date={entry.date}
                    onCancel={() => setExcuseDate(null)}
                    onSent={async () => {
                      setExcuseDate(null);
                      await refreshProfile(activeCodeRef.current);
                    }}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </CollapsibleSection>
  );

  return (
    <div className="flex flex-1 flex-col bg-paper">
      {step === "code" && (
        <>
          <PortalTopBar eyebrow="GAINS" title="Student portal" />
          <main className="mx-auto w-full max-w-xl flex-1 px-4 py-10 sm:px-8">
            {rememberedProfile && (
              <div className="ledger-page mb-4 flex flex-col gap-3 rounded-lg border border-line p-6 text-ink sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <TarsiFigure pose="hello" className="h-20 w-[71px] shrink-0" />
                  <div>
                  <p className="text-sm text-muted">Welcome back,</p>
                  <p className="text-lg font-semibold">{rememberedProfile.studentName}</p>
                  <p className="text-sm text-muted">{rememberedProfile.className}</p>
                  </div>
                </div>
                <div className="flex shrink-0 gap-2">
                  <Button onClick={continueAsRemembered}>Continue</Button>
                  <Button variant="secondary" onClick={notRemembered}>
                    Not me
                  </Button>
                </div>
              </div>
            )}
            {!rememberedProfile && (
              <TarsiSays className="mb-5">
                <p className="font-bold">Hi! I&apos;m Tarsi.</p>
                <p className="mt-0.5 text-xs leading-snug text-ink/75">
                  Scan your card or type your student number, and I&apos;ll find your classes,
                  grades and announcements.
                </p>
              </TarsiSays>
            )}
            <StudentCodeEntry
              roomCode={urlRoomCode}
              prompt="Scan the QR code on your personal card, or type your student number below. If your teacher has a session open, this also checks you in."
              submitLabel="Continue"
              onSuccess={(resolvedProfile, resolvedCode) => {
                window.localStorage.setItem(STUDENT_CODE_KEY, resolvedCode);
                window.sessionStorage.setItem(STUDENT_CODE_CONFIRMED_KEY, resolvedCode);
                activeCodeRef.current = resolvedCode;
                setRememberedProfile(null);
                setProfile(resolvedProfile);
                setStep("profile");
              }}
            />
            {!installed && (
              <div className="mt-4 flex flex-col items-center gap-2 text-center">
                {installPrompt ? (
                  <Button size="sm" variant="secondary" onClick={handleInstallClick}>
                    Install app
                  </Button>
                ) : (
                  <p className="text-xs text-muted">
                    On iPhone: tap Share, then &quot;Add to Home Screen&quot; for one-tap check-in
                    next time.
                  </p>
                )}
              </div>
            )}
          </main>
        </>
      )}

      {step === "profile" && profile && (
        <>
          <PortalTopBar
            eyebrow={profile.studentName}
            title={profile.className}
            tab={tab}
            onTabChange={setTab}
            onBack={switchCode}
            backLabel="Switch code"
          />
          <PortalBottomTabs
            tab={tab}
            onTabChange={(t) => {
              setTab(t);
              window.scrollTo({ top: 0 });
            }}
          />
          <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-4 px-4 pt-6 pb-24 sm:px-8 sm:pb-6">
            {(profile.subjects?.length ?? 0) > 1 && (
              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-muted">Subject</span>
                <Select
                  value={profile.classId}
                  onChange={(e) => switchSubject(e.target.value)}
                  disabled={switchingSubject}
                  aria-label="Choose a subject"
                  className="w-full"
                >
                  {profile.subjects!.map((s) => (
                    <option key={s.classId} value={s.classId}>
                      {[s.subject, s.className].filter(Boolean).join(" · ")}
                      {s.teacherName ? ` (${s.teacherName})` : ""}
                      {s.archived ? " (past)" : ""}
                    </option>
                  ))}
                </Select>
              </label>
            )}
            {(profile.roomCodeNeeded?.length ?? 0) > 0 && (
              <form
                onSubmit={submitRoomCode}
                className="flex flex-col gap-2 rounded-[14px] border border-gold/50 bg-gold-soft px-4 py-3"
              >
                <p className="text-sm font-semibold text-ink">
                  Enter the room code to check in to {profile.roomCodeNeeded!.map((r) => r.className).join(", ")}
                </p>
                <p className="text-xs text-muted">
                  It&apos;s the 6-digit number on your teacher&apos;s screen. It changes every 30 seconds, or scan the
                  QR on the screen with your camera.
                </p>
                <div className="flex gap-2">
                  <Input
                    value={roomCodeInput}
                    onChange={(e) => setRoomCodeInput(e.target.value.replace(/[^\d ]/g, "").slice(0, 7))}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    placeholder="123 456"
                    aria-label="Room code"
                    className="font-mono tracking-widest"
                  />
                  <Button type="submit" disabled={submittingRoomCode || roomCodeInput.replace(/\D/g, "").length !== 6}>
                    {submittingRoomCode ? "Checking..." : "Check in"}
                  </Button>
                </div>
                {profile.roomCodeRejected && (
                  <p className="text-xs font-medium text-danger">That code didn&apos;t match. Try the one on screen now.</p>
                )}
              </form>
            )}
            {(profile.checkedInClassNames?.length ?? 0) > 0 || profile.justCheckedIn ? (
              <div role="status" className="flex items-center gap-3 rounded-2xl bg-card p-4 shadow-[0_6px_20px_rgba(20,33,61,0.08)]">
                <TarsiFigure pose="checkin" className="h-20 w-[71px] shrink-0" />
                <div className="min-w-0">
                  <p className="font-semibold text-success-text">You&apos;re checked in</p>
                  <p className="text-sm text-muted">
                    Marked present for today&apos;s session
                    {(profile.subjects?.length ?? 0) > 1 && profile.checkedInClassNames?.length
                      ? ` in ${profile.checkedInClassNames.join(", ")}`
                      : ""}
                    .
                  </p>
                </div>
              </div>
            ) : (
              // Shown instead when no check-in session is running.
              <TarsiSays avatar="mark">
                <p className="font-semibold">
                  Welcome to the GAINS student portal{welcomeName(profile.studentName)}!
                </p>
                <p className="mt-0.5 text-xs leading-snug text-ink/75">
                  I&apos;m Tarsi. Your attendance, grades and class news are all here.
                </p>
              </TarsiSays>
            )}
            {profile.zoomJoinUrl && (
              <a
                href={profile.zoomJoinUrl}
                target="_blank"
                rel="noreferrer"
                className="flex h-12 items-center justify-center gap-2 rounded-xl bg-navy text-base font-bold text-card transition hover:bg-navy-soft"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <rect x="3" y="6" width="13" height="12" rx="2" />
                  <path d="M16 10l5-3v10l-5-3z" strokeLinejoin="round" />
                </svg>
                Join Class on Zoom
              </a>
            )}
            {(profile.gradeNotices ?? [])
              .filter((n) => n.isNew)
              .map((n) => (
                <div
                  key={n.period}
                  role="status"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-gold/50 bg-gold-soft px-4 py-3"
                >
                  <div className="flex items-center gap-3">
                  <TarsiFigure pose="grades" className="h-20 w-[71px] shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-ink">
                      Your {NOTICE_PERIOD[n.period]} grade is out
                      <span className="ml-2 rounded-full bg-danger/15 px-2 py-0.5 align-middle text-[10px] font-semibold text-danger">
                        New
                      </span>
                    </p>
                    <p className="mt-0.5 font-mono text-sm text-ink">
                      {n.grade.toFixed(2)}
                      {n.equivalent != null && (
                        <>
                          {" · "}
                          {formatEquivalent(n.equivalent)}
                          <span className="font-sans"> · {n.descriptive}</span>
                        </>
                      )}
                    </p>
                  </div>
                  </div>
                  <Button size="sm" variant="secondary" onClick={() => setTab("grades")}>
                    View grades
                  </Button>
                </div>
              ))}
            {tab === "overview" && (
              <>
                {profile.announcements.length > 0 && (
                  <CollapsibleSection
                    title="Announcements"
                    subtitle={`${profile.announcements.length} recent`}
                  >
                    <ul className="flex flex-col gap-3">
                      {profile.announcements.map((a) => (
                        <li key={a.id} className="text-ink">
                          <p className="text-base font-semibold">{a.title}</p>
                          <p className="mt-1 whitespace-pre-wrap text-sm text-ink/80">{a.body}</p>
                          <p className="mt-1 font-mono text-xs text-muted">
                            {new Date(a.created_at).toLocaleString()}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </CollapsibleSection>
                )}

                {attendanceCard}
                {recentDaysCard}

                <CollapsibleSection
                  title="Video lectures"
                  subtitle={`${profile.videoLectures.length} posted`}
                >
                  {profile.videoLectures.length === 0 ? (
                    <EmptyState compact message="No lectures posted yet." />
                  ) : (
                    <ul className="flex flex-col gap-4">
                      {profile.videoLectures.map((lecture) => (
                        <li key={lecture.id} className="text-ink">
                          <p className="font-medium">{toSentenceCase(lecture.title)}</p>
                          {lecture.description && (
                            <p className="mt-1 whitespace-pre-wrap text-sm text-muted">
                              {lecture.description}
                            </p>
                          )}
                          {lecture.signedUrl ? (
                            <div className="mt-2 overflow-hidden rounded-[14px] border border-line">
                              <video controls className="w-full" src={lecture.signedUrl} />
                            </div>
                          ) : lecture.videoUrl ? (
                            <Button
                              href={lecture.videoUrl}
                              external
                              target="_blank"
                              variant="secondary"
                              size="sm"
                              className="mt-2"
                            >
                              Watch on external site
                            </Button>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  )}
                </CollapsibleSection>

                <CollapsibleSection
                  title="Assignments"
                  subtitle={`${profile.assignments.length} assigned`}
                >
                  {profile.assignments.length === 0 ? (
                    <EmptyState compact message="No assignments yet." />
                  ) : (
                    <ul className="flex flex-col gap-4">
                      {profile.assignments.map((a) => {
                        const turnedIn = a.status !== "missing" && !!a.fileName;
                        const showPicker = !turnedIn || resubmitting[a.assignmentId];
                        const pendingFile = pendingFiles[a.assignmentId];

                        return (
                          <li key={a.assignmentId} className="text-ink">
                            <div className="flex items-baseline justify-between gap-2">
                              <p className="font-medium">{a.title}</p>
                              <span className="whitespace-nowrap text-xs text-muted">
                                {SUBMISSION_STATUS_LABEL[a.status]}
                              </span>
                            </div>
                            {a.description && (
                              <p className="mt-1 whitespace-pre-wrap text-sm text-muted">
                                {a.description}
                              </p>
                            )}
                            <p className="mt-1 text-xs text-muted">
                              {a.dueDate ? `Due ${a.dueDate}` : "No due date"} · Max {a.maxScore}
                            </p>
                            {a.status === "graded" && (
                              <p className="mt-1 text-sm">
                                Score: <span className="font-medium">{a.score ?? "--"}</span>
                                {a.feedback && (
                                  <span className="block text-muted">{a.feedback}</span>
                                )}
                              </p>
                            )}

                            {turnedIn && (
                              <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-success/10 px-3 py-2 text-sm text-success-text">
                                <span>✓ Turned in</span>
                                {a.fileSignedUrl && (
                                  <a
                                    href={a.fileSignedUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="underline underline-offset-2"
                                  >
                                    {a.fileName}
                                  </a>
                                )}
                              </div>
                            )}

                            {showPicker ? (
                              <div className="mt-2">
                                <input
                                  type="file"
                                  disabled={!!uploading[a.assignmentId]}
                                  onChange={(e) =>
                                    setPendingFiles((prev) => ({
                                      ...prev,
                                      [a.assignmentId]: e.target.files?.[0] ?? null,
                                    }))
                                  }
                                  className="text-xs text-muted file:mr-3 file:rounded-lg file:border-0 file:bg-navy file:px-2.5 file:py-1 file:text-xs file:font-medium file:text-card file:transition hover:file:brightness-110 file:cursor-pointer"
                                />
                                {pendingFile && (
                                  <p className="mt-1 text-xs text-muted">
                                    Ready to turn in: {pendingFile.name}
                                  </p>
                                )}
                                <Button
                                  size="sm"
                                  className="mt-2 block"
                                  onClick={() => turnInAssignment(a.assignmentId)}
                                  disabled={!pendingFile || !!uploading[a.assignmentId]}
                                >
                                  {uploading[a.assignmentId] ? "Turning in..." : "Turn in assignment"}
                                </Button>
                                {submitErrors[a.assignmentId] && (
                                  <p className="mt-1 text-xs text-danger">{submitErrors[a.assignmentId]}</p>
                                )}
                              </div>
                            ) : (
                              <Button
                                variant="secondary"
                                size="sm"
                                className="mt-2"
                                onClick={() =>
                                  setResubmitting((prev) => ({ ...prev, [a.assignmentId]: true }))
                                }
                              >
                                Resubmit assignment
                              </Button>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </CollapsibleSection>

                <CollapsibleSection
                  title="Exams"
                  subtitle={`${profile.exams.filter((exam) => {
                    const notYetOpen = exam.availableFrom && nowMs < new Date(exam.availableFrom).getTime();
                    const closed = exam.availableUntil && nowMs > new Date(exam.availableUntil).getTime();
                    return exam.status !== "submitted" && !notYetOpen && !closed;
                  }).length} available`}
                >
                  {profile.exams.length === 0 ? (
                    <EmptyState compact message="No exams posted yet." />
                  ) : (
                    <ul className="flex flex-col gap-3">
                      {profile.exams.map((exam) => {
                        const now = nowMs;
                        const notYetOpen = exam.availableFrom && now < new Date(exam.availableFrom).getTime();
                        const closed = exam.availableUntil && now > new Date(exam.availableUntil).getTime();
                        const canTake = exam.status !== "submitted" && !notYetOpen && !closed;

                        return (
                          <li key={exam.id} className="text-ink">
                            <div className="flex items-baseline justify-between gap-2">
                              <p className="font-medium">
                                {exam.title}
                                {exam.isNew && (
                                  <span className="ml-2 rounded-full bg-danger/15 px-2 py-0.5 align-middle text-[10px] font-semibold text-danger">
                                    New
                                  </span>
                                )}
                              </p>
                              <span className="whitespace-nowrap text-xs text-muted">
                                {EXAM_STATUS_LABEL[exam.status]}
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-muted">
                              {EXAM_KIND_LABEL[exam.kind]}
                              {exam.durationMinutes != null ? ` · ${exam.durationMinutes} min` : ""} · {exam.period}
                            </p>
                            {exam.status === "submitted" ? (
                              <p className="mt-1 text-sm text-success-text">
                                Score: {exam.score} / {exam.totalPoints}
                              </p>
                            ) : notYetOpen ? (
                              <p className="mt-1 text-sm text-muted">
                                Opens {new Date(exam.availableFrom!).toLocaleString()}
                              </p>
                            ) : closed ? (
                              <p className="mt-1 text-sm text-muted">This exam is no longer available.</p>
                            ) : (
                              canTake && (
                                <Button href={`/student/exam/${exam.id}`} size="sm" className="mt-2">
                                  {exam.status === "in_progress" ? "Continue exam" : "Start exam"}
                                </Button>
                              )
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </CollapsibleSection>

                <AssessmentSection title={profile.criteriaLabels?.quiz ?? "Quizzes"} entries={profile.quizzes} />
                <AssessmentSection title={profile.criteriaLabels?.recitation ?? "Recitation"} entries={profile.recitation ?? []} />
                <AssessmentSection title={profile.criteriaLabels?.written ?? "Written Activity"} entries={profile.written} />
                <AssessmentSection
                  title={profile.criteriaLabels?.laboratory ?? "Laboratory Activity"}
                  entries={profile.laboratory}
                />
                {(profile.other?.length ?? 0) > 0 && (
                  <AssessmentSection title={profile.criteriaLabels?.other ?? "Other"} entries={profile.other ?? []} />
                )}
              </>
            )}

            {tab === "grades" && gradesCard}
            {tab === "grades" && (
              <GradeEmailCard
                getCode={() => activeCodeRef.current}
                email={profile.email}
                onSaved={(email) => setProfile((p) => (p ? { ...p, email } : p))}
              />
            )}

            {tab === "attendance" && attendanceHistoryCard}
          </main>
        </>
      )}
    </div>
  );
}
