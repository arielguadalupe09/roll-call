"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import gsap from "gsap";
import { createClient } from "@/lib/supabase/client";
import SidebarIcon from "@/app/_components/sidebar-icons";
import StudentCodeEntry from "@/app/_components/student-code-entry";
import { STUDENT_CODE_KEY, STUDENT_CODE_CONFIRMED_KEY } from "@/lib/student-profile";
import Button from "@/app/_components/button";
import { Input } from "@/app/_components/input";
import Tarsi, { TarsiOnBamboo, type TarsiMood } from "@/app/_components/tarsi";

const FEATURES = [
  "Track attendance via QR scan or self check-in",
  "Manage class schedules",
  "Grade quizzes, exams & recitations",
  "Share announcements & materials",
  "Generate printable reports",
];

function LogoBadge({ size = "h-14 w-14" }: { size?: string }) {
  return (
    <span className={`relative flex ${size} shrink-0`}>
      <Image
        src="/logo-icon.png"
        alt="GAINS"
        width={512}
        height={512}
        className="h-full w-full object-contain"
      />
    </span>
  );
}

type Mode = "signin" | "signup" | "forgot";
type Portal = "teacher" | "student";

export default function LoginPage() {
  const router = useRouter();
  const rootRef = useRef<HTMLElement>(null);
  const [portal, setPortal] = useState<Portal>("teacher");
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [focused, setFocused] = useState<"email" | "password" | null>(null);

  // Tarsi watches the email go in and covers its eyes for the password
  // (peeking when the password is shown).
  const tarsiMood: TarsiMood =
    portal !== "teacher"
      ? "idle"
      : focused === "password"
        ? showPassword
          ? "peek"
          : "shy"
        : focused === "email"
          ? "watching"
          : "idle";
  const emailFocus = {
    onFocus: () => setFocused("email"),
    onBlur: () => setFocused(null),
  };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const supabase = createClient();

      const { error: authError } =
        mode === "signin"
          ? await supabase.auth.signInWithPassword({ email, password })
          : await supabase.auth.signUp({ email, password });

      if (authError) {
        setError(authError.message);
        return;
      }

      router.push("/dashboard");
      router.refresh();
    } catch {
      setError(
        "Could not reach the server. Check your internet connection and try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleForgotSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const supabase = createClient();
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(
        email,
        { redirectTo: `${window.location.origin}/reset-password` },
      );

      if (resetError) {
        setError(resetError.message);
        return;
      }

      setResetSent(true);
    } catch {
      setError(
        "Could not reach the server. Check your internet connection and try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  function switchMode(next: Mode) {
    setError(null);
    setResetSent(false);
    setMode(next);
  }

  useEffect(() => {
    const mm = gsap.matchMedia(rootRef);

    mm.add("(prefers-reduced-motion: no-preference)", () => {
      gsap
        .timeline({ defaults: { ease: "power3.out" } })
        .from("[data-animate='left-item']", { opacity: 0, y: 16, duration: 0.5, stagger: 0.08 })
        .from(
          "[data-animate='feature-item']",
          { opacity: 0, x: -12, duration: 0.4, stagger: 0.06 },
          "-=0.2",
        )
        .from(
          "[data-animate='form-card']",
          { opacity: 0, y: 24, duration: 0.6 },
          "-=0.6",
        );
    });

    return () => mm.revert();
  }, []);

  return (
    <main ref={rootRef} className="flex min-h-full shrink-0 grow flex-col md:flex-row">
      <div className="relative flex flex-col justify-center overflow-hidden bg-navy px-8 py-16 sm:px-14 md:w-1/2 md:py-0">
        <TarsiOnBamboo className="pointer-events-none absolute inset-y-0 right-4 hidden h-full xl:block" />
        <div className="relative">
          <div data-animate="left-item">
            <LogoBadge />
          </div>
          <span
            data-animate="left-item"
            className="mt-6 inline-block rounded-full border border-line/40 px-3 py-1 text-xs text-card/70"
          >
            {portal === "teacher" ? "Teacher" : "Student"} portal
          </span>
          <h1 data-animate="left-item" className="mt-4 font-display text-4xl font-semibold text-card">
            GAINS
          </h1>
          <p data-animate="left-item" className="mt-1 text-xs text-card/70">
            Grading &amp; attendance intelligent network system
          </p>
          <p data-animate="left-item" className="mt-3 max-w-sm font-display text-lg italic text-card/70">
            Attendance and grading, simplified.
          </p>

          <ul className="mt-8 flex max-w-sm flex-col gap-2.5">
            {FEATURES.map((feature) => (
              <li
                key={feature}
                data-animate="feature-item"
                className="flex items-start gap-2 text-sm text-card"
              >
                <SidebarIcon name="attendance" className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
                {feature}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="ledger-page flex flex-1 items-center justify-center px-6 py-16">
        <div data-animate="form-card" className="relative w-full max-w-sm pt-[129px]">
        <Tarsi
          mood={tarsiMood}
          progress={email.length / 28}
          className="pointer-events-none absolute left-1/2 top-0 z-10 h-[138px] w-[180px] -translate-x-1/2"
        />
        <div className="w-full rounded-[14px] border border-line/70 bg-card shadow-card p-8 pt-10 shadow-lg">
          <div className="flex flex-col items-center text-center">
            <h2 className="font-display text-xl font-semibold text-ink">
              GAINS · {portal === "teacher" ? "Teacher" : "Student"} Portal
            </h2>
          </div>

          <div className="mt-6 flex rounded-lg bg-ink/5 p-1">
            <button
              type="button"
              onClick={() => setPortal("teacher")}
              className={`flex-1 rounded-lg px-4 py-2 text-sm font-medium transition ${
                portal === "teacher" ? "bg-white text-warning-text shadow-sm" : "text-muted hover:text-ink"
              }`}
            >
              Teacher
            </button>
            <button
              type="button"
              onClick={() => setPortal("student")}
              className={`flex-1 rounded-lg px-4 py-2 text-sm font-medium transition ${
                portal === "student" ? "bg-white text-warning-text shadow-sm" : "text-muted hover:text-ink"
              }`}
            >
              Student
            </button>
          </div>

          {portal === "student" ? (
            <div className="mt-6">
              <StudentCodeEntry
                prompt="Scan the QR code on your personal card, or type your student number below, to sign in."
                submitLabel="Sign in"
                onSuccess={(_profile, code) => {
                  window.localStorage.setItem(STUDENT_CODE_KEY, code);
                  window.sessionStorage.setItem(STUDENT_CODE_CONFIRMED_KEY, code);
                  router.push("/student");
                }}
              />
            </div>
          ) : (
            <>
          <div className="mt-6 flex flex-col items-center text-center">
            <p className="text-sm font-medium text-warning-text">
              {mode === "signin" && "Sign in"}
              {mode === "signup" && "Create account"}
              {mode === "forgot" && "Reset password"}
            </p>
            <p className="mt-2 text-sm text-muted">
              {mode === "signin" && "Use your teacher account to access the portal."}
              {mode === "signup" && "Set up a new teacher account."}
              {mode === "forgot" &&
                "Enter your email and we'll send you a link to reset your password."}
            </p>
          </div>

          {mode === "forgot" ? (
            resetSent ? (
              <p className="mt-6 rounded-lg bg-success/10 px-3 py-2 text-center text-sm text-success-text">
                Check your email for a reset link.
              </p>
            ) : (
              <form onSubmit={handleForgotSubmit} className="mt-6 flex flex-col gap-4">
                <label className="flex flex-col gap-1">
                  <span className="text-sm font-medium text-ink">Email</span>
                  <Input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    {...emailFocus}
                  />
                </label>

                {error && (
                  <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">
                    {error}
                  </p>
                )}

                <Button type="submit" disabled={loading} className="mt-2">
                  {loading ? "Sending..." : "Send reset link"}
                </Button>
              </form>
            )
          ) : (
            <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
              <label className="flex flex-col gap-1">
                <span className="text-sm font-medium text-ink">Email</span>
                <Input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  {...emailFocus}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-sm font-medium text-ink">Password</span>
                <div className="relative">
                  <Input
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onFocus={() => setFocused("password")}
                    onBlur={(e) => {
                      // Clicking the show/hide eye keeps Tarsi's hands up.
                      if (!e.relatedTarget?.hasAttribute("data-password-toggle")) setFocused(null);
                    }}
                    className="w-full pr-10"
                  />
                  <button
                    type="button"
                    data-password-toggle=""
                    onFocus={() => setFocused("password")}
                    onBlur={() => setFocused(null)}
                    // Keep the caret in the password field when clicked.
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute inset-y-0 right-0 flex w-9 items-center justify-center text-muted hover:text-ink"
                  >
                    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                      <path
                        d="M1 8s2.5-5 7-5 7 5 7 5-2.5 5-7 5-7-5-7-5z"
                        stroke="currentColor"
                        strokeWidth="1.3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <circle cx="8" cy="8" r="2" stroke="currentColor" strokeWidth="1.3" />
                      {showPassword && (
                        <path
                          d="M2 2l12 12"
                          stroke="currentColor"
                          strokeWidth="1.3"
                          strokeLinecap="round"
                        />
                      )}
                    </svg>
                  </button>
                </div>
              </label>

              {mode === "signin" && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="self-end"
                  onClick={() => switchMode("forgot")}
                >
                  Forgot password?
                </Button>
              )}

              {error && (
                <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">
                  {error}
                </p>
              )}

              <Button type="submit" disabled={loading} className="mt-2">
                {loading
                  ? "Please wait..."
                  : mode === "signin"
                    ? "Sign in"
                    : "Sign up"}
              </Button>
            </form>
          )}

          <Button
            variant="secondary"
            className="mt-4 block w-full text-center"
            onClick={() =>
              switchMode(mode === "signup" ? "signin" : mode === "forgot" ? "signin" : "signup")
            }
          >
            {mode === "signup" && "Already have an account? Sign in"}
            {mode === "forgot" && "Back to sign in"}
            {mode === "signin" && "Need an account? Sign up"}
          </Button>
            </>
          )}

          <p className="mt-6 text-center text-xs text-ink/40">
            GAINS · {portal === "teacher" ? "Teacher" : "Student"} Portal. All rights reserved.
          </p>
        </div>
        </div>
      </div>
    </main>
  );
}
