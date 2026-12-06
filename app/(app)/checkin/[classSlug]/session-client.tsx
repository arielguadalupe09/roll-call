"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { sessionLiveCutoff } from "@/lib/session-window";
import { createClient } from "@/lib/supabase/client";
import { generateSessionToken } from "@/lib/codes";
import { todayLocalDate } from "@/lib/date";
import type { Session, Student } from "@/lib/types";
import CollapsibleSection from "@/app/_components/collapsible-section";
import Button from "@/app/_components/button";
import { Input } from "@/app/_components/input";
import RoomCodeDisplay from "./room-code-display";

export default function SessionClient({
  classId,
  className,
  students,
}: {
  classId: string;
  className: string;
  students: Student[];
}) {
  const [date, setDate] = useState(todayLocalDate());
  const [session, setSession] = useState<Session | null>(null);
  const [checkedInIds, setCheckedInIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sessionLoaded, setSessionLoaded] = useState(false);
  // Off by default: students check in from anywhere while a session is
  // open. On, they also need the rotating code on this screen, so only
  // students in the room can check in.
  const [requireRoomCode, setRequireRoomCode] = useState(false);
  const pendingVoiceActionRef = useRef<"start" | "end" | null>(null);
  const dateRef = useRef(date);
  // Only known once mounted in the browser — differs from the server-
  // rendered "" on purpose, so the mismatch is fine to suppress below.
  const origin = typeof window !== "undefined" ? window.location.origin : "";

  useEffect(() => {
    dateRef.current = date;
  }, [date]);

  const refreshAttendance = useCallback(async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from("attendance")
      .select("student_id")
      .eq("class_id", classId)
      .eq("date", dateRef.current);
    setCheckedInIds(new Set((data ?? []).map((a) => a.student_id as string)));
  }, [classId]);

  // Lets the Jarvis voice assistant land here and trigger the action itself
  // (there's no server action to call directly — session-client only talks
  // to Supabase from the browser), instead of just opening the page.
  useEffect(() => {
    const url = new URL(window.location.href);
    const voice = url.searchParams.get("voice");
    if (voice !== "start" && voice !== "end") return;
    pendingVoiceActionRef.current = voice;
    url.searchParams.delete("voice");
    window.history.replaceState({}, "", url.toString());
  }, []);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      const supabase = createClient();
      // End this class's forgotten sessions (opened too long ago to be this
      // class meeting), so they stop counting anywhere (lib/session-window.ts).
      await supabase
        .from("sessions")
        .update({ closed_at: new Date().toISOString() })
        .eq("class_id", classId)
        .is("closed_at", null)
        .lt("opened_at", sessionLiveCutoff());
      if (cancelled) return;
      const [{ data: sessionData }, { data: attendanceRows }] =
        await Promise.all([
          supabase
            .from("sessions")
            .select("*")
            .eq("class_id", classId)
            .eq("date", date)
            .is("closed_at", null)
            .gte("opened_at", sessionLiveCutoff())
            .order("opened_at", { ascending: false })
            .limit(1)
            .maybeSingle(),
          supabase
            .from("attendance")
            .select("student_id")
            .eq("class_id", classId)
            .eq("date", date),
        ]);

      if (cancelled) return;
      setSession((sessionData as Session | null) ?? null);
      setCheckedInIds(new Set((attendanceRows ?? []).map((a) => a.student_id as string)));
      setSessionLoaded(true);
    })();

    return () => {
      cancelled = true;
    };
  }, [classId, date]);

  useEffect(() => {
    const action = pendingVoiceActionRef.current;
    if (!action || !sessionLoaded) return;
    pendingVoiceActionRef.current = null;
    if (action === "start" && !session) {
      startSession();
    } else if (action === "end" && session) {
      endSession();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionLoaded, session]);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`attendance-${classId}`)
      .on(
        "postgres_changes",
        {
          // "*" (not just INSERT) because the teacher-scan flow upserts
          // attendance rows, which lands as an UPDATE when a row already
          // exists for that student/date.
          event: "*",
          schema: "public",
          table: "attendance",
          filter: `class_id=eq.${classId}`,
        },
        (payload) => {
          if (payload.eventType === "DELETE") return;
          const row = payload.new as { date?: string; student_id?: string };
          if (row.date === dateRef.current && row.student_id) {
            setCheckedInIds((prev) => new Set(prev).add(row.student_id!));
          }
        },
      )
      .subscribe();

    // Backstop in case the realtime channel doesn't deliver (e.g. Realtime
    // replication not enabled for this table, or the socket drops silently):
    // re-fetch on a timer and whenever the tab regains focus, so the count
    // never depends solely on the websocket to stay current.
    const poll = setInterval(refreshAttendance, 10000);
    const onVisible = () => {
      if (document.visibilityState === "visible") refreshAttendance();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", refreshAttendance);

    return () => {
      supabase.removeChannel(channel);
      clearInterval(poll);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", refreshAttendance);
    };
  }, [classId, refreshAttendance]);

  async function startSession() {
    setLoading(true);
    setError(null);
    const supabase = createClient();
    const { data, error: insertError } = await supabase
      .from("sessions")
      .insert({
        class_id: classId,
        date,
        token: generateSessionToken(),
        ...(requireRoomCode ? { require_room_code: true } : {}),
      })
      .select()
      .single();
    setLoading(false);
    if (insertError) {
      setError(insertError.message);
      return;
    }
    setSession(data as Session);
  }

  async function setSessionRoomCode(on: boolean) {
    if (!session) return;
    setError(null);
    const supabase = createClient();
    const { error: updateError } = await supabase
      .from("sessions")
      .update({ require_room_code: on })
      .eq("id", session.id);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    setSession({ ...session, require_room_code: on });
  }

  async function endSession() {
    if (!session) return;
    setLoading(true);
    setError(null);
    const supabase = createClient();
    const { error: updateError } = await supabase
      .from("sessions")
      .update({ closed_at: new Date().toISOString() })
      .eq("id", session.id);
    setLoading(false);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    setSession(null);
  }

  const checkedIn = students.filter((s) => checkedInIds.has(s.id));
  const missing = students.filter((s) => !checkedInIds.has(s.id));

  return (
    <div>
      <div className="flex flex-col items-center bg-navy px-6 py-10 text-card">
      <p className="text-sm text-gold">
        Self check-in session
      </p>
      <h1 className="mt-2 font-display text-3xl font-semibold">
        {className}
      </h1>

      <label className="mt-4 flex items-center gap-2 text-sm">
        Date
        <Input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          disabled={!!session}
          className="!w-auto !py-1 font-mono"
        />
      </label>

      {error && (
        <p className="mt-4 rounded-sm bg-danger/20 px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}

      {session ? (
        <>
          <p className="mt-4 max-w-sm text-center text-sm text-card/70">
            Your students can check themselves in from their own phone at{" "}
            <span className="font-mono text-card" suppressHydrationWarning>
              {origin || "your GAINS link"}/student
            </span>{" "}
            using their personal QR code
            {session.require_room_code ? " and the room code below." : " — no need to scan anything from this screen."}
          </p>

          {session.require_room_code && <RoomCodeDisplay token={session.token} />}
          <label className="mt-4 flex items-center gap-2 text-sm text-card/80">
            <input
              type="checkbox"
              checked={!!session.require_room_code}
              onChange={(e) => setSessionRoomCode(e.target.checked)}
              className="h-4 w-4 accent-gold"
            />
            Require room code
          </label>

          <p className="mt-6 font-mono text-5xl font-semibold text-gold">
            {checkedIn.length}
          </p>
          <p className="text-card/70">
            of {students.length} student{students.length === 1 ? "" : "s"} checked in
          </p>

          {students.length > 0 && (
            <div className="mt-6 w-full max-w-sm text-left">
              <CollapsibleSection
                title="Checked in"
                subtitle={`${checkedIn.length} student${checkedIn.length === 1 ? "" : "s"}`}
              >
                {checkedIn.length === 0 ? (
                  <p className="text-sm text-ink/60">No one yet.</p>
                ) : (
                  <ul className="flex flex-col gap-1.5">
                    {checkedIn.map((s) => (
                      <li key={s.id} className="text-sm text-ink">
                        {s.name}
                      </li>
                    ))}
                  </ul>
                )}
              </CollapsibleSection>
              <div className="mt-3">
                <CollapsibleSection
                  title="Not yet checked in"
                  subtitle={`${missing.length} remaining`}
                >
                  {missing.length === 0 ? (
                    <p className="text-sm text-ink/60">Everyone&apos;s in.</p>
                  ) : (
                    <ul className="flex flex-col gap-1.5">
                      {missing.map((s) => (
                        <li key={s.id} className="text-sm text-ink">
                          {s.name}
                        </li>
                      ))}
                    </ul>
                  )}
                </CollapsibleSection>
              </div>
            </div>
          )}

          <div className="mt-8 flex gap-3">
            <Button variant="danger" onClick={endSession} disabled={loading}>
              End session
            </Button>
          </div>
          <p className="mt-3 max-w-sm text-center text-xs text-card/70">
            &quot;End session&quot; closes it so no more students can check
            in today.
          </p>
        </>
      ) : (
        <>
          <p className="mt-4 max-w-xs text-center text-card/70">
            Starting a session lets your students check themselves in using
            their own personal QR code for today.
          </p>
          <label className="mt-6 flex max-w-xs items-start gap-2 text-sm text-card/80">
            <input
              type="checkbox"
              checked={requireRoomCode}
              onChange={(e) => setRequireRoomCode(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-gold"
            />
            <span>
              Require room code
              <span className="block text-xs text-card/60">
                Students also enter a code from your screen that changes every 30 seconds, so only those in the room
                can check in.
              </span>
            </span>
          </label>
          <Button onClick={startSession} disabled={loading} className="mt-6 px-6 py-3">
            {loading ? "Starting..." : "Start session"}
          </Button>
        </>
      )}
      </div>
    </div>
  );
}
