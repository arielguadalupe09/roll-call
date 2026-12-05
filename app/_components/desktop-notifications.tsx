"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

// System notifications (Chrome / macOS / Windows notification center) for
// new messages and student submissions, sent from any open GAINS tab --
// it can be in the background or minimized, but one has to be open: this
// is the browser Notification API, not Web Push (that would need a push
// subscriptions table, VAPID keys and a server sender; decided against).
//
// Messages arrive over Realtime (instant) with a poll as backstop;
// submissions/exam attempts aren't in the Realtime publication, so they're
// polled. Each notification is tagged with its row id, so several open tabs
// showing the same event collapse into one notification.

const PREF_KEY = "gains-desktop-notifications";
const PREF_EVENT = "gains-desktop-notifications-change";
const POLL_MS = 20_000;
// Rows newer than this are considered on each poll; the seen-set dedupes.
// Wide enough to survive Chrome throttling a hidden tab's timers to once a
// minute, and some clock skew between this laptop and the database.
const WINDOW_MS = 5 * 60_000;

type Permission = NotificationPermission | "unsupported";

function readPermission(): Permission {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  return Notification.permission;
}

function readPref(): boolean {
  try {
    return localStorage.getItem(PREF_KEY) === "on";
  } catch {
    return false;
  }
}

function writePref(on: boolean) {
  try {
    localStorage.setItem(PREF_KEY, on ? "on" : "off");
  } catch {}
  window.dispatchEvent(new Event(PREF_EVENT));
}

function subscribe(onChange: () => void) {
  window.addEventListener(PREF_EVENT, onChange);
  window.addEventListener("storage", onChange);
  window.addEventListener("focus", onChange);
  return () => {
    window.removeEventListener(PREF_EVENT, onChange);
    window.removeEventListener("storage", onChange);
    window.removeEventListener("focus", onChange);
  };
}

// "on" only when the teacher turned it on here *and* the browser allows it.
function useDesktopNotificationState() {
  const permission = useSyncExternalStore(subscribe, readPermission, () => "unsupported" as Permission);
  const pref = useSyncExternalStore(subscribe, readPref, () => false);
  return { permission, enabled: pref && permission === "granted" };
}

/** On/off switch for the bell menu. */
export function DesktopNotificationToggle() {
  const { permission, enabled } = useDesktopNotificationState();
  if (permission === "unsupported") return null;

  async function turnOn() {
    let result = Notification.permission;
    if (result === "default") result = await Notification.requestPermission();
    writePref(result === "granted");
    if (result === "granted") {
      new Notification("GAINS notifications are on", {
        body: "You'll get new messages and student submissions here while GAINS is open in a tab.",
        icon: "/logo-icon.png",
        tag: "gains-notifications-on",
      });
    }
  }

  return (
    <div className="mb-2 rounded-lg bg-paper px-3 py-2">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-ink">Desktop notifications</p>
          <p className="text-xs text-muted">
            {permission === "denied"
              ? "Blocked for this site in the browser."
              : enabled
                ? "New messages and submissions."
                : "Messages and submissions, on this laptop."}
          </p>
        </div>
        {permission === "denied" ? null : enabled ? (
          <button
            type="button"
            onClick={() => writePref(false)}
            className="shrink-0 text-xs font-medium text-slate underline underline-offset-2 hover:text-ink"
          >
            Turn off
          </button>
        ) : (
          <button
            type="button"
            onClick={turnOn}
            className="shrink-0 rounded-md bg-slate px-2.5 py-1 text-xs font-medium text-card hover:brightness-110"
          >
            Turn on
          </button>
        )}
      </div>
      {permission === "denied" && (
        <p className="mt-1 text-xs text-muted">
          Click the icon left of the address bar → Notifications → Allow, then reload.
        </p>
      )}
      {enabled && (
        <p className="mt-1 text-[11px] text-muted">
          Not seeing any? On a Mac, allow Chrome in System Settings → Notifications.
        </p>
      )}
    </div>
  );
}

type ClassRef = { id: string; slug: string; name: string };

type MessageRow = { id: string; conversation_id: string; sender_id: string; body: string; created_at: string };
type SubmissionRow = {
  id: string;
  assignment_id: string;
  updated_at: string;
  students: { name: string; class_id: string } | null;
  assignments: { title: string } | null;
};
type AttemptRow = {
  id: string;
  exam_id: string;
  submitted_at: string;
  students: { name: string; class_id: string } | null;
  exams: { title: string } | null;
};

/** Watches for new events and raises system notifications. Mount once in the app shell. */
export function DesktopNotifier({ classes }: { classes: ClassRef[] }) {
  const { enabled } = useDesktopNotificationState();
  const router = useRouter();
  const pathname = usePathname();
  const pathRef = useRef(pathname);
  const classesRef = useRef(classes);
  useEffect(() => {
    pathRef.current = pathname;
    classesRef.current = classes;
  });

  useEffect(() => {
    if (!enabled) return;
    const supabase = createClient();
    const seen = new Set<string>();
    const names = new Map<string, string>();
    let me: string | null = null;
    let primed = false;
    let stopped = false;

    function show(tag: string, title: string, body: string, href: string) {
      if (seen.has(tag)) return;
      seen.add(tag);
      if (!primed) return; // the first poll only records what already exists
      const n = new Notification(title, { body, tag, icon: "/logo-icon.png" });
      n.onclick = () => {
        window.focus();
        router.push(href);
        n.close();
      };
    }

    async function senderName(id: string) {
      if (!names.has(id)) {
        const { data } = await supabase.from("teachers").select("full_name, email").eq("id", id).maybeSingle();
        const t = data as { full_name: string | null; email: string | null } | null;
        names.set(id, t?.full_name?.trim() || t?.email?.split("@")[0] || "A teacher");
      }
      return names.get(id)!;
    }

    async function notifyMessage(m: MessageRow) {
      if (m.sender_id === me || seen.has(`msg-${m.id}`)) return;
      if (!primed) {
        seen.add(`msg-${m.id}`);
        return;
      }
      // Already reading messages: the thread shows it.
      if (pathRef.current?.startsWith("/messages") && document.visibilityState === "visible" && document.hasFocus()) {
        seen.add(`msg-${m.id}`);
        return;
      }
      const body = m.body.length > 140 ? `${m.body.slice(0, 137)}...` : m.body;
      show(`msg-${m.id}`, `Message from ${await senderName(m.sender_id)}`, body, "/messages");
    }

    const slugOf = (classId: string | undefined) => classesRef.current.find((c) => c.id === classId);

    async function poll() {
      const since = new Date(Date.now() - WINDOW_MS).toISOString();
      const [msgs, subs, attempts] = await Promise.all([
        supabase
          .from("messages")
          .select("id, conversation_id, sender_id, body, created_at")
          .gt("created_at", since)
          .order("created_at"),
        supabase
          .from("submissions")
          .select("id, assignment_id, updated_at, students(name, class_id), assignments(title)")
          .eq("status", "submitted")
          .gt("updated_at", since)
          .order("updated_at"),
        supabase
          .from("exam_attempts")
          .select("id, exam_id, submitted_at, students(name, class_id), exams(title)")
          .gt("submitted_at", since)
          .order("submitted_at"),
      ]);
      if (stopped) return;

      for (const m of (msgs.data as MessageRow[] | null) ?? []) await notifyMessage(m);

      for (const s of (subs.data as SubmissionRow[] | null) ?? []) {
        const cls = slugOf(s.students?.class_id);
        show(
          `sub-${s.id}-${s.updated_at}`,
          `${s.students?.name ?? "A student"} submitted`,
          `${s.assignments?.title ?? "An assignment"}${cls ? ` · ${cls.name}` : ""}`,
          cls ? `/assignments/${cls.slug}/${s.assignment_id}` : "/dashboard",
        );
      }

      for (const a of (attempts.data as AttemptRow[] | null) ?? []) {
        const cls = slugOf(a.students?.class_id);
        show(
          `exam-${a.id}`,
          `${a.students?.name ?? "A student"} finished an exam`,
          `${a.exams?.title ?? "Online exam"}${cls ? ` · ${cls.name}` : ""}`,
          cls ? `/exams/${cls.slug}/${a.exam_id}/results` : "/dashboard",
        );
      }
      primed = true;
    }

    let channel: ReturnType<typeof supabase.channel> | null = null;
    let timer: ReturnType<typeof setInterval> | null = null;

    (async () => {
      const { data } = await supabase.auth.getUser();
      me = data.user?.id ?? null;
      if (stopped || !me) return;
      await poll();
      if (stopped) return;
      // Realtime only delivers rows my RLS select policy allows, i.e.
      // conversations I'm in.
      channel = supabase
        .channel(`desktop-notify-${me}`)
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, (payload) => {
          void notifyMessage(payload.new as MessageRow);
        })
        .subscribe();
      timer = setInterval(() => void poll(), POLL_MS);
    })();

    return () => {
      stopped = true;
      if (timer) clearInterval(timer);
      if (channel) supabase.removeChannel(channel);
    };
  }, [enabled, router]);

  return null;
}
