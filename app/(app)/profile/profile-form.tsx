"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useToast } from "@/app/_components/toast";
import Button from "@/app/_components/button";
import { Input } from "@/app/_components/input";
import { FormField } from "@/app/_components/form-field";

export default function ProfileForm({
  teacherId,
  initialFullName,
  initialDefaultUsePrelims,
  initialWeeklyDigest,
}: {
  teacherId: string;
  initialFullName: string | null;
  initialDefaultUsePrelims: boolean;
  initialWeeklyDigest: boolean;
}) {
  const { showToast } = useToast();
  const [fullName, setFullName] = useState(initialFullName ?? "");
  const [defaultUsePrelims, setDefaultUsePrelims] = useState(initialDefaultUsePrelims);
  const [weeklyDigest, setWeeklyDigest] = useState(initialWeeklyDigest);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);

    const supabase = createClient();
    const { error: updateError } = await supabase
      .from("teachers")
      .update({
        full_name: fullName.trim() || null,
        default_use_prelims: defaultUsePrelims,
        weekly_digest: weeklyDigest,
      })
      .eq("id", teacherId);

    setSaving(false);

    if (updateError) {
      setError(updateError.message);
      return;
    }
    showToast("Your profile has been saved successfully.");
  }

  return (
    <>
      <form onSubmit={handleSave} className="mt-6 max-w-md">
        <FormField
          label="Display name"
          hint="Shown as the Instructor name on printable documents like the Student Individual Record Card."
        >
          <Input
            type="text"
            placeholder="e.g. Ariel Guadalupe"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
          />
        </FormField>

        <label className="mt-4 flex items-center gap-2">
          <input
            type="checkbox"
            checked={defaultUsePrelims}
            onChange={(e) => setDefaultUsePrelims(e.target.checked)}
          />
          <span className="text-sm font-medium text-ink">
            Default new classes to 3 grading periods (Prelims)
          </span>
        </label>
        <p className="mt-1 text-sm text-ink/60">
          Applies to classes you create from now on. Each class still has its
          own switch in Gradebook &rarr; Setup.
        </p>

        <label className="mt-4 flex items-center gap-2">
          <input type="checkbox" checked={weeklyDigest} onChange={(e) => setWeeklyDigest(e.target.checked)} />
          <span className="text-sm font-medium text-ink">Weekly summary email</span>
        </label>
        <p className="mt-1 text-sm text-ink/60">
          Every Monday morning: last week&apos;s attendance per class, students at or near FA, and excuse letters
          waiting for you.
        </p>

        <div className="mt-4 flex items-center gap-3">
          <Button type="submit" disabled={saving}>
            {saving ? "Saving..." : "Save"}
          </Button>
          {error && <p className="text-sm text-danger">{error}</p>}
        </div>
      </form>

      <ChangePasswordForm />
    </>
  );
}

function ChangePasswordForm() {
  const { showToast } = useToast();
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPasswordError(null);

    if (newPassword.length < 6) {
      setPasswordError("Password must be at least 6 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("Passwords don't match.");
      return;
    }

    setChangingPassword(true);
    const supabase = createClient();
    const { error: updateError } = await supabase.auth.updateUser({
      password: newPassword,
    });
    setChangingPassword(false);

    if (updateError) {
      setPasswordError(updateError.message);
      return;
    }
    setNewPassword("");
    setConfirmPassword("");
    showToast("Password updated.");
  }

  return (
    <form onSubmit={handleChangePassword} className="mt-10 max-w-md">
      <h2 className="font-display text-xl font-semibold text-ink">
        Change password
      </h2>
      <div className="mt-3 flex flex-col gap-3">
        <FormField label="New password">
          <Input
            type="password"
            placeholder="Min 6 characters"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
        </FormField>
        <FormField label="Confirm new password">
          <Input
            type="password"
            placeholder="Re-enter password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />
        </FormField>
      </div>
      <div className="mt-4 flex items-center gap-3">
        <Button type="submit" disabled={changingPassword}>
          {changingPassword ? "Updating..." : "Update password"}
        </Button>
        {passwordError && <p className="text-sm text-danger">{passwordError}</p>}
      </div>
    </form>
  );
}
