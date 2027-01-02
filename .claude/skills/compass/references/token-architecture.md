# Token Architecture for Compass

This is the canonical token architecture. All color, spacing, typography, radius, border, and effect decisions in Compass flow through this three-layer system.

The values below are anchored on the v1 specifications under `GoogleDrive_Docs/Design System-* v1.md` (Color, Typography, Spacing, Border, Elevation). When in doubt, those specs are the source of truth for raw values; this file is the source of truth for *architecture*.

## The three layers

```
PRIMITIVE  →  SEMANTIC  →  COMPONENT
   ↓            ↓             ↓
"raw value"  "purpose"     "specific use"
```

### Layer 1 — Primitives (the source palette)

Primitives describe **values**. They're the only layer that knows about hex codes, pixel numbers, font names. Everything above this layer is abstract.

**Naming**: `category.scale.step`
- `color.petrol.500`, `color.petrol.600`, `color.petrol.700`
- `color.gold.500`, `color.gold.600`, `color.gold.700`
- `color.neutral.50`, `color.neutral.100`, `color.neutral.200`, ... `color.neutral.900`
- `color.success.500`, `color.warning.500`, `color.error.500` (full scales when needed)
- `space.0`, `space.1`, ... (mapping below)
- `radius.xs`, `radius.sm`, `radius.md`, `radius.lg`, `radius.xl`, `radius.pill`
- `font.size.xs`, `font.size.sm`, ... `font.size.5xl`

**Rules:**
- Primitives are **never** referenced directly from components in mature systems
- Only semantic tokens reference primitives
- Build the full scale even if you only need a few values now — completeness avoids one-offs later

**CompliHub-specific primitives (v1 anchored):**
- **Petrol scale** anchored on Petrol-500 `#004D40` (as shipped in `apps/vs1-demo/ui/src/index.css`, `--petrol-*`; Figma `primary/*`): `petrol.50 #EBF1F0`, `petrol.100 #D1DFDD`, `petrol.200 #A8C2BE`, `petrol.300 #7AA29C`, `petrol.400 #427B72`, `petrol.500 #004D40`, `petrol.600 #002E26`, `petrol.700 #00231D`, `petrol.800 #001612`, `petrol.900 #000B09`. Dark mode brand uses teal `#14A89A` (Figma `primary/accent-dark`).
- **Gold scale** anchored on Gold-500 `#D4AF37` (as shipped, `--gold-*`; Figma `accent/*`): `gold.50 #FDF8E6`, `gold.100 #FBEBBA`, `gold.200 #F8D882`, `gold.300 #F4C44A`, `gold.400 #E6A514`, `gold.500 #D4AF37`, `gold.600 #BCA033`, `gold.700 #96802A`, `gold.800 #6A5B1E`, `gold.900 #3D3411`. **Brand gold** (logo "360", gold text, brass edge): `#C5913B` (`--gold-brand`), small-text variant `#8C672A` (`--gold-brand-deep`).
- **Neutral scale** (as shipped, cool slate/gray — the v1 warm neutrals were never shipped): `neutral.50 #FAFAFA`, `neutral.100 #F4F4F5`, `neutral.200 #E5E7EB`, `neutral.300 #D1D5DA`, `neutral.400 #9CA3AF`, `neutral.500 #6B7280`, `neutral.600 #5F5B5B`, `neutral.700 #374151`, `neutral.800 #1F2937`, `neutral.900 #0F172A`, `neutral.950 #030712`.
- **Surface-Muted** `#BFD6D5` (v1 spec) is **not shipped**. Tinted surfaces use the "Gradient" `linear-gradient(165deg, #EAF3F1 0%, #DDECE8 55%, #E9E4D3 100%)` (CLAUDE.md) or `petrol.50`.
- **Status scales** — typically green (success `#3C8C7A`), amber (warning `#C59E38`), red (error `#B55353`). Build each as a 50–900 scale; the v1 anchor is the `-500` step.
- **Dark Mode primitives** (as shipped, slate): page/card `#1F2937` (`neutral.800`), deeper fills `#0F172A`, one step up `#2A3340`, text primary `#F5F6F8`, text secondary `#9AA7AD`, border `#374151`, `petrol.dark #14A89A` (teal, `primary/accent-dark`). (See `references/theming.md` for how these are wired into modes.)

### Layer 2 — Semantic tokens (the purpose layer)

Semantic tokens describe **role**, not appearance. This is the layer most components actually consume. When the brand changes color or theme switches between light/dark, only this layer needs updating — primitives stay the same, components stay the same.

**Naming**: `category.role.modifier.state`

Examples:
- `color.surface.background.default`
- `color.surface.layer.01`, `.02`, `.03` (Carbon-style elevation in flat UI)
- `color.surface.muted` (Wizard / Filter shells, alias to `surface.muted`)
- `color.text.primary`, `color.text.secondary`, `color.text.tertiary`, `color.text.disabled`
- `color.text.brand` (Petrol-bound headlines)
- `color.text.danger`, `color.text.success`, `color.text.warning`
- `color.border.default` → `neutral.200 #E5E7EB`
- `color.border.muted` → `neutral.100 #F4F4F5`
- `color.border.strong` → `neutral.300 #D1D5DA`
- `color.border.focus` → Ink `#1B2A41` / dark Parchment `#E9E4D3` (since 2026-11-28, was Petrol)
- `color.action.primary.background.default` → Ink-500 `#1B2A41` / dark Parchment-100 `#E9E4D3` (since 2026-11-28; Figma `color/action/primary`)
- `color.action.primary.background.hover` → Ink-600 / Parchment-200
- `color.action.primary.background.pressed` → Ink-700 / Parchment-300
- `color.action.edge` / `color.action.edge-glint` → Brass `#C5913B` / `#FFF1C9` (dark `#8C672A` / `#D9AE62`) — 3px bottom edge of the primary button
- `color.selected.default` / `.on` / `.subtle` → Ink / white / Ink 10 % (dark Parchment / Ink / Parchment 10 %) — every selected/active/checked state
- `color.action.primary.foreground.default` → `neutral.50` (white-ish)
- `color.action.danger.background.default` → `error.500` — destructive actions
- `color.feedback.success.background`, `.foreground`, `.border` — for status messages
- `color.brand.partnerBadge` → Gold-500 (token used only by the Verified-Partner badge, always together with its text label — see doctrine)
- `color.brand.partnerBadge.hover` → Gold-600
- `color.focus.ring` → Ink (dark Parchment) — since 2026-11-28, was Petrol-500

**Rules:**
- Always describe what the token is **for**, never what it **looks like**
- Avoid `light` / `dark` in the token name — that's what theming handles via Figma variable modes
- Mirror token sets across light and dark themes; same name, different primitive reference
- **Gold semantic tokens** live under `color.brand.*` (e.g. `color.brand.partnerBadge`), `color.text.accent*`, `color.border.accent`, `color.icon.accent` and `color.action.edge*` (brass edge only) — never under `color.feedback.*`, never as an action fill. Enforced in code by `lib/designSystem.guard.test.ts` (no gold on button surfaces).

### Layer 3 — Component tokens (the specific layer)

Component tokens are scoped to a single component. Use sparingly — only when a component has unique needs that shouldn't bleed into the global semantic layer.

**Naming**: `component.element.role.state`
- `button.primary.background.default`
- `button.primary.background.hover`
- `input.border.focus`
- `card.padding.default` → `space.6` (24px per Spacing Spec)
- `wizard.panel.padding.default` → `space.7` (32px)
- `partner.badge.background` → Gold-500
- `partner.card.border` → Gold-500 (Featured Partner cards, per Border Spec line 91)

**Rules:**
- Most components do **not** need their own component tokens — they consume semantic tokens directly
- Only introduce component tokens when the component genuinely needs a value that isn't shared with anything else
- Component tokens always reference semantic tokens (almost never primitives directly)

## Why three layers?

| Need to change... | Affects | Effort |
|-------------------|---------|--------|
| Petrol hex value | One primitive | Tiny |
| Light → dark theme | Semantic mappings only | Manageable |
| One component's spacing | One component token | Trivial |
| All "danger" usages globally | One semantic token | Surgical |

Without the layers, every change cascades unpredictably. With them, the system is repairable.

## Spacing scale — 8px base + 4px micro-unit

Compass uses an **8px base** spacing scale (with a 4px micro-unit for icon-level alignments), per the v1 Spacing Specification:

| Token | Value | Primary UI Usage |
|-------|-------|------------------|
| `space.0` | 0 | reset / no spacing |
| `space.1` | 4px | micro-adjustments — icon positioning, internal badge spacing |
| `space.2` | 8px | tight clusters, button vertical padding |
| `space.3` | 12px | compact component internal gaps |
| `space.4` | 16px | standard button horizontal padding, small gaps |
| `space.5` | 20px | list item spacing |
| `space.6` | 24px | **default Card padding**, Wizard step gaps |
| `space.7` | 32px | **default Panel padding**, sidebar gaps |
| `space.8` | 40px | large component spacing |
| `space.9` | 48px | subsection headers |
| `space.10` | 64px | section spacing (min) |
| `space.11` | 80px | transition areas |
| `space.12` | 96px | section spacing (max) |

Layout-application rules (from the v1 spec):
- **Button padding**: 8px vertical / 16px horizontal
- **Card padding**: 24px internal padding for all ResultCard variants
- **Panel padding**: 32px internal padding for Dashboard and Wizard shells
- **Wizard step gap**: 24px vertical between input steps
- **Section spacing**: 64–96px vertical margin between landing-page sections

Consider density modes: a "compact" mode could halve some semantic spacing tokens (`density.list.row.gap` → smaller value) while primitives stay constant. See `references/theming.md` for the density axis.

## Typography scale

> **Stand 2026-12-23:** Die Familien unten sind der v1-Stand. Ausgeliefert und in Figma gebunden sind seit 29.11.2026 **Young Serif** (`font-family/title`), **Inclusive Sans** (`font-family/copy`), **Inter** (`font-family/ui`) und **IBM Plex Mono** (`font-family/mono`); die Textstile heißen `display/*`, `heading/*`, `body/*`, `label/*`, `caption/*`, `ui/*`, `metric/*`. Maßgeblich ist die Figma-Datei, siehe `assets/c360-context.md`.

Per the v1 Typography Strategy: **IBM Plex Serif** for brand/headlines, **IBM Plex Sans** for UI/copy. Modular scale **1.25**.

**Font families:**
- `font.family.brand` — IBM Plex Serif (Display, H1, H2, H3)
- `font.family.ui` — IBM Plex Sans (body, UI, captions, table content)

**Sizes** (token name → desktop value, mobile value, role):
- `font.size.caption` — 12px / 12px — captions, letter-spacing 0.04em
- `font.size.xs` — 13px — small UI on mobile
- `font.size.sm` — 14px — small UI desktop, table cell, numeric data
- `font.size.base` — 16px — body desktop/tablet (15px mobile)
- `font.size.lg` — 18px — H3 mobile
- `font.size.xl` — 20px — H3 desktop/tablet
- `font.size.2xl` — 22px — H2 mobile
- `font.size.3xl` — 28px — H2 desktop / H1 mobile
- `font.size.4xl` — 36px — H1 desktop / Display mobile
- `font.size.5xl` — 56px — Display desktop

**Line heights:**
- `line.height.tight` — 1.2 (headlines, UI)
- `line.height.normal` — 1.4 (UI elements)
- `line.height.relaxed` — 1.6 (body — German benefits from this)
- `line.height.display` — 1.15 (Display only)

**Font weights:** `font.weight.regular` (400), `medium` (500), `semibold` (600), `bold` (700).

**Numeric:** Tabular Numbers enabled for `font.feature.tabular` — applied wherever compliance data appears (VAT thresholds, fees, jurisdiction codes, table cells).

**Text styles in Figma** (combine the above into named roles — components reference text styles, not raw font tokens):
- `Display/XL` — 56/44/36 (desktop/tablet/mobile), Plex Serif, line-height 1.15
- `Heading/H1`, `Heading/H2`, `Heading/H3` — Plex Serif, line-height 1.2
- `Body/Default` — 16px Plex Sans, line-height 1.6
- `Body/Default/Emphasis` — 16px Plex Sans 600, line-height 1.6
- `Body/Small` — 14px Plex Sans, line-height 1.4
- `Caption` — 12px Plex Sans, line-height 1.2, letter-spacing 0.04em
- `Data/Cell` — 14px Plex Sans, tabular nums, line-height 1.2
- `Data/Header` — 13px Plex Sans 600, tabular nums, line-height 1.2

## Radius scale (per v1 Border Spec)

| Token | Value | Use |
|-------|-------|-----|
| `radius.xs` | 2px | micro-elements / indicators |
| `radius.sm` | 4px | tooltips / small tags |
| `radius.md` | 8px | **inputs, buttons** (core action elements) |
| `radius.lg` | 12px | **cards, modals, wizard panels** |
| `radius.xl` | 16px | large dashboard modules |
| `radius.pill` | 999px | **badges** (Verified Partner, Status, VAT-Verified) |

CompliHub's brand is restrained — `radius.md` is the default for actions, `radius.lg` for containers. `radius.xl` is reserved for prominent dashboard modules. Avoid `radius.xl` as a general-purpose default.

## Border tokens (per v1 Border Spec)

**Widths:**
- `border.thin` — 1px (cards, tables, inputs — default)
- `border.medium` — 2px (focus states, hover effects on interactive cards)
- `border.thick` — 3px (heavy structural dividers, rare)

**Semantic border colors:**
- `color.border.default` → `neutral.200 #E5E7EB`
- `color.border.muted` → `neutral.100 #F4F4F5`
- `color.border.strong` → `neutral.300 #D1D5DA`
- `color.border.focus` → Ink `#1B2A41` / dark Parchment `#E9E4D3` (since 2026-11-28)

## Effect / Elevation tokens (per v1 Elevation Spec)

CompliHub uses a **"Flat-Plus"** approach — most surfaces stay flat with layer-token hierarchy, shadows are reserved for true overlays.

| Token | Value | Use |
|-------|-------|-----|
| `shadow.sm` | `0 1px 3px 0 rgba(15,23,42,0.06)` | standard Result Cards, inputs |
| `shadow.md` | `0 4px 6px -1px rgba(15,23,42,0.08)` | hovered cards, sidebar panels |
| `shadow.lg` | `0 10px 15px -3px rgba(15,23,42,0.10)` | **Compliance Wizard shell**, modals |
| `shadow.xl` | `0 20px 25px -5px rgba(15,23,42,0.12), 0 8px 10px -5px rgba(15,23,42,0.06)` | rare — high-overlay use |
| `shadow.inner` | `inset 0 2px 4px 0 rgba(15,23,42,0.08)` | search fields, active progress bars |
| `shadow.focus` | `0 0 0 3px rgba(27,42,65,0.2)` | Ink focus halo (was Petrol until 2026-11-28) (paired with `border.medium` + `color.border.focus`) |

**Dark Mode rule:** shadows are replaced by **Elevation Borders** (1px lighter strokes) — the Elevation Spec is explicit that light-source-shadows do not work in dark environments. See `references/theming.md`.

## How to actually build this in Figma

When implementing in the C360 Design System file (`a4BeKbsBGoHkcudhKXUJTl`):

1. **Variable collections**: Create separate collections for each layer (`01 — Primitives`, `02 — Semantic`, `03 — Component`)
2. **Modes within Semantic**: Use Figma variable modes for theming (`Light`, `Dark`, `High Contrast`) — only the Semantic collection has modes; primitives stay single-mode
3. **Aliasing**: Semantic variables alias primitive variables (`color.text.primary` → `neutral.900` in light mode, `neutral.50` in dark)
4. **Hide primitives** from team members in production — only semantic tokens are surfaced for component building
5. **Number-prefix the collections** (`01`, `02`, `03`) so they sort logically in Figma's UI

The `figma-generate-library` skill knows how to execute these via the Plugin API. This skill provides the *what* and *why*; that one provides the *how*.

## Tailwind / CSS-variable bridge

`apps/vs1-demo/ui/components.json` declares `cssVariables: true`. This means semantic tokens land in `apps/vs1-demo/ui/src/index.css` as CSS variables, then map into `tailwind.config.js`. Compass should ensure Figma semantic tokens and CSS-variable names are 1:1 — that is the bridge that lets `figma-code-connect` map components without translation drift.

Concretely:
- Figma semantic token `color.action.primary.background.default` ↔ CSS variable `--color-action-primary-background-default` ↔ Tailwind utility `bg-action-primary` (or similar — defined in `tailwind.config.js`)

## Token health checks

Periodically (or when asked) verify:

- No component references primitives directly (only semantic tokens)
- Every semantic token is used somewhere (unused tokens get pruned)
- Every theme mode covers every semantic token (no missing dark-mode mappings)
- No hex codes anywhere in components (audit catches drift)
- Gold never appears in `color.feedback.*` or as a fill in `color.action.*`; the only action token with Gold is `color.action.edge*`
