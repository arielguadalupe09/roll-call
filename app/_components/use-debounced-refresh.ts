"use client";

import { useCallback, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

// router.refresh() once saving pauses, so a run of one-by-one score saves
// reloads the page's data (Overview, the back button's copy) a single time.
export function useDebouncedRefresh(ms = 1000) {
  const router = useRouter();
  const timer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timer.current == null) return;
      window.clearTimeout(timer.current);
      timer.current = null;
      router.refresh();
    },
    [router],
  );

  return useCallback(() => {
    if (timer.current != null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      timer.current = null;
      router.refresh();
    }, ms);
  }, [router, ms]);
}
