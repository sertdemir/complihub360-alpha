// Diagrams for the handbook, drawn in HTML/SVG with the brand palette.
// Each chapter that uses `:::diagram key` also carries a plain-text fallback for the Markdown export.

const step = (t, d, cls = '') => `<div class="dg-s ${cls}"><b>${t}</b>${d ? `<span>${d}</span>` : ''}</div>`;
const flow = (items, cls = '') => `<div class="dg-flow ${cls}">${items.join('<i class="dg-arrow" aria-hidden="true"></i>')}</div>`;

// Golden lines: three sources run into one point, light points travel along them.
const coverPaths = [
  'M118 92 C 250 92, 300 160, 430 232',
  'M96 232 C 220 232, 330 232, 430 232',
  'M118 372 C 250 372, 300 300, 430 232',
  'M300 40 C 330 120, 380 190, 430 232',
  'M300 424 C 330 344, 380 274, 430 232',
];
const dots = Array.from({ length: 14 * 11 }, (_, k) => {
  const x = 20 + (k % 14) * 40; const y = 20 + Math.floor(k / 14) * 40;
  return `<circle cx="${x}" cy="${y}" r="1.6" fill="#1B2A41" opacity="${(0.06 + ((k * 37) % 9) / 100).toFixed(2)}"/>`;
}).join('');
const pill = (x, y, w, label, sub) => `<g transform="translate(${x} ${y})"><rect x="0" y="-22" width="${w}" height="44" rx="22" fill="#fff" stroke="#E5E7EB"/><text x="18" y="-2" font-family="Inter, sans-serif" font-size="14" font-weight="600" fill="#1B2A41">${label}</text><text x="18" y="14" font-family="Inter, sans-serif" font-size="11.5" fill="#667085">${sub}</text></g>`;
const cover = `<svg viewBox="0 0 560 464" role="img" aria-label="Three golden lines run from Understand, Explain and Take over into one point">
<g>${dots}</g>
${coverPaths.map((d, k) => `<path id="gl${k}" d="${d}" stroke="#D4AF37" stroke-width="${k < 3 ? 1.8 : 1.1}" fill="none" opacity="${k < 3 ? 0.95 : 0.45}"/>`).join('')}
${coverPaths.slice(0, 3).map((_, k) => `<circle r="4.2" opacity="0" fill="#FFF1C9" stroke="#D4AF37" stroke-width="1.5"><animateMotion dur="${5 + k * 1.3}s" begin="${k * 1.1}s" repeatCount="indefinite"><mpath href="#gl${k}"/></animateMotion><animate attributeName="opacity" values="0;1;1;0" dur="${5 + k * 1.3}s" begin="${k * 1.1}s" repeatCount="indefinite"/></circle>`).join('')}
${pill(14, 92, 150, 'Understand', 'Part A · the product')}
${pill(6, 232, 138, 'Explain', 'Part B · how it works')}
${pill(14, 372, 150, 'Take over', 'Part C · build with AI')}
<circle cx="430" cy="232" r="22" fill="#D4AF37" opacity="0.14"/><circle cx="430" cy="232" r="9" fill="#fff" stroke="#C5913B" stroke-width="2.5"/>
<g transform="translate(372 270)"><rect x="0" y="0" width="176" height="62" rx="12" fill="#fff" stroke="#E5E7EB"/><text x="16" y="26" font-family="Inter, sans-serif" font-size="13.5" font-weight="600" fill="#1B2A41">Ready to present,</text><text x="16" y="45" font-family="Inter, sans-serif" font-size="13.5" font-weight="600" fill="#1B2A41">explain and build</text></g>
</svg>`;

export const DIAGRAMS = {
  cover: { label: 'Cover', html: cover },

  journey: {
    label: 'The user journey: from a question to the right specialist',
    html: flow([
      step('1 · Entry', 'Homepage: “Assess My Needs” or a typed question'),
      step('2 · Wizard', 'Business, Markets, Areas of Support, Review'),
      step('3 · Risk Map', 'What applies, what is likely, what is still open, with sources'),
      step('4 · Free account', 'Save the map and see the full provider cards'),
      step('5 · Matching', 'Verified Provider A, B, C, ordered by facts'),
      step('6 · Booking', 'Free 30-minute intro call; both sides revealed', 'end'),
    ], 'wrap three'),
  },

  system: {
    label: 'The system at a glance: one web app, one back office, a few specialised services',
    html: `<div class="dg-sys">
<div class="dg-box browser"><b>Browser</b><span>The web app people see · English, German, Spanish, Turkish</span></div>
<div class="dg-down" aria-hidden="true"></div>
<div class="dg-frame"><p class="dg-fl">Our server (VPS, Frankfurt) · Staging and Beta</p>
<div class="dg-row"><div class="dg-box"><b>Web server</b><span>Delivers the app's files</span></div>
<div class="dg-box core"><b>API, the back office</b><span>Rule engine (Risk Map) · matching · bookings and billing · AI assistant · watchers every few minutes</span></div></div></div>
<div class="dg-down" aria-hidden="true"></div>
<div class="dg-row five">
<div class="dg-box"><b>Supabase</b><span>Database, logins, files · Frankfurt</span></div>
<div class="dg-box ai"><b>Scaleway AI</b><span>Open models · Paris · only redacted text</span></div>
<div class="dg-box"><b>Stripe</b><span>Payments · test mode</span></div>
<div class="dg-box"><b>Resend</b><span>E-mail</span></div>
<div class="dg-box"><b>Nylas</b><span>Provider calendars</span></div></div>
<div class="dg-box gh"><b>GitHub</b><span>The code, 16 automatic checks per change, and the deploy pipelines that feed the server</span></div>
</div>`,
  },

  privacy: {
    label: 'Privacy by architecture: what happens before the AI sees a single word',
    html: `<p class="dg-lane">A question to the AI assistant</p>${flow([
      step('Question', 'The user types a question'),
      step('Redaction', 'Fixed rules remove e-mails, phone numbers, IBANs, names with titles'),
      step('Logbook entry', 'Written first. No entry, no AI call', 'stop'),
      step('AI in the EU', 'Open model at Scaleway, Paris'),
      step('Answer check', 'No invented figures, no pressure, right language'),
    ], 'wrap')}
<p class="dg-lane">Contact data between user and provider</p>${flow([
      step('Anonymous', 'Provider shows as “Verified Provider A”'),
      step('Booking confirmed', 'Provider card charged first'),
      step('Logbook entry', '“Lead revealed” recorded', 'stop'),
      step('Agreed fields only', 'Both sides see each other'),
    ], 'wrap')}`,
  },

  ranking: {
    label: 'How providers are ordered: facts only, nothing that can be bought',
    html: `<div class="dg-bar"><div style="width:60%"><b>60 %</b><span>Relevance · covers the asked markets and services</span></div><div style="width:30%"><b>30 %</b><span>Quality · real bookings</span></div><div style="width:10%"><b>10 %</b><span>Verified</span></div></div>
<div class="dg-not"><b>Never counts:</b> subscription plan · payment status · company size · age of the account · advertising</div>`,
  },

  envs: {
    label: 'Four places the product can run, from private to public',
    html: `<div class="dg-env">
<div class="dg-box"><b>Local</b><span>On the developer's machine, with fake data (“mock”) · for building and screenshots</span></div>
<div class="dg-box"><b>Staging</b><span>staging.complihub360.com · updates itself after every approved change · the rehearsal stage</span></div>
<div class="dg-box"><b>Beta</b><span>beta.complihub360.com · closed, one login per tester · released by hand</span></div>
<div class="dg-box later"><b>Live</b><span>Not yet. Comes after the company, contracts and payment approval</span></div></div>`,
  },

  release: {
    label: 'From idea to live: every change takes the same road',
    html: flow([
      step('Idea', 'You describe it'),
      step('Design', 'Agreed with the founder'),
      step('Build', 'AI works on its own branch'),
      step('Checks', '16 automatic gates'),
      step('Review', 'A human says yes', 'stop'),
      step('Staging', 'Automatic'),
      step('Beta', 'Released by hand'),
      step('Memory', 'Logbook in the vault', 'end'),
    ], 'wrap four'),
  },

  steering: {
    label: 'Working with an AI: you decide, the AI builds, the guard rails hold',
    html: `<div class="dg-steer">
<div class="dg-box you"><b>You</b><span>Describe the goal · choose between options · approve merges and releases · decide every DNA question</span></div>
<div class="dg-box"><b>The AI (Claude Code)</b><span>Reads the code and rules · builds on a branch · runs the checks · opens a pull request · writes the logbook</span></div>
<div class="dg-box"><b>Guard rails</b><span>CLAUDE.md and rule files · hooks that block risky edits · 16 checks in CI · tests that prove fairness</span></div>
<div class="dg-box"><b>Memory</b><span>Obsidian vault: daily logs, decisions, technical notes · Claude memory notes</span></div></div>`,
  },
};
