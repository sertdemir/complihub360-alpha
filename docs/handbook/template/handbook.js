{
  const D = JSON.parse(document.getElementById('hb-data').textContent);
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const cover = $('#start');
  const chapters = $$('.chapter');
  const inFrame = (() => { try { return window.self !== window.top; } catch { return true; } })();
  let current = null;

  // ── storage (optional: the page works without it) ──
  const KEY = 'c360-handbook-read';
  const store = {
    get() { try { return new Set(JSON.parse(localStorage.getItem(KEY) || '[]')); } catch { return new Set(); } },
    set(s) { try { localStorage.setItem(KEY, JSON.stringify([...s])); } catch { /* private mode */ } },
  };

  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('on');
    clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2600);
  }

  // ── reading progress ──
  function paintProgress() {
    const read = store.get();
    $$('.np a').forEach((a) => a.classList.toggle('done', read.has(a.dataset.ch)));
    $$('.markread').forEach((b) => { const on = read.has(b.dataset.read); b.classList.toggle('on', on); b.textContent = on ? 'Read ✓' : 'Mark as read'; });
    $$('[data-prog]').forEach((el) => {
      const ids = D.order.filter((id) => D.chapters[id].part === el.dataset.prog);
      el.textContent = `${ids.filter((id) => read.has(id)).length} of ${ids.length} read`;
    });
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('.markread'); if (!b) return;
    const read = store.get(); const id = b.dataset.read;
    read.has(id) ? read.delete(id) : read.add(id); store.set(read); paintProgress();
  });

  // ── routing on plain #hash ──
  function show(hash, scroll = true) {
    const raw = (hash || '').replace(/^#/, '');
    let target = raw && document.getElementById(raw);
    let ch = target && (target.classList.contains('chapter') ? target : target.closest('.chapter'));
    if (!target || raw === 'start' || (!ch && target !== cover)) { ch = null; target = cover; }
    chapters.forEach((c) => { c.hidden = c !== ch; });
    cover.hidden = !!ch;
    current = ch ? ch.id : null;
    $$('.np a').forEach((a) => a.classList.toggle('on', a.dataset.ch === current));
    $$('.menu-pop .one').forEach((b) => { b.disabled = !current; });
    document.body.classList.remove('nav-open'); $('.menu').setAttribute('aria-expanded', 'false');
    document.title = ch ? `${D.chapters[current].title} — CompliHub360 Handbook` : 'CompliHub360 Handbook';
    if (!scroll) return;
    if (target === ch || target === cover) window.scrollTo({ top: 0 });
    else { target.scrollIntoView({ block: 'start' }); target.classList.add('flash'); setTimeout(() => target.classList.remove('flash'), 1700); }
  }
  addEventListener('hashchange', () => show(location.hash));

  // ── mobile navigation ──
  $('.menu').addEventListener('click', () => {
    const open = document.body.classList.toggle('nav-open');
    $('.menu').setAttribute('aria-expanded', String(open));
  });

  // ── search ──
  const index = [];
  chapters.forEach((c) => {
    let head = { id: c.id, txt: D.chapters[c.id].title };
    $$('.body h2, .body h3, .body p, .body li, .body td, .body summary, .body pre', c).forEach((el) => {
      if (/^H[23]$/.test(el.tagName)) head = { id: el.id || c.id, txt: el.textContent };
      index.push({ ch: c.id, head, text: el.textContent.replace(/\s+/g, ' ').trim() });
    });
  });
  const q = $('#q'); const res = $('#results');
  const escH = (s) => s.replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m]);
  function search(term) {
    term = term.trim().toLowerCase();
    if (term.length < 2) { res.hidden = true; return; }
    const seen = new Set(); const hits = [];
    for (const r of index) {
      const at = r.text.toLowerCase().indexOf(term);
      if (at < 0) continue;
      const key = r.head.id; if (seen.has(key)) continue; seen.add(key);
      const s = Math.max(0, at - 50);
      const snip = (s ? '…' : '') + r.text.slice(s, at + term.length + 80);
      const k = snip.toLowerCase().indexOf(term);
      hits.push(`<a href="#${r.head.id}"><b>${escH(D.chapters[r.ch].title)}${r.head.id !== r.ch ? ' · ' + escH(r.head.txt) : ''}</b><span>${escH(snip.slice(0, k))}<mark>${escH(snip.slice(k, k + term.length))}</mark>${escH(snip.slice(k + term.length))}</span></a>`);
      if (hits.length >= 12) break;
    }
    res.innerHTML = hits.length ? hits.join('') : '<p>Nothing found. Try a shorter word.</p>';
    res.hidden = false;
  }
  q.addEventListener('input', () => search(q.value));
  q.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { res.hidden = true; q.blur(); }
    if (e.key === 'Enter') { const a = $('a', res); if (a) { location.hash = a.getAttribute('href'); res.hidden = true; } }
  });
  res.addEventListener('click', (e) => { if (e.target.closest('a')) { res.hidden = true; q.value = ''; } });
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && document.activeElement !== q && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); q.focus(); }
  });

  // ── export ──
  const btn = $('#expBtn'); const pop = $('#expMenu');
  const close = () => { pop.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
  btn.addEventListener('click', (e) => { e.stopPropagation(); pop.hidden = !pop.hidden; btn.setAttribute('aria-expanded', String(!pop.hidden)); });
  document.addEventListener('click', (e) => { if (!e.target.closest('.exp')) close(); if (!e.target.closest('.search')) res.hidden = true; });
  if (inFrame) { $$('.menu-pop .pdf').forEach((b) => { b.disabled = true; }); $('.pdf-note').hidden = false; }

  let downloads = null;
  try { window.claude?.use?.('downloads').then((d) => { downloads = d; }).catch(() => {}); } catch { /* not in Claude */ }

  async function save(filename, data, type) {
    if (downloads) {
      try { await downloads.save({ filename, data }); return toast(`Saved ${filename}`); } catch { /* declined or unavailable */ }
    }
    try {
      const url = URL.createObjectURL(new Blob([data], { type }));
      const a = Object.assign(document.createElement('a'), { href: url, download: filename });
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      toast(`Downloading ${filename}`);
    } catch {
      copy(data, 'Download blocked here — copied to the clipboard instead');
    }
  }
  async function copy(text, msg = 'Copied') {
    try { await navigator.clipboard.writeText(text); toast(msg); }
    catch { toast('Copy was blocked by the browser'); }
  }
  function printNow(one) {
    const opened = $$('details').filter((d) => !d.open);
    opened.forEach((d) => { d.open = true; });
    if (one && current) { document.body.classList.add('print-one'); document.getElementById(current).classList.add('print-me'); }
    const done = () => {
      opened.forEach((d) => { d.open = false; });
      document.body.classList.remove('print-one'); $$('.print-me').forEach((c) => c.classList.remove('print-me'));
      removeEventListener('afterprint', done);
    };
    addEventListener('afterprint', done);
    try { window.print(); } catch { done(); toast('Printing is blocked here — download the HTML file first'); }
  }
  const stem = () => (current ? `CompliHub360-Handbook-${current}` : 'CompliHub360-Handbook');
  pop.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-exp]'); if (!b || b.disabled) return;
    close();
    const kind = b.dataset.exp;
    if (kind === 'pdf-all') printNow(false);
    if (kind === 'pdf-one') printNow(true);
    if (kind === 'md-all') save('CompliHub360-Handbook.md', D.all, 'text/markdown');
    if (kind === 'md-one' && current) save(`${stem()}.md`, D.chapters[current].md, 'text/markdown');
    if (kind === 'md-copy' && current) copy(D.chapters[current].md, 'Chapter copied — paste it into your AI chat');
    if (kind === 'html') {
      const clone = document.documentElement.cloneNode(true);
      $$('.chapter', clone).forEach((c) => { c.hidden = true; });
      $('#start', clone).hidden = false;
      save('CompliHub360-Handbook.html', '<!DOCTYPE html>\n' + clone.outerHTML, 'text/html');
    }
  });

  // ── copy buttons on prompts and code ──
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-copy]'); if (!b) return;
    const box = b.closest('.prompt, .code');
    copy($('pre', box).textContent, b.closest('.prompt') ? 'Prompt copied' : 'Copied');
  });

  // ── golden lines: light points only when motion is welcome ──
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) $$('animateMotion, animate').forEach((a) => a.remove());

  paintProgress();
  show(location.hash, !!location.hash);
}
// Ctrl+P / Cmd+P: open all answers for print, restore afterwards
{
  let reopened = [];
  addEventListener('beforeprint', () => { reopened = [...document.querySelectorAll('details:not([open])')]; reopened.forEach((d) => { d.open = true; }); });
  addEventListener('afterprint', () => { reopened.forEach((d) => { d.open = false; }); reopened = []; });
}
