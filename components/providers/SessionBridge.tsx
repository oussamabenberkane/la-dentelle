"use client";

import { useEffect } from "react";
import { toast } from "@/components/ui/Toast";
import { mergeLocalFavorites } from "@/lib/store/actions";
import { setSession } from "@/lib/store/session";

/** Short-lived cookie set by the signup form so the server layout knows to look for the welcome code. */
export const WELCOME_COOKIE = "ld_welcome";

interface Props {
  viewer: { userId: string; kind: "customer" | "staff"; firstName: string } | null;
  favorites: string[];
  /** Personal welcome code, only right after a sign-up. */
  welcomeCode: string | null;
}

/**
 * Receives the viewer resolved on the server (inside <Suspense>) and publishes it to the client
 * session store. Renders nothing. On a fresh sign-in it merges the guest's local favourites into the
 * account, and after a sign-up it shows the welcome code once, quietly.
 */
export function SessionBridge({ viewer, favorites, welcomeCode }: Props) {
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

  useEffect(() => {
    if (!welcomeCode) return;
    document.cookie = `${WELCOME_COOKIE}=; Max-Age=0; path=/; SameSite=Lax`;
    toast({
      title: "Bienvenue ! Votre code de bienvenue",
      description: `${welcomeCode} · il vous attend à l'étape de commande.`,
      icon: "redeem",
      duration: 7000,
    });
  }, [welcomeCode]);

  return null;
}
