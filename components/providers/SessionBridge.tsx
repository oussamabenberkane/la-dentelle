"use client";

import { useEffect } from "react";
import { setSession } from "@/lib/store/session";

interface Props {
  viewer: { userId: string; kind: "customer" | "staff"; firstName: string } | null;
}

/** Receives the viewer resolved on the server (inside <Suspense>) and publishes it to the client session store. Renders nothing. */
export function SessionBridge({ viewer }: Props) {
  const userId = viewer?.userId ?? null;
  const kind = viewer?.kind ?? null;
  const firstName = viewer?.firstName ?? null;

  useEffect(() => {
    setSession({
      ready: true,
      viewer: userId && kind && firstName !== null ? { userId, kind, firstName } : null,
    });
  }, [userId, kind, firstName]);

  return null;
}
