#!/usr/bin/env node
// Builds the CompliHub360 Handbook: chapters/*.md → CompliHub360-Handbook.html
// One self-contained file (fonts, logo, screenshots embedded), no dependencies.
// Run from the repo root: node docs/handbook/build.mjs   (or: npm run handbook:build)

import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { DIAGRAMS } from './diagrams.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const OUT = path.join(HERE, 'CompliHub360-Handbook.html');

const PARTS = {
  intro: { label: 'Start here', title: 'Start here', lead: 'What this handbook is and how to use it.' },
  A: { label: 'Part A', title: 'Understand', lead: 'What CompliHub360 is, why it exists and how to present it.' },
  B: { label: 'Part B', title: 'Explain', lead: 'How it works, in plain words, for technical questions.' },
  C: { label: 'Part C', title: 'Take over', lead: 'How to develop CompliHub360 further together with an AI.' },
};

// ─── helpers ────────────────────────────────────────────────────────────────
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const slug = (s) => String(s).toLowerCase().replace(/<[^>]+>/g, '').replace(/&[a-z]+;/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48);
const b64 = (file) => fs.readFileSync(file).toString('base64');
const mime = (f) => ({ '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' })[path.extname(f).toLowerCase()];
const dataUri = (file) => `data:${mime(file)};base64,${b64(file)}`;

function frontmatter(src) {
  const m = src.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!m) return [{}, src];
  const meta = {};
  for (const line of m[1].split('\n')) {
    const i = line.indexOf(':');
    if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim().replace(/^"(.*)"$/, '$1');
  }
  return [meta, src.slice(m[0].length)];
}

// ─── inline markdown ────────────────────────────────────────────────────────
function inline(text) {
  const codes = [];
  let s = text.replace(/`([^`]+)`/g, (_, c) => { codes.push(c); return `\u0000${codes.length - 1}\u0000`; });
  s = esc(s);
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, u) => {
    const ext = /^https?:/.test(u);
    const href = u.startsWith('#') ? u : u;
    return `<a href="${href}"${ext ? ' target="_blank" rel="noopener"' : ''}>${t}</a>`;
  });
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(^|[\s(])\*([^*\s][^*]*?)\*(?=[\s).,;:!?]|$)/g, '$1<em>$2</em>');
  s = s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${esc(codes[+i])}</code>`);
  return s;
}

// ─── block markdown ─────────────────────────────────────────────────────────
function render(md, ctx) {
  const lines = md.replace(/\r/g, '').split('\n');
  const out = [];
  let i = 0;
  const isBlank = (l) => !l || !l.trim();

  while (i < lines.length) {
    const line = lines[i];
    if (isBlank(line)) { i++; continue; }

    // fenced code
    let m = line.match(/^```(\w*)/);
    if (m) {
      const buf = []; i++;
      while (i < lines.length && !lines[i].startsWith('```')) buf.push(lines[i++]);
      i++;
      out.push(`<div class="code"><button class="copy" type="button" data-copy>Copy</button><pre><code>${esc(buf.join('\n'))}</code></pre></div>`);
      continue;
    }

    // custom blocks  :::type args
    m = line.match(/^:::(\w+)\s*(.*)$/);
    if (m) {
      const [, type, arg] = m; const buf = []; i++;
      while (i < lines.length && lines[i].trim() !== ':::') buf.push(lines[i++]);
      i++;
      out.push(block(type, arg.trim(), buf.join('\n'), ctx));
      continue;
    }

    // heading
    m = line.match(/^(#{2,4})\s+(.*)$/);
    if (m) {
      const lvl = m[1].length; const txt = m[2];
      const id = `${ctx.id}-${slug(txt)}`;
      if (lvl === 2) ctx.toc.push({ id, txt });
      out.push(`<h${lvl} id="${id}">${inline(txt)}</h${lvl}>`);
      i++; continue;
    }

    // hr
    if (/^---+$/.test(line.trim())) { out.push('<hr>'); i++; continue; }

    // image as figure
    m = line.match(/^!\[([^\]]*)\]\(([^)]+)\)\s*$/);
    if (m) {
      const file = path.join(HERE, m[2]);
      const wide = /mobile/.test(m[2]) ? ' narrow' : '';
      out.push(`<figure class="shot${wide}"><img src="${dataUri(file)}" alt="${esc(m[1])}" loading="lazy"><figcaption>${inline(m[1])}</figcaption></figure>`);
      i++; continue;
    }

    // raw html block
    if (line.trim().startsWith('<')) {
      const buf = [];
      while (i < lines.length && !isBlank(lines[i])) buf.push(lines[i++]);
      out.push(buf.join('\n'));
      continue;
    }

    // table
    if (line.trim().startsWith('|') && lines[i + 1] && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1])) {
      const row = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      const head = row(line); i += 2;
      const body = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) body.push(row(lines[i++]));
      const cls = head.length > 3 ? 'stack' : '';
      out.push(`<div class="table"><table class="${cls}"><thead><tr>${head.map((h) => `<th>${inline(h)}</th>`).join('')}</tr></thead><tbody>${body.map((r) => `<tr>${r.map((c, k) => `<td data-l="${esc(head[k] || '')}">${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
      continue;
    }

    // blockquote
    if (line.startsWith('>')) {
      const buf = [];
      while (i < lines.length && lines[i].startsWith('>')) buf.push(lines[i++].replace(/^>\s?/, ''));
      out.push(`<blockquote>${render(buf.join('\n'), ctx)}</blockquote>`);
      continue;
    }

    // lists (one nesting level)
    m = line.match(/^(\s*)([-*]|\d+\.)\s+/);
    if (m) {
      const ordered = /\d/.test(m[2]);
      const items = [];
      while (i < lines.length) {
        const l = lines[i];
        const mm = l.match(/^(\s*)([-*]|\d+\.)\s+(.*)$/);
        if (mm && mm[1].length < 2) { items.push({ text: mm[3], sub: [] }); i++; continue; }
        if (mm && mm[1].length >= 2 && items.length) { items[items.length - 1].sub.push(mm[3]); i++; continue; }
        if (!isBlank(l) && /^\s{2,}\S/.test(l) && items.length) { items[items.length - 1].text += ' ' + l.trim(); i++; continue; }
        break;
      }
      const tag = ordered ? 'ol' : 'ul';
      const cb = (t) => (/^\[[ x]\] /.test(t) ? `<span class="cb${t[1] === 'x' ? ' on' : ''}" aria-hidden="true"></span>${inline(t.slice(4))}` : inline(t));
      out.push(`<${tag}${items.some((it) => /^\[[ x]\] /.test(it.text)) ? ' class="check"' : ''}>${items.map((it) => `<li>${cb(it.text)}${it.sub.length ? `<ul>${it.sub.map((s) => `<li>${inline(s)}</li>`).join('')}</ul>` : ''}</li>`).join('')}</${tag}>`);
      continue;
    }

    // paragraph
    const buf = [];
    while (i < lines.length && !isBlank(lines[i]) && !/^(#{2,4}\s|```|:::|>|\||!\[|<|\s*([-*]|\d+\.)\s)/.test(lines[i])) buf.push(lines[i++]);
    if (!buf.length) { buf.push(lines[i++]); }
    out.push(`<p>${inline(buf.join(' '))}</p>`);
  }
  return out.join('\n');
}

const ICONS = {
  note: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/></svg>',
  tip: '<svg viewBox="0 0 24 24"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0 0 12 3z"/></svg>',
  rule: '<svg viewBox="0 0 24 24"><path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/><path d="M9 12l2 2 4-4"/></svg>',
  warn: '<svg viewBox="0 0 24 24"><path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17v.5"/></svg>',
  say: '<svg viewBox="0 0 24 24"><path d="M4 5h16v11H9l-5 4z"/></svg>',
};

function block(type, arg, body, ctx) {
  switch (type) {
    case 'callout': {
      const [kind, ...rest] = arg.split(' ');
      const title = rest.join(' ');
      return `<aside class="callout ${kind}"><span class="ico">${ICONS[kind] || ICONS.note}</span><div>${title ? `<p class="ct">${inline(title)}</p>` : ''}${render(body, ctx)}</div></aside>`;
    }
    case 'say':
      return `<aside class="say"><p class="ct">${inline(arg || 'Say it like this')}</p>${render(body, ctx)}</aside>`;
    case 'prompt':
      return `<div class="prompt"><div class="ph"><span>${inline(arg || 'Prompt for your AI')}</span><button class="copy" type="button" data-copy>Copy prompt</button></div><pre>${esc(body.trim())}</pre></div>`;
    case 'facts': {
      const rows = body.split('\n').filter((l) => l.trim()).map((l) => l.split('|').map((s) => s.trim()));
      return `<div class="facts">${rows.map(([v, l]) => `<div><b>${inline(v)}</b><span>${inline(l || '')}</span></div>`).join('')}</div>`;
    }
    case 'steps': {
      const rows = body.split('\n').filter((l) => l.trim()).map((l) => l.replace(/^\d+\.\s*|^-\s*/, '').split('|').map((s) => s.trim()));
      return `<ol class="steps">${rows.map(([t, d], k) => `<li><span class="n">${k + 1}</span><div><b>${inline(t)}</b>${d ? `<span>${inline(d)}</span>` : ''}</div></li>`).join('')}</ol>`;
    }
    case 'quiz': {
      const qs = []; let cur = null;
      for (const l of body.split('\n')) {
        if (l.startsWith('Q:')) { cur = { q: l.slice(2).trim(), a: '' }; qs.push(cur); }
        else if (l.startsWith('A:') && cur) cur.a = l.slice(2).trim();
        else if (cur && l.trim()) cur.a += ' ' + l.trim();
      }
      return `<section class="quiz"><h2 id="${ctx.id}-check">Check yourself</h2>${qs.map((x) => `<details><summary>${inline(x.q)}</summary><p>${inline(x.a)}</p></details>`).join('')}</section>`;
    }
    case 'diagram': {
      const d = DIAGRAMS[arg];
      if (!d) throw new Error(`Unknown diagram "${arg}" in ${ctx.id}`);
      return `<figure class="diagram" aria-label="${esc(d.label)}">${d.html}<figcaption>${inline(d.label)}</figcaption></figure>`;
    }
    default:
      throw new Error(`Unknown block :::${type} in ${ctx.id}`);
  }
}

// Markdown export: every custom block becomes plain Markdown an AI or editor can read.
function exportMd(meta, body) {
  const lines = body.split('\n'); const out = [];
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^:::(\w+)\s*(.*)$/);
    if (!m) { out.push(lines[i]); continue; }
    const [, type, arg] = m; const buf = [];
    i++;
    while (i < lines.length && lines[i].trim() !== ':::') buf.push(lines[i++]);
    const t = buf.join('\n').trim();
    const rows = buf.filter((l) => l.trim());
    if (type === 'diagram') out.push(`**Diagram: ${DIAGRAMS[arg]?.label || arg}**`, '', '```', t, '```');
    else if (type === 'prompt') out.push(`**${arg || 'Prompt for your AI'}**`, '', '```text', t, '```');
    else if (type === 'callout' || type === 'say') {
      const title = type === 'say' ? (arg || 'Say it like this') : arg.split(' ').slice(1).join(' ');
      if (title) out.push(`> **${title}**`, '>');
      out.push(...buf.map((l) => (l.trim() ? `> ${l}` : '>')));
    } else if (type === 'facts') out.push(...rows.map((l) => { const [v, x] = l.split('|').map((s) => s.trim()); return `- **${v}**: ${x || ''}`; }));
    else if (type === 'steps') out.push(...rows.map((l, k) => { const [a, b] = l.replace(/^\d+\.\s*|^-\s*/, '').split('|').map((s) => s.trim()); return `${k + 1}. **${a}**${b ? `: ${b}` : ''}`; }));
    else if (type === 'quiz') {
      out.push('## Check yourself', '');
      for (const l of rows) {
        if (l.startsWith('Q:')) out.push(`- **${l.slice(2).trim()}**`);
        else if (l.startsWith('A:')) out.push(`  Answer: ${l.slice(2).trim()}`);
        else out.push(`  ${l.trim()}`);
      }
    }
  }
  return `# ${meta.title}\n\n${meta.lead ? `*${meta.lead}*\n\n` : ''}${out.join('\n').replace(/\n{3,}/g, '\n\n').trim()}\n`;
}

// ─── load chapters ──────────────────────────────────────────────────────────
const files = fs.readdirSync(path.join(HERE, 'chapters')).filter((f) => f.endsWith('.md')).sort();
const chapters = files.map((f) => {
  const src = fs.readFileSync(path.join(HERE, 'chapters', f), 'utf8');
  const [meta, body] = frontmatter(src);
  if (!meta.id || !meta.title || !meta.part) throw new Error(`${f}: frontmatter needs id, title, part`);
  const ctx = { id: meta.id, toc: [] };
  const html = render(body, ctx);
  const words = body.split(/\s+/).length;
  return { ...meta, file: f, html, toc: ctx.toc, minutes: Math.max(2, Math.round(words / 200)), md: exportMd(meta, body) };
});
const ids = new Set();
for (const c of chapters) { if (ids.has(c.id)) throw new Error(`duplicate id ${c.id}`); ids.add(c.id); }

let commit = 'unknown';
try { commit = execSync('git rev-parse --short HEAD', { cwd: ROOT }).toString().trim(); } catch { /* not a git checkout */ }
const built = new Date();
const builtStr = built.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

// ─── assets ─────────────────────────────────────────────────────────────────
const nm = (p) => path.join(ROOT, 'node_modules', p);
const FONTS = [
  ['Young Serif', nm('@fontsource/young-serif/files/young-serif-latin-400-normal.woff2'), '400'],
  ['Inclusive Sans', nm('@fontsource-variable/inclusive-sans/files/inclusive-sans-latin-wght-normal.woff2'), '300 700'],
  ['Inter', nm('@fontsource-variable/inter/files/inter-latin-wght-normal.woff2'), '100 900'],
  ['IBM Plex Mono', nm('@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2'), '400'],
];
const fontCss = FONTS.filter(([, f]) => fs.existsSync(f)).map(([fam, f, w]) => `@font-face{font-family:'${fam}';src:url(${dataUri(f)}) format('woff2');font-weight:${w};font-style:normal;font-display:swap}`).join('\n');
if (!fontCss.includes('Young Serif')) console.warn('! brand fonts not found in node_modules — run npm ci first; falling back to system fonts');
const logoLight = fs.readFileSync(path.join(HERE, 'assets/logo-light.svg'), 'utf8');
const logoPetrol = fs.readFileSync(path.join(HERE, 'assets/logo-petrol.svg'), 'utf8');
const logoClaim = fs.readFileSync(path.join(HERE, 'assets/logo-light-claim.svg'), 'utf8');
const logoClaimPetrol = fs.readFileSync(path.join(HERE, 'assets/logo-petrol-claim.svg'), 'utf8');
const css = fs.readFileSync(path.join(HERE, 'template/handbook.css'), 'utf8');
const js = fs.readFileSync(path.join(HERE, 'template/handbook.js'), 'utf8');

// ─── navigation ─────────────────────────────────────────────────────────────
const byPart = Object.keys(PARTS).map((k) => ({ key: k, ...PARTS[k], chapters: chapters.filter((c) => c.part === k) }));
const nav = byPart.map((p) => `<div class="np"><p class="npl">${p.key === 'intro' ? '' : `<span>${p.label}</span>`}${p.title}</p><ol>${p.chapters.map((c) => `<li><a href="#${c.id}" data-ch="${c.id}"><span class="tick" aria-hidden="true"></span>${esc(c.title)}</a></li>`).join('')}</ol></div>`).join('');

const order = chapters.map((c) => c.id);
const sections = chapters.map((c, k) => {
  const prev = chapters[k - 1]; const next = chapters[k + 1]; const part = PARTS[c.part];
  const toc = c.toc.length > 2 ? `<nav class="otp" aria-label="In this chapter"><p>In this chapter</p><ol>${c.toc.map((t) => `<li><a href="#${t.id}">${t.txt}</a></li>`).join('')}</ol></nav>` : '';
  return `<section class="chapter" id="${c.id}" data-part="${c.part}" hidden>
<header class="chead"><p class="eyebrow">${part.label === part.title ? part.title : `${part.label} · ${part.title}`}</p><h1>${esc(c.title)}</h1>${c.lead ? `<p class="lead">${inline(c.lead)}</p>` : ''}<p class="meta">${c.minutes} min read</p></header>
${toc}
<div class="body">${c.html}</div>
<footer class="cfoot"><button type="button" class="btn ghost markread" data-read="${c.id}">Mark as read</button>
<div class="pn">${prev ? `<a href="#${prev.id}" class="prev"><span>Previous</span>${esc(prev.title)}</a>` : '<span></span>'}${next ? `<a href="#${next.id}" class="next"><span>Next</span>${esc(next.title)}</a>` : '<a href="#start" class="next"><span>Done</span>Back to the cover</a>'}</div></footer>
</section>`;
}).join('\n');

const partCards = byPart.filter((p) => p.key !== 'intro').map((p) => `<a class="pcard" href="#${p.chapters[0]?.id}" data-part-card="${p.key}"><span class="pl">${p.label}</span><b>${p.title}</b><span class="pd">${p.lead}</span><span class="pc">${p.chapters.length} chapters · <span class="prog" data-prog="${p.key}">0 read</span></span></a>`).join('');

const mdAll = `# The CompliHub360 Handbook\n\n*Status: ${builtStr} · built from commit ${commit}*\n\n` + byPart.map((p) => `\n\n---\n\n# ${p.key === 'intro' ? p.title : `${p.label} — ${p.title}`}\n\n` + p.chapters.map((c) => c.md.replace(/^# /, '## ').replace(/\n## /g, '\n### ').replace(/\n### (?!Check)/g, '\n#### ')).join('\n\n')).join('');
const payload = { order, built: builtStr, commit, chapters: Object.fromEntries(chapters.map((c) => [c.id, { title: c.title, part: c.part, md: c.md }])), all: mdAll };

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>CompliHub360 Handbook</title>
<meta name="claude:search" content="The CompliHub360 Handbook: a clickable learning and handover guide that explains the compliance platform CompliHub360 in plain English. Readers move through three parts (understand, explain, take over) with chapters, diagrams, real screenshots, self-tests and ready-made AI prompts, and can export chapters as PDF or Markdown. Styled in the CompliHub360 brand: petrol, ink and gold with golden lines.">
<style>
${fontCss}
${css}
</style>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="top">
  <button class="menu" type="button" aria-label="Open chapters" aria-expanded="false"><svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>
  <a class="brand" href="#start" aria-label="Handbook cover"><span class="lg l">${logoLight}</span><span class="lg d">${logoPetrol}</span><span class="hb">Handbook</span></a>
  <div class="search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg><input id="q" type="search" placeholder="Search the handbook" autocomplete="off" aria-label="Search the handbook"><div class="results" id="results" hidden></div></div>
  <div class="exp"><button class="btn" id="expBtn" type="button" aria-haspopup="true" aria-expanded="false">Export</button>
    <div class="menu-pop" id="expMenu" hidden>
      <p class="mh">PDF</p>
      <button type="button" data-exp="pdf-all" class="pdf">Whole handbook as PDF</button>
      <button type="button" data-exp="pdf-one" class="pdf one">This chapter as PDF</button>
      <p class="pdf-note" hidden>PDF export opens your browser's print dialog. In this preview it is blocked: download the HTML file, open it in your browser and export from there.</p>
      <p class="mh">Markdown</p>
      <button type="button" data-exp="md-all">Whole handbook as Markdown</button>
      <button type="button" data-exp="md-one" class="one">This chapter as Markdown</button>
      <button type="button" data-exp="md-copy" class="one">Copy this chapter for an AI chat</button>
      <p class="mh">File</p>
      <button type="button" data-exp="html">Download this handbook (HTML)</button>
    </div>
  </div>
</header>
<div class="shell">
<aside class="side" id="side"><nav aria-label="Chapters">${nav}</nav><p class="build">Status ${builtStr}<br>Commit <code>${commit}</code></p></aside>
<main id="main">
<section class="cover" id="start">
  <div class="hero">
    <div class="ht">
      <p class="eyebrow">Learning material and handover</p>
      <h1>The CompliHub360 Handbook</h1>
      <p class="lead">Everything you need to understand the platform, present it to an IT-minded audience, answer technical questions in plain words, and carry the development forward with an AI at your side.</p>
      <div class="cta"><a class="btn" href="#${chapters[0].id}">Start reading</a><a class="btn ghost" href="#${(chapters.find((c) => c.part === 'C') || chapters[0]).id}">Jump to the handover</a></div>
      <p class="meta">Status ${builtStr} · ${chapters.length} chapters · about ${Math.round(chapters.reduce((a, c) => a + c.minutes, 0) / 10) * 10} minutes of reading</p>
    </div>
    <div class="hv" aria-hidden="true">${DIAGRAMS.cover.html}</div>
  </div>
  <div class="parts">${partCards}</div>
  <div class="paths">
    <h2>Three ways through this handbook</h2>
    <div class="pgrid">
      <div><b>You present the product</b><p>Read Part A. Chapter “Presenting CompliHub360” gives you a talk track and a demo script. About one hour.</p></div>
      <div><b>You face technical questions</b><p>Read Part B, then keep “Questions from the audience” open during the talk. About one and a half hours.</p></div>
      <div><b>You take over the development</b><p>Read everything, in order. Part C ends with the brief you hand to a new AI. Plan an afternoon, then practise with a small change.</p></div>
    </div>
  </div>
  <div class="logo-foot"><span class="lg l">${logoClaim}</span><span class="lg d">${logoClaimPetrol}</span></div>
</section>
${sections}
</main>
</div>
<div class="toast" id="toast" role="status" aria-live="polite"></div>
<script type="application/json" id="hb-data">${JSON.stringify(payload).replace(/</g, '\\u003c')}</script>
<script>
${js}
</script>
</body>
</html>
`;

fs.writeFileSync(OUT, html);
console.log(`✓ ${path.relative(ROOT, OUT)} — ${chapters.length} chapters, ${(html.length / 1024).toFixed(0)} KB`);
