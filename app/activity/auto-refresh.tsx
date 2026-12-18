"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Re-renders the server component on an interval so webhook events show up without a reload. */
export function AutoRefresh({ seconds }: { seconds: number }) {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, seconds * 1000);
    return () => clearInterval(id);
  }, [router, seconds]);
  return <span className="shrink-0 text-xs text-muted">auto-refresh · {seconds}s</span>;
}
