const PETALS = Array.from({ length: 8 }, (_, i) => i);
const DOTS = Array.from({ length: 16 }, (_, i) => i);

/**
 * Lace rosette shown while the language changes (see docs/design/lang-loader.md).
 * Server-rendered and hidden by CSS; `html.ld-lang-*` classes reveal it, so it paints before any JS.
 */
export function LangLoader() {
  return (
    <div id="ld-loader" aria-hidden="true">
      <svg viewBox="0 0 96 96" className="ld-loader-mark" focusable="false">
        <g fill="currentColor" opacity="0.35">
          {DOTS.map((i) => (
            <circle key={i} cx="48" cy="6" r="1.8" transform={`rotate(${i * 22.5} 48 48)`} />
          ))}
        </g>
        <g fill="none" stroke="currentColor" strokeWidth="1.6">
          {PETALS.map((i) => (
            <circle
              key={i}
              className="ld-loader-petal"
              cx="48"
              cy="32"
              r="16"
              transform={`rotate(${i * 45} 48 48)`}
              style={{ animationDelay: `${i * 150}ms` }}
            />
          ))}
        </g>
        <circle cx="48" cy="48" r="3" fill="currentColor" />
      </svg>
    </div>
  );
}
