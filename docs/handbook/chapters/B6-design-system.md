---
id: b6-design-system
title: Design system Compass
part: B
lead: The look of trust: colours, type, golden lines and where each rule lives.
---

## What a design system is

A design system is the shared kit of a product's look: colours, type, spacing, buttons, cards, and the rules for using them. CompliHub360's is called **Compass**. Its source of truth is a Figma file, and the shipped values live in the code.

| Where | What |
|---|---|
| Figma "C360 – Design System" | Components, foundations and variables (light and dark) |
| Figma "CompliHub-360" | The screens, copied from the live product, desktop and mobile |
| `apps/vs1-demo/ui/src/index.css` | The shipped values, the truth in code |
| `tokens.json` | A checked export. CI fails if it drifts from the CSS. |

## The colours

| Role | Colour | Rule |
|---|---|---|
| Petrol | `#004D40` | Brand anchor, headings, links |
| Ink | `#1B2A41` | Main buttons, with a thin brass edge |
| Gold | `#D4AF37` | Accent, lines and borders only. Never a fill, never a status colour |
| Brand gold | `#C5913B` | The "360" in the logo |
| Gold text | `#8C672A` | Small gold text, for contrast |
| Parchment | `#E9E4D3` | The warm end of the gradient |

**The Gradient.** When the team says "the gradient", it means exactly one thing: a soft run from petrol tint to gold tint, `linear-gradient(165deg, #EAF3F1 0%, #DDECE8 55%, #E9E4D3 100%)`. It sits under showcase panels and is the anchor for every tinted surface. No variants.

## The type

- **Young Serif** for large titles only, from 32 pixels up.
- **Inclusive Sans** for text and smaller titles.
- **Inter** for the interface: buttons, navigation, numbers.
- **IBM Plex Mono** for technical values: reference IDs, invoice numbers.

All fonts are bundled with the app. The product never loads fonts from Google, and the end-to-end tests block outside hosts.

## Golden lines

Thin gold curves with travelling points of light that meet in one place. They are the leading brand element: in the homepage hero, in motion graphics, and on the cover of this handbook. They stand for many paths leading to one clear answer.

## Rules that are easy to break

- **One FAQ component.** Every FAQ on the site uses the shared list from the homepage. No parallel versions.
- **Gold is an accent.** It never fills a button or signals a status.
- **The spacing scale is custom.** Some sizes differ from the usual defaults, so an AI must not assume standard values.
- **After a colour change** the token export must be refreshed, or CI fails.
- **Product copy addresses users formally** in German ("Sie"), uses no gender-neutral language forms, and US spelling in English.

## The look of this handbook

This handbook uses the same tokens, fonts and golden lines, so it can be shown next to the product without looking like a different company.

:::quiz
Q: What does "the gradient" mean in this project?
A: Exactly one colour run, from petrol tint to gold tint, used under showcase panels. No variants.
Q: Can gold be used as a button colour?
A: No. Gold is an accent for lines and borders only. Main buttons are ink with a brass edge.
Q: Where does the truth about colours live in the code?
A: In `index.css`. `tokens.json` is a checked export of it.
:::
