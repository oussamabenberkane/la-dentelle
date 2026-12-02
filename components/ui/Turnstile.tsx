"use client";

import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { cn } from "@/lib/cn";
import { Icon } from "./Icon";

/**
 * Cloudflare Turnstile (explicit render, no dependency). Docs: developers.cloudflare.com/turnstile/get-started/client-side-rendering
 *
 * - Site key: `NEXT_PUBLIC_TURNSTILE_SITE_KEY`. In development only, Cloudflare's always-pass test key is
 *   used when it is missing (the server then verifies against the matching dummy secret).
 * - `appearance: "interaction-only"`: the widget stays invisible unless Cloudflare needs the visitor to act.
 * - Tokens are SINGLE-USE: call `reset()` after any failed submit (signup, guest checkout, password reset).
 */

interface TurnstileApi {
  render(
    el: HTMLElement,
    options: {
      sitekey: string;
      callback: (token: string) => void;
      "expired-callback": () => void;
      "error-callback": () => void;
      theme?: "light" | "dark" | "auto";
      size?: "normal" | "flexible" | "compact";
      appearance?: "always" | "execute" | "interaction-only";
      language?: string;
    },
  ): string;
  reset(widgetId: string): void;
  remove(widgetId: string): void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
let scriptPromise: Promise<void> | null = null;

function loadScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  scriptPromise ??= new Promise<void>((resolve, reject) => {
    const el = document.createElement("script");
    el.src = SCRIPT_SRC;
    el.async = true;
    el.defer = true;
    el.onload = () => resolve();
    el.onerror = () => {
      scriptPromise = null;
      reject(new Error("turnstile script failed"));
    };
    document.head.appendChild(el);
  });
  return scriptPromise;
}

const DEV_SITE_KEY = "1x00000000000000000000AA";
const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || (process.env.NODE_ENV !== "production" ? DEV_SITE_KEY : "");

export interface TurnstileHandle {
  /** Clears the current token and asks Cloudflare for a new one. */
  reset: () => void;
}

export function TurnstileWidget({
  onToken,
  ref,
  className,
}: {
  /** Called with a fresh token, or `null` when it expires, errors or is reset. */
  onToken: (token: string | null) => void;
  ref?: Ref<TurnstileHandle>;
  className?: string;
}) {
  const container = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const onTokenRef = useRef(onToken);
  const [failed, setFailed] = useState(!siteKey);

  useEffect(() => {
    onTokenRef.current = onToken;
  });

  useImperativeHandle(ref, () => ({
    reset() {
      onTokenRef.current(null);
      if (widgetId.current && window.turnstile) window.turnstile.reset(widgetId.current);
    },
  }));

  useEffect(() => {
    if (!siteKey) return;
    let cancelled = false;
    loadScript()
      .then(() => {
        if (cancelled || !container.current || !window.turnstile || widgetId.current) return;
        widgetId.current = window.turnstile.render(container.current, {
          sitekey: siteKey,
          theme: "light",
          size: "flexible",
          appearance: "interaction-only",
          language: "fr",
          callback: (token) => onTokenRef.current(token),
          "expired-callback": () => onTokenRef.current(null),
          "error-callback": () => {
            onTokenRef.current(null);
            setFailed(true);
          },
        });
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      if (widgetId.current && window.turnstile) window.turnstile.remove(widgetId.current);
      widgetId.current = null;
    };
  }, []);

  return (
    <div className={cn("w-full", className)}>
      <div ref={container} role="group" aria-label="Vérification anti-robot" />
      {failed && (
        <p role="alert" className="flex items-start gap-2 rounded-lg bg-error-container px-3 py-2.5 text-body-sm text-on-error-container">
          <Icon name="error" size={18} className="mt-px shrink-0" />
          <span>
            La vérification anti-robot n&apos;a pas pu se charger. Désactivez votre bloqueur de contenu ou rechargez la page, puis réessayez.
          </span>
        </p>
      )}
    </div>
  );
}
