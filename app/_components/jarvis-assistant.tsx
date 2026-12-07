"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { Attendance, ClassRow, GradingConfig, Student } from "@/lib/types";
import { computeClassStats } from "@/lib/dashboard-insights";
import { formatAnalyticsAnswer } from "@/lib/jarvis-analytics";
import {
  parseVoiceCommand,
  resolveClassChoice,
  type AnalyticsQuestion,
  type ClassOption,
  type VoiceCommand,
} from "@/lib/voice-commands";
import { describeClassAliases, forgetClassAliases, getClassAliases, rememberClassAlias } from "@/lib/voice-memory";
import Button from "./button";
import { fetchAllRows } from "@/lib/supabase/fetch-all";

type AmbiguousCommand = Extract<VoiceCommand, { type: "class-ambiguous" }>;
type ChatMessage = { id: string; role: "user" | "assistant"; text: string };

const WELCOME_MESSAGE: ChatMessage = {
  id: "welcome",
  role: "assistant",
  text: 'Hi! Ask me about your classes, or type a command like "open dashboard".',
};

export default function JarvisAssistant({ classes }: { classes: ClassRow[] }) {
  const router = useRouter();
  const params = useParams<{ classSlug?: string }>();
  // The answer-sheet scanner needs the whole phone screen: the floating
  // button would sit on top of its camera controls.
  const hidden = /^\/answer-sheets\/[^/]+\/[^/]+\/scan/.test(usePathname() ?? "");
  const currentClassSlug = params?.classSlug;
  // The URL only carries the class's slug now -- resolve it back to the real
  // uuid via the live class list, since analytics queries and voice-command
  // matching both key on the real id.
  const currentClassId = useMemo(
    () => classes.find((c) => c.slug === currentClassSlug)?.id,
    [classes, currentClassSlug],
  );

  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME_MESSAGE]);
  const [inputText, setInputText] = useState("");
  const [pendingAmbiguous, setPendingAmbiguous] = useState<AmbiguousCommand | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const pushMessage = useCallback((role: ChatMessage["role"], text: string) => {
    setMessages((prev) => [...prev, { id: crypto.randomUUID(), role, text }]);
  }, []);

  useEffect(() => {
    if (open) messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, pendingAmbiguous, open]);

  const classOptions: ClassOption[] = useMemo(
    () => classes.map((c) => ({ id: c.id, name: c.name, slug: c.slug })),
    [classes],
  );

  const runAnalyticsQuery = useCallback(
    async (question: AnalyticsQuestion, classId?: string): Promise<string> => {
      const supabase = createClient();

      if (classId) {
        const [{ data: classRow }, { data: students }, { data: attendance }, { data: gradingConfig }] =
          await Promise.all([
            supabase.from("classes").select("*").eq("id", classId).single(),
            supabase.from("students").select("*").eq("class_id", classId),
            fetchAllRows((f, t) => supabase.from("attendance").select("*").eq("class_id", classId).order("id").range(f, t)),
            supabase.from("grading_configs").select("*").eq("class_id", classId).maybeSingle(),
          ]);
        if (!classRow) return "I couldn't find that class anymore.";
        return formatAnalyticsAnswer(question, {
          kind: "class",
          classRow: classRow as ClassRow,
          students: (students as Student[] | null) ?? [],
          attendance: (attendance as Attendance[] | null) ?? [],
          gradingConfig: (gradingConfig as GradingConfig | null) ?? null,
        });
      }

      const classIds = classOptions.map((c) => c.id);
      if (classIds.length === 0) return "You don't have any classes yet.";
      const [{ data: classRows }, { data: students }, { data: attendance }, { data: gradingConfigs }] =
        await Promise.all([
          supabase.from("classes").select("*").in("id", classIds),
          fetchAllRows((f, t) => supabase.from("students").select("*").in("class_id", classIds).order("id").range(f, t)),
          fetchAllRows((f, t) => supabase.from("attendance").select("*").in("class_id", classIds).order("id").range(f, t)),
          supabase.from("grading_configs").select("*").in("class_id", classIds),
        ]);

      const studentsByClass = new Map<string, Student[]>();
      for (const s of (students as Student[] | null) ?? []) {
        const list = studentsByClass.get(s.class_id) ?? [];
        list.push(s);
        studentsByClass.set(s.class_id, list);
      }
      const attendanceByClass = new Map<string, Attendance[]>();
      for (const a of (attendance as Attendance[] | null) ?? []) {
        const list = attendanceByClass.get(a.class_id) ?? [];
        list.push(a);
        attendanceByClass.set(a.class_id, list);
      }
      const configByClass = new Map<string, GradingConfig>(
        ((gradingConfigs as GradingConfig[] | null) ?? []).map((c) => [c.class_id, c]),
      );

      const stats = ((classRows as ClassRow[] | null) ?? []).map((c) =>
        computeClassStats(
          c,
          studentsByClass.get(c.id) ?? [],
          attendanceByClass.get(c.id) ?? [],
          configByClass.get(c.id) ?? null,
        ),
      );
      return formatAnalyticsAnswer(question, { kind: "all", stats });
    },
    [classOptions],
  );

  // Only reached when the rule-based parser can't classify what was typed.
  // Grounds the reply in a live data snapshot (same idea as the analytics
  // answers) and fails silently back to the plain "didn't understand"
  // message if no key is configured or the call errors out.
  const askJarvisAI = useCallback(
    async (message: string) => {
      try {
        const context = await runAnalyticsQuery("overview", currentClassId ?? undefined);
        const res = await fetch("/api/jarvis", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message, context }),
        });
        if (!res.ok) throw new Error("jarvis api error");
        const data = (await res.json()) as { reply?: string };
        if (!data.reply) throw new Error("empty reply");
        pushMessage("assistant", data.reply);
      } catch {
        pushMessage("assistant", `I didn't understand "${message}".`);
      }
    },
    [runAnalyticsQuery, currentClassId, pushMessage],
  );

  const handleCommand = useCallback(
    (command: VoiceCommand) => {
      setPendingAmbiguous(null);
      switch (command.type) {
        case "navigate": {
          pushMessage("assistant", `Opening ${command.label}.`);
          if (command.resolvedFrom) {
            rememberClassAlias(command.resolvedFrom.spokenName, command.resolvedFrom.classId);
          }
          router.push(command.path);
          break;
        }
        case "start-session": {
          pushMessage("assistant", `Starting a session for ${command.className}.`);
          if (command.resolvedFrom) {
            rememberClassAlias(command.resolvedFrom.spokenName, command.resolvedFrom.classId);
          }
          const startSlug = classOptions.find((c) => c.id === command.classId)?.slug ?? command.classId;
          router.push(`/checkin/${startSlug}?voice=start`);
          break;
        }
        case "end-session": {
          pushMessage("assistant", `Ending the session for ${command.className}.`);
          if (command.resolvedFrom) {
            rememberClassAlias(command.resolvedFrom.spokenName, command.resolvedFrom.classId);
          }
          const endSlug = classOptions.find((c) => c.id === command.classId)?.slug ?? command.classId;
          router.push(`/checkin/${endSlug}?voice=end`);
          break;
        }
        case "analytics": {
          if (command.resolvedFrom) {
            rememberClassAlias(command.resolvedFrom.spokenName, command.resolvedFrom.classId);
          }
          runAnalyticsQuery(command.question, command.classId)
            .then((answer) => pushMessage("assistant", answer))
            .catch(() => {
              pushMessage("assistant", "Sorry, I couldn't load that just now — try again in a moment.");
            });
          break;
        }
        case "needs-class": {
          pushMessage("assistant", `Which class? Try "${command.label} for" and the class name.`);
          break;
        }
        case "class-not-found": {
          pushMessage("assistant", `I couldn't find a class called "${command.spokenName}".`);
          break;
        }
        case "class-ambiguous": {
          const names = command.matches.map((m) => m.name).join(", ");
          pushMessage(
            "assistant",
            `That matches more than one class: ${names}. Pick one below, or say it again more specifically.`,
          );
          setPendingAmbiguous(command);
          break;
        }
        case "reset-memory": {
          forgetClassAliases();
          pushMessage("assistant", "Okay — I've forgotten every class name I've learned.");
          break;
        }
        case "memory-summary": {
          pushMessage("assistant", describeClassAliases(getClassAliases(), classOptions));
          break;
        }
        case "unrecognized": {
          askJarvisAI(command.transcript);
          break;
        }
      }
    },
    [router, pushMessage, runAnalyticsQuery, classOptions, askJarvisAI],
  );

  const resolveAmbiguous = useCallback(
    (classId: string) => {
      if (!pendingAmbiguous) return;
      const chosen = classOptions.find((c) => c.id === classId);
      if (chosen) pushMessage("user", chosen.name);
      handleCommand(
        resolveClassChoice(pendingAmbiguous.intent, pendingAmbiguous.spokenName, classId, classOptions),
      );
    },
    [pendingAmbiguous, classOptions, handleCommand, pushMessage],
  );

  const runTypedCommand = useCallback(
    (text: string) => {
      pushMessage("user", text);
      const aliases = getClassAliases();
      handleCommand(parseVoiceCommand(text, { classes: classOptions, currentClassId, aliases }));
    },
    [classOptions, currentClassId, handleCommand, pushMessage],
  );

  const handleSubmitText = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const text = inputText.trim();
      if (!text) return;
      setInputText("");
      runTypedCommand(text);
    },
    [inputText, runTypedCommand],
  );

  if (hidden) return null;

  // bottom-20 on phones: above the bottom bar (mobile-bottom-nav.tsx).
  return (
    <div className="fixed bottom-20 right-5 z-50 flex flex-col items-end gap-2 md:bottom-5">
      {open && (
        <div className="flex h-[28rem] w-80 flex-col overflow-hidden rounded-[10px] border border-line bg-paper shadow-lg">
          <div className="flex items-center justify-between gap-2 border-b border-line/40 bg-navy px-3 py-2.5">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gold text-navy">
                <WaveformIcon className="h-4 w-4" />
              </span>
              <div>
                <p className="font-display text-sm font-semibold text-card">Jarvis</p>
                <p className="text-[11px] text-card/70">Commands &amp; class analytics</p>
              </div>
            </div>
            <button
              onClick={() => setOpen(false)}
              aria-label="Close Jarvis"
              className="text-card/70 transition hover:text-card"
            >
              <CloseIcon className="h-4 w-4" />
            </button>
          </div>

          <div className="subtle-scroll flex-1 space-y-2 overflow-y-auto px-3 py-3">
            {messages.map((m) => (
              <div key={m.id} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[85%] whitespace-pre-line rounded-lg px-3 py-1.5 text-sm ${
                    m.role === "user" ? "bg-gold text-navy" : "bg-navy text-card"
                  }`}
                >
                  {m.text}
                </div>
              </div>
            ))}
            {messages.length === 1 && (
              <div className="flex flex-wrap gap-1.5">
                {(currentClassId
                  ? ["How's this class doing?", "Who's below attendance?", "Any warnings?"]
                  : ["Show analytics overview", "Who's below attendance?", "Any warnings?"]
                ).map((question) => (
                  <Button
                    key={question}
                    variant="secondary"
                    size="sm"
                    className="rounded-full"
                    onClick={() => runTypedCommand(question)}
                  >
                    {question}
                  </Button>
                ))}
              </div>
            )}
            {pendingAmbiguous && (
              <div className="flex flex-wrap gap-1.5">
                {pendingAmbiguous.matches.map((m) => (
                  <Button key={m.id} size="sm" onClick={() => resolveAmbiguous(m.id)}>
                    {m.name}
                  </Button>
                ))}
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          <form onSubmit={handleSubmitText} className="flex items-center gap-1.5 border-t border-line/40 px-2 py-2">
            <input
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Type a command..."
              className="min-w-0 flex-1 rounded-sm border border-line/50 bg-paper px-2.5 py-1.5 text-sm text-ink outline-none focus:border-gold"
            />
            <Button type="submit" size="sm" className="shrink-0">
              Send
            </Button>
          </form>
        </div>
      )}
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label={open ? "Close Jarvis" : "Chat with Jarvis"}
        title={open ? "Close Jarvis" : "Chat with Jarvis"}
        className="flex h-14 w-14 items-center justify-center rounded-full border border-line/40 bg-gold text-navy shadow-lg transition hover:brightness-110"
      >
        {open ? <CloseIcon className="h-6 w-6" /> : <WaveformIcon className="h-6 w-6" />}
      </button>
    </div>
  );
}

function WaveformIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <polyline
        points="1,12 4,12 5,7 6,17 7,12 8,9 9,15 10,12 11,3 12,21 13,7 14,15 15,10 16,14 17,12 18,9 19,15 20,12 23,12"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CloseIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M5 5l14 14M19 5L5 19" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}
