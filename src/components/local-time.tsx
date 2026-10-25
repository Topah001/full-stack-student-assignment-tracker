"use client";

import { useEffect, useState } from "react";

/** Renders a timestamp in the viewer's own timezone (server time would be UTC). */
export function LocalTime({ iso }: { iso: string }) {
  const [label, setLabel] = useState<string | null>(null);
  useEffect(() => {
    setLabel(
      new Date(iso).toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" }),
    );
  }, [iso]);
  return <span suppressHydrationWarning>{label ?? "…"}</span>;
}
