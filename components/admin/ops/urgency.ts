import type { OrderStatus } from "@/lib/contracts/enums";

export type Urgency = "normal" | "attention" | "urgent";

/** Age thresholds in minutes (owner decision 2026-11-28): [attention, urgent]. */
const THRESHOLDS: Partial<Record<OrderStatus, readonly [number, number]>> = {
  en_attente: [3, 6],
  confirmee: [20, 35],
  preparation: [20, 35],
  prete: [20, 35],
};

/** `now` is 0 before hydration: everything is "normal" until the clock exists. */
export function urgencyOf(status: OrderStatus, createdAt: number, now: number): Urgency {
  const t = THRESHOLDS[status];
  if (!t || !now) return "normal";
  const minutes = (now - createdAt) / 60_000;
  return minutes >= t[1] ? "urgent" : minutes >= t[0] ? "attention" : "normal";
}

/** "3:10" under ten minutes (a pending order needs the seconds), "42 min", "1 h 05". */
export function formatAge(createdAt: number, now: number): string {
  if (!now) return "–";
  const s = Math.max(0, Math.floor((now - createdAt) / 1000));
  const m = Math.floor(s / 60);
  if (m < 10) return `${m}:${String(s % 60).padStart(2, "0")}`;
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`;
}

/** Spoken form for screen readers. */
export function ageLabel(createdAt: number, now: number): string {
  if (!now) return "";
  const m = Math.max(0, Math.floor((now - createdAt) / 60_000));
  return m < 1 ? "reçue à l'instant" : `reçue il y a ${m} minute${m > 1 ? "s" : ""}`;
}
