/**
 * Shared helper of the audit specs (not a spec itself: `testMatch` only picks `*.spec.ts`).
 * An audit collects findings and never fails on one. It writes `e2e/.output/audit/<name>.<project>.json`,
 * attaches the same JSON to the test and prints a short summary.
 */
import fs from "node:fs";
import path from "node:path";
import type { Browser, BrowserContext, TestInfo } from "@playwright/test";

export type Severity = "high" | "medium" | "low" | "info";

export interface Finding {
  id: string;
  severity: Severity;
  where: string;
  what: string;
  evidence: string;
}

const ORDER: Severity[] = ["high", "medium", "low", "info"];

export class Findings {
  readonly list: Finding[] = [];
  readonly extra: Record<string, unknown> = {};
  private readonly seen = new Set<string>();

  constructor(private readonly prefix: string) {}

  /** Adds a finding once (same where + what is ignored). Returns false when it was a duplicate. */
  add(severity: Severity, where: string, what: string, evidence = ""): boolean {
    const key = `${where}||${what}`;
    if (this.seen.has(key)) return false;
    this.seen.add(key);
    this.list.push({ id: `${this.prefix}-${String(this.list.length + 1).padStart(3, "0")}`, severity, where, what, evidence: evidence.slice(0, 1200) });
    return true;
  }

  counts(): Record<Severity, number> {
    const c: Record<Severity, number> = { high: 0, medium: 0, low: 0, info: 0 };
    for (const f of this.list) c[f.severity]++;
    return c;
  }

  /** Writes the JSON file, attaches it and prints the summary. Call it in a `finally`. */
  async flush(name: string, testInfo: TestInfo): Promise<string> {
    const dir = path.resolve(__dirname, "..", ".output", "audit");
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `${name}.${testInfo.project.name}.json`);
    const sorted = [...this.list].sort((a, b) => ORDER.indexOf(a.severity) - ORDER.indexOf(b.severity));
    const body = JSON.stringify({ name, project: testInfo.project.name, generatedAt: new Date().toISOString(), summary: this.counts(), findings: sorted, ...this.extra }, null, 2);
    fs.writeFileSync(file, body, "utf8");
    await testInfo.attach(`${name}.${testInfo.project.name}.json`, { body, contentType: "application/json" });
    const c = this.counts();
    console.log(`[audit] ${name} (${testInfo.project.name}): ${this.list.length} findings (high ${c.high}, medium ${c.medium}, low ${c.low}, info ${c.info}) -> ${path.relative(process.cwd(), file)}`);
    return file;
  }
}

/** Project-aware context options (viewport, device, locale, time zone) so a signed-in context matches the project. */
export interface ProjectCtxArgs {
  contextOptions: Parameters<Browser["newContext"]>[0];
  viewport: { width: number; height: number } | null;
  userAgent: string | undefined;
  isMobile: boolean;
  hasTouch: boolean;
  deviceScaleFactor: number | undefined;
  locale: string | undefined;
  timezoneId: string | undefined;
  baseURL: string | undefined;
}

export async function newProjectContext(browser: Browser, a: ProjectCtxArgs, extra: Parameters<Browser["newContext"]>[0] = {}): Promise<BrowserContext> {
  return browser.newContext({
    ...a.contextOptions,
    viewport: a.viewport,
    userAgent: a.userAgent,
    isMobile: a.isMobile,
    hasTouch: a.hasTouch,
    deviceScaleFactor: a.deviceScaleFactor,
    locale: a.locale,
    timezoneId: a.timezoneId,
    baseURL: a.baseURL,
    ...extra,
  });
}

/** Customer sign-in that waits out the shared 10-per-minute limiter (other agents sign in too). */
export async function signInPatiently(browser: Browser, signIn: (b: Browser) => Promise<BrowserContext>): Promise<BrowserContext> {
  let last: unknown;
  for (let i = 0; i < 5; i++) {
    try {
      return await signIn(browser);
    } catch (e) {
      last = e;
      await new Promise((r) => setTimeout(r, 20_000));
    }
  }
  throw last;
}
