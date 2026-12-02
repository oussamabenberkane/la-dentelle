/**
 * Console messages that do NOT fail a test. Default is strict: any console error, hydration warning,
 * uncaught exception or failed request fails the test. Every entry needs a reason and a link to the
 * TODO item that tracks it. Keep this list short.
 */
export interface AllowedMessage {
  /** Matched against the message text. */
  pattern: RegExp;
  reason: string;
  /** Only allowed when the server runs `next dev` (E2E_DEV=1). */
  devOnly?: boolean;
}

export const CONSOLE_ALLOWLIST: AllowedMessage[] = [
  {
    pattern: /Next\.js encountered URL data during prerendering or a navigation/,
    reason: 'Dev-only "URL data outside Suspense" check on every shop route; the production build passes (TODO.md #3).',
    devOnly: true,
  },
  {
    pattern: /unstable value `new Date\(\)` while prerendering/,
    reason: "Dev-only blocking-route overlay from lib/server/auth/dal.ts (TODO.md #24, CR-6); production build passes.",
    devOnly: true,
  },
  {
    pattern: /is rendering with server caches disabled/,
    reason: "Dev-only React/Next DevTools notice on navigations; absent from the production build.",
    devOnly: true,
  },
  {
    pattern: /cannot have a negative time stamp/,
    reason: "Dev-only React performance-track error (`performance.measure` on a prerender label) that only appears under `next dev`.",
    devOnly: true,
  },
  {
    pattern: /ERR_CONNECTION_RESET|challenges\.cloudflare\.com/,
    reason: "Network flake on the Cloudflare Turnstile script (an external host, not our server); the checkout handles a missing token.",
  },
  {
    pattern: /Download the React DevTools/,
    reason: "Dev-only React hint.",
    devOnly: true,
  },
];

export function isAllowed(text: string, dev: boolean): AllowedMessage | undefined {
  return CONSOLE_ALLOWLIST.find((a) => (!a.devOnly || dev) && a.pattern.test(text));
}
