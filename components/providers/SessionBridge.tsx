"use client";

import { useEffect } from "react";
import { mergeLocalFavorites } from "@/lib/store/actions";
import { setSession } from "@/lib/store/session";

interface Props {
  viewer: { userId: string; kind: "customer" | "staff"; firstName: string } | null;
  favorites: string[];
}

/**
 * Receives the viewer resolved on the server (inside <Suspense>) and publishes it to the client
 * session store. Renders nothing. On a fresh sign-in it merges the guest's local favourites into the
 * account.
 */
export function SessionBridge({ viewer, favorites }: Props) {
  const favoritesKey = favorites.join("|");
  const userId = viewer?.userId ?? null;
  const kind = viewer?.kind ?? null;
  const firstName = viewer?.firstName ?? null;

  useEffect(() => {
    setSession({
      ready: true,
      viewer: userId && kind && firstName !== null ? { userId, kind, firstName } : null,
      favorites: favoritesKey ? favoritesKey.split("|") : [],
    });
    if (userId) void mergeLocalFavorites();
  }, [userId, kind, firstName, favoritesKey]);

  return null;
}
