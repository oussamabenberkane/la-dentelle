"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";

const THUMB = 56; // px, also the track height
const PAD = 4;
const THRESHOLD = 0.85;

/**
 * Slide-to-confirm for steps that must not fire from a stray tap (gloves, pocket, bumpy road).
 * The thumb follows the finger with `transform` only; releasing past 85 % confirms, otherwise it
 * springs back. The thumb is a real button: Enter or Space confirms too (keyboard, switch access).
 * The track is forced LTR so the gesture reads the same in every language.
 */
export function SwipeConfirm({
  label,
  icon = "local_shipping",
  busy,
  disabled,
  onConfirm,
}: {
  label: string;
  icon?: string;
  busy?: boolean;
  disabled?: boolean;
  onConfirm: () => void;
}) {
  const track = useRef<HTMLDivElement>(null);
  const drag = useRef<{ startX: number; max: number } | null>(null);
  const [x, setX] = useState(0);
  const [width, setWidth] = useState(0);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  // A failed action re-enables the control: bring the thumb back to the start.
  const [wasBusy, setWasBusy] = useState(false);
  if (Boolean(busy) !== wasBusy) {
    setWasBusy(Boolean(busy));
    if (!busy) setX(0);
  }

  const measure = () => Math.max(0, (track.current?.clientWidth ?? 0) - THUMB - PAD * 2);

  const down = (e: PointerEvent<HTMLButtonElement>) => {
    if (disabled || busy) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const m = measure();
    drag.current = { startX: e.clientX - x, max: m };
    setDragging(true);
  };
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d) return;
    setX(Math.min(d.max, Math.max(0, e.clientX - d.startX)));
  };
  const up = () => {
    const d = drag.current;
    drag.current = null;
    setDragging(false);
    if (!d) return;
    if (x >= d.max * THRESHOLD && d.max > 0) {
      setX(d.max);
      onConfirm();
    } else setX(0);
  };
  const key = (e: KeyboardEvent<HTMLButtonElement>) => {
    if ((e.key === "Enter" || e.key === " ") && !disabled && !busy) {
      e.preventDefault();
      setX(measure());
      onConfirm();
    }
  };

  const max = Math.max(0, width - THUMB - PAD * 2);
  const progress = max > 0 ? x / max : 0;
  return (
    <div
      ref={track}
      dir="ltr"
      className={cn(
        "relative isolate h-14 select-none overflow-hidden rounded-full bg-primary-fixed text-on-primary-fixed",
        (disabled || busy) && "opacity-70",
      )}
    >
      {/* Fill: grows with the thumb (scaleX from the left edge, compositor only). */}
      <span
        aria-hidden
        className="absolute inset-0 origin-left rounded-full bg-primary-container/30"
        style={{ transform: `scaleX(${Math.min(1, (x + THUMB + PAD) / Math.max(1, width))})`, transition: dragging ? "none" : "transform 200ms ease-out" }}
      />
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 grid place-items-center ps-14 text-label-lg font-bold"
        style={{ opacity: 1 - progress * 1.2 }}
      >
        {busy ? <span className="inline-block size-5 animate-spin rounded-full border-2 border-current border-r-transparent" /> : label}
      </span>
      <button
        type="button"
        aria-label={label}
        disabled={disabled || busy}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onKeyDown={key}
        className="absolute top-1 left-1 grid size-12 touch-none place-items-center rounded-full bg-primary text-on-primary shadow-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        style={{ transform: `translateX(${x}px)`, transition: dragging ? "none" : "transform 200ms ease-out" }}
      >
        <Icon name={icon} size={24} />
      </button>
    </div>
  );
}
