# Style Guide — वंश बेल खोज / Family Tree Search (Neumorphism, tree-first)

This document records the design tokens and implementation guidance; it is not exposed as a page in the website.

## 1. Colour tokens

One soft surface colour; elements are extruded from it. One accent, used **only for text, icons and key states** — never large fills. All ratios measured (WCAG, normal text).

| token | light | dark | use | contrast |
| --- | --- | --- | --- | --- |
| `--bg` | `#e9e4dc` | `#26221d` | page + every element surface | — |
| `--bg-deep` | `#e2dcd2` | `#211d18` | pressed wells, selected segments | — |
| `--text` | `#3a3227` | `#efe9df` | headings, names, body | 9.96 / 13.09 |
| `--text-2` | `#6b5e4d` | `#c9c0b2` | secondary text, labels, placeholders | 4.98 / 8.78 |
| `--text-3` | `#85755f` | `#8d8271` | **disabled + decorative only** (GEN gutter labels) | 3.53 / 4.19 |
| `--accent` | `#8a4b14` | `#d98e57` | accent text, icons, badges, focus ring, lineage path | 5.36 / 5.99 |
| `--accent-2` | `#6f3a0e` | `#e5ab7a` | accent hover | 7.25 / 7.85 |
| `--edge` | `rgba(124,112,94,.38)` | `rgba(239,233,223,.22)` | tree connectors (2px, round joins) | decorative |
| `--error` | `#a03024` | `#ff9d8a` | errors, delete | 5.64 / 7.86 |
| `--ok` | `#3d6a2f` | `#a8d08d` | success toast icon | 5.03 / 9.08 |

Dark mode is **warm charcoal**, not grey-black: shadows swap to near-black `rgba(11,9,6,.75)` (bottom-right) and a lighter warm grey `rgba(64,57,47,.9)` (top-left), so extrusion still reads.

## 2. Shadow values

Geometry is fixed: **light from top-left, dark from bottom-right**, two shadows per element, blur ≈ 2× offset, never pure black/white.

| state | recipe (light theme) |
| --- | --- |
| raised-sm (buttons, tree nodes, cards) | `4px 4px 10px rgba(168,157,138,.5), -4px -4px 10px rgba(255,255,255,.9)` |
| raised-md (panels, root node) | `6px 6px 16px …, -6px -6px 16px …` |
| raised-lg (page panels, modal, toast) | `10px 10px 26px rgba(…,.55), -10px -10px 26px rgba(255,255,255,.95)` |
| hover | `8px 8px 20px …, -8px -8px 20px …` + `translateY(-1px)` |
| inset (inputs, tree scroll well) | `inset 3px 3px 7px rgba(168,157,138,.5), inset -3px -3px 7px rgba(255,255,255,.85)` |
| inset-soft (badges, ROOT chip, wells) | `inset 2px 2px 5px rgba(…,.42), inset -2px -2px 5px rgba(…,.8)` |
| inset-deep (pressed, selected segment) | `inset 4px 4px 9px …, inset -4px -4px 9px …` |
| pressed | inset-deep **+ accent text/icon change** (never shadow alone) |

## 3. Radii, spacing, tap targets

- Radii: `--r-sm 12` · `--r-md 16` (buttons, inputs, tree nodes) · `--r-lg 24` (panels, scroll well) · `--r-xl 28` (modal) · `999px` (pills, chips).
- Spacing scale: 4 / 8 / 12 / 16 / 20 / 24 / 32 / 40 px.
- Tap targets: buttons 48px, icon buttons 44–48px, pill segments 44px, inputs 50px, tree nodes 160×78px.
- Content column: `max-width 1160px`, side padding `clamp(14px, 4vw, 28px)`.

## 4. Type scale

Fonts: **Noto Sans Devanagari** (400–700) + **Inter**; stack `'Inter','Noto Sans Devanagari',system-ui`.

| step | size | use |
| --- | --- | --- |
| hero | `clamp(1.625rem, 5.5vw, 2.25rem)` / 700 | site title |
| h2 | 24px / 700 | screen titles, gotra name |
| h3 | 20px / 700 | panel titles |
| name | 18px / 700 | member names, tree node names |
| base | **16px minimum for any Devanagari** | body, labels, table text |
| small | 14px · Latin secondary only | English subtitles |
| meta | 13px · Latin micro-labels only | tree numbers `1.2.1`, `GEN 4 · 1.1.1` |

Body line-height **1.6**; tree-node internal line-heights 1.25–1.3. GEN gutter labels are Latin 11px / letter-spacing .08em (decorative — the same info sits inside every node).

## 5. Tree component spec

| property | value |
| --- | --- |
| node | 160×78px card, radius 16, raised-sm; name 18px/700 + other language 14px + `GEN n · tree_no` 13px |
| root node | raised-md + floating `ROOT / मूल` chip (inset-soft pill, accent text, absolute top −11px) |
| levels | one row per generation, 66px between rows (`NODE_H 78 + LEVEL_GAP 66 = 144`) |
| siblings | 24px apart; parent centered over subtree (classic tidy layout) |
| connectors | SVG elbow: parent bottom → half-gap horizontal rail → child top; 2px `--edge`, round caps/joins; drawn under nodes |
| selected lineage | root→node edges re-stroked in `--accent` 2.6px; ancestors `on-path`; clicked node ringed `0 0 0 2.5px accent` |
| search | hits ringed accent + others dimmed to .35 opacity; well auto-scrolls to first hit |
| generation filter | rings members (`accent-soft + accent` double ring); cards/table filter instead |
| scroll / zoom | inset well scrolls wide trees; zoom − / + / fit-to-width clamped 0.5–1.6×; GEN labels pinned in 84px left gutter |
| semantics | nodes are real `<button>`s (Tab + Enter); SVG is `aria-hidden`; detail panel is `aria-live` region with lineage chips |

## 6. Component state matrix

| component | default | hover | pressed/selected | focus | disabled |
| --- | --- | --- | --- | --- | --- |
| raised button | raised-sm | raised-hover + lift + accent-2 | inset-deep + accent text | accent outline | opacity .5 + inset-soft |
| inset input/select | inset | inset-deep | — | accent outline (+ red `aria-invalid`) | opacity .55 + hint text change |
| seg/pill segment | flat text-2 | accent-2 text | inset-deep + accent + 700 (`aria-pressed`) | accent outline | — |
| tree node | raised-sm | raised-hover + z-index | selected = accent ring; ancestors on-path; active = inset | accent outline | — |
| tree edge | hairline 2px | — | lineage path accent 2.6px | — | — |
| toast | raised-lg, ok/err icon, `role=status` | — | — | — | — |
| confirm dialog | dim overlay + raised-lg modal, focus trap, Esc | — | — | Cancel focused first | — |
| table row | alternate tint + 1px 12–20% hairline | — | — | — | — |
| skeleton / empty | inset wells; shimmer off under `prefers-reduced-motion` | — | — | — | — |

## 7. Layouts

Mobile-first; breakpoints 660px (2-col cards) · 860px (3 steps in a row) · 960px (admin two-column). The tree is primary at every width.

```
SEARCH · 375px                            SEARCH · 1200px
┌───────────────────────────┐            ┌────────────────────────────────────────────────┐
│ header  title  [हिन्दी|EN] ◐ │            │ header · title      [हिन्दी|EN] ◐               │
│ ┌ panel: ① जाति ② गोत्र ③ पीढ़ी ┐ │        │ ┌ panel: ① caste ② gotra ③ generation (3 cols) ┐│
│ └───────────────────────────┘ │            │ └──────────────────────────────────────────────┘│
│ कश्यप · पीढ़ी 5 · 5 सदस्य · कुल 15 │          │ कश्यप · count line                              │
│ [🔍 नाम खोजें…………………]              │          │ [🔍 search………………]                              │
│ [वृक्ष|कार्ड|तालिका]   [−][+][fit] │          │ [वृक्ष|कार्ड|तालिका]              [−][+][fit]     │
│ ┌ inset well → h-scroll ────┐ │            │ ┌ inset well — full tree fits ─────────────────┐│
│ │GEN 1   ┌मूल हरिसिंह┐        │ │            │ │GEN 1        ┌हरिसिंह┐                        ││
│ │GEN 5  [अर्जुन][करण][दीपक]…│ │            │ │GEN 5 [अर्जुन][करण][दीपक][मोहन][दीपक]          ││
│ └───────────────────────────┘ │            │ └──────────────────────────────────────────────┘│
│ hint: scroll · click = lineage│            │ footer note · एडमिन                             │
│ detail card + lineage chips   │            └────────────────────────────────────────────────┘
└───────────────────────────┘
ADMIN · 375px = login / stacked form / list rows / manage cards
ADMIN · 1200px = form (7fr) + people list (5fr) + manage castes|gotras
```

## 8. Where Neumorphism hurts readability — and the fixes applied

1. **Same-colour surfaces lower text contrast.** Nothing is pure black on white; every pair is measured ≥ 4.5:1 (§1). Muted #85755f is allowed only for disabled/decorative text (GEN gutter labels).
2. **A shadow-only state disappears on dim screens.** Every state pairs the shadow with colour or icon changes: pressed = inset + accent text; selected segment = inset + accent + weight 700; theme toggle swaps sun/moon; toasts carry a coloured icon.
3. **Inset inputs can read as broken or pre-disabled.** Inset depth is capped at 2–3px, labels sit above every input, caret/selection use the accent, and disabled selects change their hint text ("Select caste first").
4. **Focus disappears on soft surfaces.** A 2.5px accent outline applies on `:focus-visible` to everything — including tree nodes — deliberately the brightest mark on the page.
5. **Dark neumorphism loses its light source.** The dark theme swaps in a lighter warm-grey highlight and a near-black shade, keeping the same geometry; edges drop to 22% alpha but stay visible against charcoal.
6. **Hindi needs more vertical room than Latin.** Body line-height 1.6; no Devanagari below 16px; 13–14px reserved for Latin-only meta (tree numbers, GEN labels, English names).
7. **Tree connectors get muddy on soft UI.** Edges are 2px hairline with round joins drawn *under* raised nodes — nodes never merge into the well; the selected lineage is redrawn in the accent so the eye always has one dominant path; the active node also gets an inset press feedback.
8. **Wide trees are useless if you cannot see them.** The tree lives in an inset scroll well with a visible hint line plus zoom − / + / fit (0.5–1.6×); GEN labels stay pinned at the canvas gutter so orientation survives scrolling.
9. **Table hairlines get muddy.** Rows alternate a barely-there tint instead of borders; rule lines are 1px at 12–20% alpha, horizontal only.
