import { cn } from "@/lib/cn";

/**
 * Initials in a circle. The tint comes from a hash of the id, so a person keeps the same colour on
 * every screen. `ring` adds the dotted "dentelle" outline (the brand's circular device) for people
 * the screen wants to single out: best clients, the open record.
 */
const TINTS = [
  "bg-primary-fixed text-on-primary-fixed",
  "bg-secondary-container text-on-secondary-fixed",
  "bg-tertiary-fixed text-tertiary",
] as const;

const SIZES = { sm: "size-8 text-label-md", md: "size-10 text-label-lg", lg: "size-14 text-headline-sm" } as const;

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter((w) => /^\p{L}/u.test(w));
  if (parts.length === 0) return "?";
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "";
  return (first + last).toUpperCase();
}

export function Avatar({ name, id, size = "md", ring, className }: { name: string; id: string; size?: keyof typeof SIZES; ring?: boolean; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-grid shrink-0 place-items-center rounded-full font-bold select-none",
        SIZES[size],
        TINTS[hash(id) % TINTS.length],
        ring && "outline-1 outline-offset-2 outline-dotted outline-primary/60",
        className,
      )}
    >
      {initialsOf(name)}
    </span>
  );
}
