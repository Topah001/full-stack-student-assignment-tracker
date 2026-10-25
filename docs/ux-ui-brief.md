# UX/UI design brief — StudyForge

The rules the interface follows, so changes stay coherent. Companion to the
[app flow](./app-flow.md); tokens live in `src/app/globals.css`, primitives in
`src/components/ui.tsx`, icons in `src/components/icons.tsx`, motion in `src/components/motion.tsx`.

## 1. Design principles

1. **Numbers first, chrome second.** The dashboard exists to answer "what next, how much, am I on
   track" — big figures, tiny labels, no decorative icon tiles competing for attention.
2. **One accent, many neutrals.** Indigo is the only brand colour in the UI; emerald/amber/rose/sky
   exist purely as *semantic state* (ok / due soon / overdue / active), never decoration.
3. **Intent over noise.** Motion only fires when something changed (route change, new data, scroll
   entry, count changes). Nothing animates just to look alive.
4. **Icons, never emoji.** Emoji render differently per platform and read as filler; the app ships a
   drawn 24px stroke set with one visual language at every size.
5. **Honest edges.** Empty, loading, error and demo states are designed, not defaulted — every empty
   state names the next best action.

## 2. Colour tokens

| Token family | Values | Use |
| --- | --- | --- |
| Ink (`@theme`) | `#f7f8fc` `#eef1f8` `#10162b` `#070b18` | App background, dark shells, primary text |
| Surface | white / `bg-white/90` + `backdrop-blur` | Cards float over a tinted body gradient |
| Body | `#f5f6fb` + two soft radial washes (indigo 12%, cyan 12%) | Keeps the page from reading as flat grey |
| Accent | indigo-500/600 (`#4f46e5`/`#4338ca`), cyan as secondary | Primary actions, links, progress, focus |
| Semantic | emerald (ok), amber (soon), rose (overdue/danger), sky (info), violet (events) | Status only |
| Course palette | indigo · violet · sky · emerald · amber · rose | Colour-codes a module everywhere it appears |
| Sidebar | `slate-950 → slate-900 → indigo-950` | Student shell; admin shell swaps the tail to `rose-950` with amber accents |

Rules: never a full-saturated gradient on a control (`btn-primary` is solid `indigo-600`); semantic
colours always paired with text or a shape (colour is never the only signal).

## 3. Typography & scale

| Role | Spec |
| --- | --- |
| Display (landing hero) | `font-black`, `-tracking-tight`, `clamp`-style jumps: text-4xl → sm:text-6xl |
| Page titles | 20–18px semibold, tight tracking; sub-line in `text-slate-600` |
| Eyebrow | 11px, uppercase, `tracking-[0.14em]`, slate-400 (`.eyebrow`) |
| Stat figures | ~2.15rem, `font-black`, tabular numerals, `-0.03em` (`.stat-value`) |
| Body/UI | 14px base, 13px secondary, 11–12px meta |
| Badges | 11px semibold, pill, always on a 5–100 tint |

Numerals that change (stats, percentages, countdowns) are **tabular** so they don't jitter while
counting. Rhythm: 4/8px grid, card padding 20–24px, section gap 20–24px (`space-y-5/6`).

## 4. Layout & responsiveness

- **≥1024px:** fixed 264px dark sidebar (brand · nav · contextual card · user), glass topbar
  (`white/80 + backdrop-blur-xl`) with page title + trial chip + bell + sync, content max-width
  1240–1280px.
- **<1024px:** sidebar collapses to a hamburger → animated drawer; topbar keeps bell + sync;
  grids step 4 → 2 → 1 (`sm:` / `xl:`); tables fall back to stacked cards (admin users);
  wide tables scroll horizontally with min-widths.
- Modals: bottom sheet on mobile (`rounded-t-3xl`), centred card ≥`sm`.
- Admin shell: identical skeleton, amber accents + a persistent "ADMIN MODE" strip so context is
  never ambiguous.

## 5. Component inventory

| Primitive | Spec |
| --- | --- |
| `card` | r-16, 1px slate-200/80, layered shadow, hover lift −2px + deeper shadow |
| `btn-primary/secondary/ghost/danger` | r-12, 13px/14px semibold, 150ms, press `translate-y-px`, disabled 55% |
| `input` / `label` | r-12, focus ring `indigo-400` + `ring-4/10%`, uppercase micro-labels |
| `badge` | pill, 11px, semantic tints |
| `EmptyState` | dashed border, drawn icon in an indigo tint, title + rationale + action |
| `Skeleton` | shimmer sweep 1.4s (used for note fetch + first inbox sync) |
| `ProgressRing` | 132px SVG, gradient stroke, animates on mount, tabular centre label |
| `ProgressBar` | 6px track, gradient by tone (indigo/emerald/amber/rose) |
| `Modal` | backdrop fade 240ms, panel pop 280ms, exit 190ms, Esc/backdrop close, scroll lock |
| `Toast` | bottom-right, slide-in 340ms / out 260ms, tone icons, 3.6s + dismiss |
| `ConfirmButton` | two-step arm ("Delete?" → "Confirm?") for destructive one-click actions |
| `Reveal` / `AnimatedNumber` / `PageTransition` | see motion §6 |

## 6. Motion language

| Token | Value | Fires on |
| --- | --- | --- |
| Reveal | 700ms `cubic-bezier(.22,1,.36,1)`, y16, stagger 70ms | First viewport entry (once) |
| Page-in | 420ms same ease, y10 | Route change (shell wraps content, keyed by path) |
| Nav accent | 350ms ease, scaleY | Active sidebar item changes |
| Count-up | 900ms ease-out cubic, tabular | Stat mounts |
| Modal / toast | 280/240ms in · 190/260ms out | Open/close |
| Badge pop | 420ms spring `(.34,1.56,.64,1)` | Unread bell count changes |
| Hover | 150–300ms colour/transform | Cards, rows, buttons, chevrons rotate |

**`prefers-reduced-motion: reduce`** disables all animation and forces revealed content visible.
Rule of thumb: motion communicates *cause* (you navigated, data arrived, count changed) — never
decoration, never on a loop (except the 1.8s live pulse on the security monitor).

## 7. Iconography

24px viewBox, `fill:none`, stroke `currentColor`, default `stroke-width 1.75` (1.9–2.5 for
emphasis), round caps/joins. ~40 icons drawn as path data in `icons.tsx` — no icon package, nothing
fetched at runtime. Mapped semantic sets: `TYPE_ICON` (assignment types), `NOTIFICATION_ICON`
(notification types), nav icons per shell. **No emoji anywhere in the UI** (enforced review:
rendered pages are scanned for emoji before hand-off); typographic marks (✓ ✕ ▲) are acceptable as
*indicators*, not as icons.

## 8. States checklist (every screen ships all five)

1. **Loading** — skeletons with shimmer, never bare spinners (spinners only inside buttons).
2. **Empty** — icon, title, why it's empty, one action.
3. **Error** — inline message near the field or a toast; client rolls back optimistic state.
4. **Success** — toast + state already updated (optimistic, no waiting on the network).
5. **Restricted** — trial expiry, suspension, role gate: distinct copy, always with a way forward.

## 9. Accessibility

- Semantic landmarks (`header/nav/main`), headings in order, real `<table>` with headers.
- Icon-only controls carry `aria-label` (bell, menu, close, progress ±).
- Focus-visible rings preserved on every control (`.input:focus` indigo ring).
- Contrast: slate-600/700 body on white ≈ 4.5:1+; white on indigo-600 for primary buttons;
  badges always combine tint + text.
- Status never colour-only (dot/label text accompanies it).
- Motion honours `prefers-reduced-motion`; body text stays ≥13px on mobile.

## 10. Voice & copy

Direct, specific, no hype. Explain *why* when asking for something ("typed-email confirm stops
accidental deletion"). Demo/billing honesty is part of the design: where the product would take
money or a mailbox, the UI says plainly that it doesn't.
