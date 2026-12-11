import { cn } from "@/lib/cn";

interface IconProps {
  name: string;
  className?: string;
  fill?: boolean;
  /** px size, defaults to 24 */
  size?: number;
}

/** Glyphs that point somewhere, mirrored in right-to-left. */
const DIRECTIONAL = /^(arrow_(forward|back)(_ios|_ios_new)?|chevron_(left|right)|login|logout|open_in_new|send|receipt_long|navigate_(next|before))$/;

/** Material Symbols Outlined glyph (decorative by default). */
export function Icon({ name, className, fill, size }: IconProps) {
  return (
    <span
      aria-hidden="true"
      className={cn("material-symbols-outlined", fill && "icon-fill", DIRECTIONAL.test(name) && "icon-directional", className)}
      style={size ? { fontSize: size } : undefined}
    >
      {name}
    </span>
  );
}
