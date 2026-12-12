# Language-switch loader

## Brief
Changing language is a cookie + full page load. Between the old page fading out and the new one fading in the screen was blank. The loader covers that gap so the switch reads as one moment: old page fades out, rosette, new page fades in.

## Plan
- **Purpose and tone:** quiet and brief. It is a pause, not a splash screen. No text: the mark is the same in French and Arabic, so nothing needs translating and RTL cannot break it.
- **Palette roles:** `surface` fills the screen (same as the page, so the cut is invisible), `primary` draws the rosette, `primary` at low opacity draws the lace edge. No gradients, no shadow.
- **The one memorable element:** a lace rosette, eight overlapping circles that all pass through the centre (the "dentelle" device), ringed by sixteen lace dots. The petals light up one after another around the ring, like stitches being made.
- **Motion:** opacity only on the petals (1.2 s loop, 8 staggered delays). The wrapper fades with opacity (200 ms in, 260 ms out). Nothing animates width, position or stroke length. Reduced motion: static rosette, no transitions.
- **Layout:** `position: fixed; inset: 0`, mark centred at `min(28vw, 7rem)`, so no layout shift and no overflow at 320 px. `pointer-events: none`, `aria-hidden` (a transient decoration).

## Review against the brief
- Spinner-in-a-circle default? No: petals are the brand device and the motion travels around it, but there is no rotating ring or arc.
- Visible before JS? Yes: markup and CSS are server-rendered in the root layout, and the head script only toggles a class on `<html>`.
- Stroke-draw animation was rejected: `stroke-dashoffset` repaints, the project rule is compositor-only.

## States (classes on `<html>`)
| Class | Set by | Loader |
| --- | --- | --- |
| none | default | hidden |
| `ld-lang-leave` | `switchLocale()` | fades in over the fading page |
| `ld-lang-wait` | head script, when `sessionStorage.ld_lang_switched` is set | visible from first paint |
| `ld-lang-enter` | head script, once the document is parsed (min 420 ms, max 4 s) | fades out while the page fades in |

`pageshow` with `persisted` clears the leave/wait classes so a bfcache restore never shows a stuck loader.
