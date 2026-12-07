"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/app/_components/toast";
import { useConfirm } from "@/app/_components/confirm-provider";
import Button from "@/app/_components/button";

const RESULT: Record<string, string> = {
  connected: "Zoom connected",
  cancelled: "Zoom connection cancelled",
  failed: "Couldn't connect Zoom. Try again.",
  unavailable: "Zoom isn't set up for GAINS yet.",
};

// Profile -> Zoom: link the teacher's own Zoom account (Connect Zoom,
// app/api/zoom/connect) or unlink it.
export default function ZoomConnection({ connected, email }: { connected: boolean; email: string | null }) {
  const router = useRouter();
  const { showToast } = useToast();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);

  // The result of a Connect Zoom round trip comes back as ?zoom=...
  useEffect(() => {
    const url = new URL(window.location.href);
    const status = url.searchParams.get("zoom");
    if (!status) return;
    if (RESULT[status]) showToast(RESULT[status]);
    url.searchParams.delete("zoom");
    window.history.replaceState({}, "", url.toString());
  }, [showToast]);

  async function disconnect() {
    const ok = await confirm(
      "Class links you already created keep working. GAINS just can't create new meetings or read attendance until you connect again.",
      { title: "Disconnect Zoom?", confirmLabel: "Disconnect", danger: true },
    );
    if (!ok) return;
    setBusy(true);
    await fetch("/api/zoom/disconnect", { method: "POST" });
    setBusy(false);
    showToast("Zoom disconnected");
    router.refresh();
  }

  return (
    <section className="mt-10 max-w-md">
      <h2 className="text-xl font-semibold text-ink">Zoom</h2>
      <p className="mt-1 text-sm text-muted">
        Connect your Zoom account so GAINS can create class meetings and take attendance from who joined. GAINS only sees
        your own meetings.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {connected ? (
          <>
            <span className="rounded-full bg-success/12 px-3 py-1 text-sm font-medium text-success-text">
              Connected{email ? ` as ${email}` : ""}
            </span>
            <Button variant="secondary" size="sm" onClick={disconnect} disabled={busy}>
              Disconnect
            </Button>
          </>
        ) : (
          <Button href="/api/zoom/connect?next=/profile" external>
            Connect Zoom
          </Button>
        )}
      </div>
    </section>
  );
}
