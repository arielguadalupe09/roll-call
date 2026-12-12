"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useToast } from "@/app/_components/toast";
import { useConfirm } from "@/app/_components/confirm-provider";
import Button from "@/app/_components/button";
import { MENU_ITEM_CLASS } from "./delete-class-button";

export default function ArchiveButton({
  classId,
  name,
  archived,
  className = "shrink-0 whitespace-nowrap",
  menuItem = false,
}: {
  classId: string;
  name: string;
  archived: boolean;
  className?: string;
  // Render as a row in a "⋯" menu (ClassActionsMenu) instead of a button.
  menuItem?: boolean;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const { showToast } = useToast();
  const confirm = useConfirm();

  async function setArchived(next: boolean) {
    setLoading(true);
    const supabase = createClient();
    const { error } = await supabase
      .from("classes")
      .update({ archived: next })
      .eq("id", classId);
    setLoading(false);

    if (error) {
      showToast(error.message);
      return;
    }
    router.refresh();

    if (next) {
      showToast(`"${name}" archived.`, {
        label: "Undo",
        onClick: () => setArchived(false),
      });
    }
  }

  async function handleClick() {
    if (!archived) {
      const confirmed = await confirm(
        `Archive "${name}"? It'll be hidden from your dashboard and sidebar. You can unarchive it anytime.`,
        { confirmLabel: "Archive" },
      );
      if (!confirmed) return;
    }
    setArchived(!archived);
  }

  if (menuItem) {
    return (
      <button type="button" role="menuitem" onClick={handleClick} disabled={loading} className={`${MENU_ITEM_CLASS} text-ink`}>
        {loading ? "..." : archived ? "Unarchive class" : "Archive class"}
      </button>
    );
  }

  return (
    <Button
      variant="secondary"
      size="sm"
      onClick={handleClick}
      disabled={loading}
      className={className}
    >
      {loading ? "..." : archived ? "Unarchive" : "Archive"}
    </Button>
  );
}
