"use client";

import { useSyncExternalStore } from "react";

/**
 * What the UI knows about the visitor. It is DISPLAY state: it decides which header avatar, which
 * which perks to show. Authorization happens on the server in every action/page.
 *
 * The server layout resolves the viewer inside <Suspense> (`SessionData`) and pushes it here through
 * `SessionBridge`. Until then `ready` is false, so the header renders a same-size skeleton (no layout
 * shift) instead of guessing "signed out".
 */
export interface SessionViewer {
  userId: string;
  kind: "customer" | "staff";
  firstName: string;
}

export interface SessionState {
  ready: boolean;
  viewer: SessionViewer | null;
}

export const SESSION_INITIAL: SessionState = { ready: false, viewer: null };

let session: SessionState = SESSION_INITIAL;
const listeners = new Set<() => void>();

export function getSession(): SessionState {
  return session;
}

export function setSession(updater: SessionState | ((s: SessionState) => SessionState)) {
  const next = typeof updater === "function" ? updater(session) : updater;
  if (next === session) return;
  session = next;
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useSession(): SessionState {
  return useSyncExternalStore(subscribe, getSession, () => SESSION_INITIAL);
}
