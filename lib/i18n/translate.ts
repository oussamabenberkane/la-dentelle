/**
 * The French source string IS the key: `t("Voir la carte")`. French needs no dictionary; Arabic looks the
 * string up in `lib/i18n/ar/*` and falls back to French. Placeholders are `{name}`.
 */
export type Dictionary = Record<string, string>;
export type Vars = Record<string, string | number>;
export type TFunction = (text: string, vars?: Vars) => string;

const fill = (text: string, vars?: Vars) => (vars ? text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : text);

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function createT(dict: Dictionary): TFunction {
  // Messages built on the server ("Pizza Thon est épuisé.") arrive already filled in: match them against
  // the templated keys and refill the Arabic template with the captured parts.
  let patterns: { re: RegExp; names: string[]; out: string }[] | null = null;
  const matchPattern = (text: string) => {
    patterns ??= Object.entries(dict)
      .filter(([key]) => /\{\w+\}/.test(key) && key.replace(/\{\w+\}/g, "").trim().length > 3)
      // Most specific first, so a longer sentence wins over a template it also happens to fit.
      .sort(([a], [b]) => b.replace(/\{\w+\}/g, "").length - a.replace(/\{\w+\}/g, "").length)
      .map(([key, out]) => {
        const names: string[] = [];
        const source = key
          .split(/(\{\w+\})/)
          .map((part) => {
            const name = /^\{(\w+)\}$/.exec(part)?.[1];
            if (!name) return escape(part);
            names.push(name);
            return "(.+?)";
          })
          .join("");
        return { re: new RegExp(`^${source}$`), names, out };
      });
    for (const p of patterns) {
      const found = p.re.exec(text);
      if (found) return fill(p.out, Object.fromEntries(p.names.map((n, i) => [n, dict[found[i + 1]] ?? found[i + 1]])));
    }
    return undefined;
  };

  return (text, vars) => fill(dict[text] ?? (vars ? undefined : matchPattern(text)) ?? text, vars);
}
