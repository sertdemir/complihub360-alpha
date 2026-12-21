# The CompliHub360 Handbook

Learning material and handover guide for CompliHub360, written in plain English for a reader who is not a developer. Three parts: **A · Understand** (present the product), **B · Explain** (technical questions in plain words), **C · Take over** (develop further with an AI).

## Files

| Path | Content |
|---|---|
| `CompliHub360-Handbook.html` | **The deliverable.** One self-contained, clickable file in the brand look (fonts, logo, screenshots embedded). Open it in any browser. Export menu: PDF (via print), Markdown, HTML |
| `chapters/*.md` | The source. One file per chapter, sorted by file name |
| `diagrams.mjs` | The diagrams, drawn in HTML/SVG |
| `template/` | Stylesheet and script of the HTML file |
| `assets/` | Screenshots (taken from the mock app, invented demo data only) and logos |
| `build.mjs` | Builds the HTML file. No dependencies beyond the repo's fonts |

## Build

```bash
npm run handbook:build
```

Needs `npm ci` once, so the brand fonts are in `node_modules`.

## Writing a chapter

Frontmatter: `id`, `title`, `part` (`intro`, `A`, `B` or `C`) and an optional `lead`. Besides normal Markdown (headings, lists, tables, code, images, `- [ ]` checklists) there are blocks:

```text
:::callout note|tip|rule|warn Title   … :::   highlighted box
:::say Title                          … :::   a sentence to say in a presentation
:::prompt Title                       … :::   copyable AI prompt
:::facts                              value | label per line
:::steps                              title | description per line
:::quiz                               Q: … / A: … pairs, rendered as "Check yourself"
:::diagram key                        text fallback for the Markdown export
```

## Rules

- The handbook describes the code as it is. Mark what is built, test only, planned or legacy.
- No personal names, no credentials, no customer data. Account names only, never keys.
- Content that touches copy, matching, money or AI behaviour follows the DNA (`.knowledge/memory/nodes/KN-BRAND-001-complihub360-dna.md`).
- Update the chapter when the product changes, then rebuild. Chapter C9 (the AI handover brief) in particular must stay true.
