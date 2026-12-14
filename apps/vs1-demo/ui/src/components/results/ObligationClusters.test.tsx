import { render, screen, fireEvent, within } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { SelectionBasisContext, ObligationClusters, areaHints, bestWizardQuestion, settledByWizard, splitRows, type ClusterRow } from './ObligationClusters';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, opts?: Record<string, unknown>) =>
      typeof opts?.count === 'number' ? `${key}#${opts.count}` : key,
  }),
}));

const row = (over: Partial<ClusterRow>): ClusterRow => ({
  title: 'Row', severity: 'high', market: 'DE', due: 'ongoing', dueSub: '',
  evidence: 'likely', supports: [], decides: [], ...over,
});

// ─── F1 · Canvas 1C · 2B · 4A (23.10.2026) ───────────────────────────────────
describe('ObligationClusters', () => {
  const rows = [
    row({ title: 'Privacy', evidence: 'confirmed', supports: ['online_sales', 'consumer_sales', 'eu_market'] }),
    row({ title: 'VAT', evidence: 'likely', supports: ['online_sales'], decides: ['establishment'] }),
    row({ title: 'WEEE', evidence: 'open', decides: ['electronics'] }),
  ];

  it('orders the cards by section and keeps the open one collapsed', () => {
    render(<ObligationClusters rows={rows} />);
    const current = screen.getByTestId('section-current');
    expect(within(current).getByText('Privacy')).toBeInTheDocument();
    expect(within(current).getByText('VAT')).toBeInTheDocument();
    expect(screen.queryByText('WEEE')).not.toBeInTheDocument();
    const openCard = screen.getByTestId('section-open');
    expect(current.compareDocumentPosition(openCard) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(within(openCard).getByRole('button', { name: /sections\.open\.title/ }));
    expect(screen.getByText('WEEE')).toBeInTheDocument();
  });

  it('leaves out a section without obligations', () => {
    render(<ObligationClusters rows={[rows[1]]} />);
    expect(screen.getByTestId('section-current')).toBeInTheDocument();
    expect(screen.queryByTestId('section-open')).not.toBeInTheDocument();
  });

  // Beta-Feedback EPR A1: gewaehlte Leistungen zuerst (heute, dann geplant),
  // danach ausserhalb der Auswahl, Radar und zuletzt das Offene.
  it('keeps the agreed order of the five sections', () => {
    render(<ObligationClusters rows={[
      row({ title: 'Open', evidence: 'open', phase: 'planned', outside: true }),
      row({ title: 'Radar', evidence: 'likely', radar: true }),
      row({ title: 'Outside', evidence: 'confirmed', outside: true }),
      row({ title: 'Planned', evidence: 'likely', phase: 'planned' }),
      row({ title: 'Current', evidence: 'confirmed' }),
    ]} />);
    expect(screen.getAllByTestId(/^section-/).map((el) => el.getAttribute('data-testid')))
      .toEqual(['section-chosen', 'section-current', 'section-planned', 'section-outside', 'section-radar', 'section-open']);
    // Heute und geplant stehen IN der Card "Ihre Auswahl" (Redesign 12.12.2026).
    const chosen = screen.getByTestId('section-chosen');
    expect(chosen).toContainElement(screen.getByTestId('section-current'));
    expect(chosen).toContainElement(screen.getByTestId('section-planned'));
    expect(chosen).not.toContainElement(screen.getByTestId('section-outside'));
    // Offen stehen nur die gewaehlten Leistungen.
    expect(screen.getAllByTestId('obligation-row').map((el) => within(el).getByText(/^(Current|Planned)$/).textContent)).toEqual(['Current', 'Planned']);
  });

  // "I'm not sure what I need": ohne gewaehlten Bereich heisst die Karte
  // nicht "Ihre Auswahl" (Fachpruefung, 12.12.2026).
  it('titles the main card after the answers when no area was chosen', () => {
    render(<SelectionBasisContext.Provider value="answers"><ObligationClusters rows={rows} /></SelectionBasisContext.Provider>);
    const chosen = screen.getByTestId('section-chosen');
    expect(chosen).toHaveTextContent('sections.fromAnswers.title');
    expect(chosen).toHaveTextContent('sections.fromAnswers.sub');
    expect(screen.getByTestId('section-current')).toHaveTextContent('sections.fromAnswers.currentSub');
    expect(chosen).not.toHaveTextContent('sections.chosen.title');
    expect(chosen).not.toHaveTextContent('sections.current.sub');
  });

  it('keeps "what you chose" when areas were chosen', () => {
    render(<ObligationClusters rows={rows} />);
    expect(screen.getByTestId('section-chosen')).toHaveTextContent('sections.chosen.title');
    expect(screen.getByTestId('section-current')).toHaveTextContent('sections.current.sub');
  });

  // A2: "Likely" steht nie allein — die Zeile sagt, was noch zu klaeren ist.
  it('states the classification on the row, with what is still to clarify', () => {
    render(<ObligationClusters rows={[
      rows[0], rows[1],
      row({ title: 'Planned VAT', evidence: 'likely', phase: 'planned', decides: ['establishment'] }),
    ]} />);
    const cls = (title: string) => within(screen.getByText(title).closest('[data-testid="obligation-row"]') as HTMLElement).getByTestId('row-classification');
    const label = (title: string) => within(cls(title)).getByTestId('row-classification-label');
    expect(label('Privacy')).toHaveTextContent(/^classification\.current\.confirmed$/);
    // Bestaetigt: keine Hinweise, nichts offen, kein naechster Schritt.
    expect(within(cls('Privacy')).queryByTestId('row-open')).toBeNull();
    expect(label('VAT')).toHaveTextContent(/^classification\.current\.likely$/);
    // Wahrscheinlich: worauf es hindeutet, was fehlt, was als Naechstes kommt.
    expect(within(cls('VAT')).getByTestId('row-hints')).toHaveTextContent('status.hints why.fact.online_sales.');
    expect(within(cls('VAT')).getByTestId('row-open')).toHaveTextContent('status.missing why.ask.establishment.');
    expect(within(cls('VAT')).getByTestId('row-next')).toHaveTextContent('status.next status.nextAnswers');
    expect(label('Planned VAT')).toHaveTextContent(/^classification\.planned\.likely$/);
    expect(within(cls('Planned VAT')).getByTestId('row-open')).toHaveTextContent('status.missing why.ask.establishment.');
  });

  it('explains what supports a duty and what still decides (2B)', () => {
    render(<ObligationClusters rows={rows} />);
    const vat = screen.getByText('VAT').closest('[data-testid="obligation-row"]') as HTMLElement;
    const toggle = within(vat).getByRole('button', { name: /why\.toggle/ });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    // Einmal an der Zeile (Einordnung), einmal in der Begruendung.
    expect(within(vat).getAllByText(/why\.fact\.online_sales/)).toHaveLength(2);
    // Einmal an der Zeile (Einordnung), einmal in der Begruendung.
    expect(within(vat).getAllByText(/why\.ask\.establishment/)).toHaveLength(2);
  });

  it('says plainly when only the chosen area put a duty on the map', () => {
    const area = row({ title: 'EPR', evidence: 'open', supports: ['eu_market'], decides: ['physical_goods'] });
    render(<ObligationClusters rows={[area]} />);
    fireEvent.click(screen.getByRole('button', { name: /why\.toggle/ }));
    expect(screen.getByText('why.onlyArea')).toBeInTheDocument();
  });

  it('counts only what an answer in today\'s wizard can settle (5B)', () => {
    expect(settledByWizard(rows)).toBe(0);
    expect(settledByWizard([row({ evidence: 'open', decides: ['consumer_sales', 'physical_goods'] }), row({ evidence: 'open', decides: ['electronics'] })])).toBe(1);
  });

  // 24.10.2026 (nach D1): der volle Wizard klaert mehr — aber nur, was der
  // Knopf erreicht, und gezaehlt wird die eine Antwort, die am meisten klaert.
  const physical = row({ evidence: 'likely', decides: ['physical_goods'] });
  const weee = row({ evidence: 'open', decides: ['electronics'] });
  const battery = row({ evidence: 'open', decides: ['batteries'] });
  const seat = row({ evidence: 'open', decides: ['established_in_market'] });
  const consumer = row({ evidence: 'likely', decides: ['consumer_sales'] });

  it('the answers drawer (saved risk map) keeps today\'s set', () => {
    expect(settledByWizard([physical, weee, seat, consumer], { fullWizard: false, profile: { categories: ['product-packaging'] } })).toBe(1);
  });

  it('the full wizard settles offering, seat and EPR facts', () => {
    const profile = { categories: ['product-packaging'] };
    expect(settledByWizard([physical], { fullWizard: true, profile })).toBe(1);
    expect(settledByWizard([seat], { fullWizard: true, profile })).toBe(1);
    // Elektronik und Batterien sind EINE Frage (EPR 1/2): beide zaehlen zusammen.
    expect(settledByWizard([weee, battery, physical], { fullWizard: true, profile })).toBe(2);
  });

  it('counts the best single answer, never the sum over questions', () => {
    expect(settledByWizard([physical, seat, consumer], { fullWizard: true, profile: {} })).toBe(1);
  });

  it('EPR facts only count when the wizard asks them (EPR & Packaging chosen)', () => {
    expect(settledByWizard([weee, battery], { fullWizard: true, profile: { categories: ['environment'] } })).toBe(0);
  });

  it('an answered customer and channel question is not promised again', () => {
    const online = row({ evidence: 'open', decides: ['online_sales'] });
    const answered = { details: { customers: 'consumers', channels: ['marketplaces'], offering: ['physical'] } };
    expect(bestWizardQuestion([consumer, online], { fullWizard: true, profile: answered })).toEqual({ count: 0, step: null });
    expect(areaHints([{ ...online, area: 'legal-advisory' }], { fullWizard: true, profile: answered })).toEqual([]);
  });

  it('"Not sure" or "Still deciding" keeps the question open, and the hint names it', () => {
    const unsure = { details: { customers: 'not-sure', channels: ['marketplaces'], offering: ['physical'] } };
    expect(bestWizardQuestion([consumer], { fullWizard: true, profile: unsure })).toEqual({ count: 1, step: 'customers' });
    const deciding = { details: { customers: 'consumers', channels: ['deciding'], offering: ['physical'] } };
    expect(bestWizardQuestion([consumer], { fullWizard: true, profile: deciding }).step).toBe('customers');
  });

  it('an answered offering is not promised again; an open one is', () => {
    const base = { customers: 'consumers', channels: ['own-site'] };
    expect(settledByWizard([physical], { fullWizard: true, profile: { details: { ...base, offering: ['digital'] } } })).toBe(0);
    expect(bestWizardQuestion([physical], { fullWizard: true, profile: { details: { ...base, offering: ['not-sure'] } } })).toEqual({ count: 1, step: 'offering' });
  });

  it('an answered seat is not promised again', () => {
    expect(settledByWizard([seat], { fullWizard: true, profile: { details: { establishment: ['DE'] } } })).toBe(0);
  });
});

describe('ObligationClusters · only open duties', () => {
  it('opens the card when it is the only one, so the page is never blank', () => {
    render(<ObligationClusters rows={[row({ title: 'WEEE', evidence: 'open' })]} />);
    expect(screen.getByText('WEEE')).toBeInTheDocument();
  });
});

// ─── Variante 1 (25.10.2026): Bereiche, die die Engine auffuellt ─────────────
describe('ObligationClusters · outside the chosen areas', () => {
  it('tags the row and does not claim the user chose the area', () => {
    render(<ObligationClusters rows={[
      row({ title: 'Privacy', evidence: 'likely', outside: true }),
      row({ title: 'VAT', evidence: 'likely' }),
    ]} />);
    // Die Zeile aus dem nicht gewaehlten Bereich steht in ihrem eigenen,
    // anfangs geschlossenen Abschnitt.
    expect(screen.queryByText('Privacy')).toBeNull();
    fireEvent.click(within(screen.getByTestId('section-outside')).getByRole('button', { name: /sections\.outside\.title/ }));
    const privacy = screen.getByText('Privacy').closest('[data-testid="obligation-row"]') as HTMLElement;
    const vat = screen.getByText('VAT').closest('[data-testid="obligation-row"]') as HTMLElement;
    expect(within(privacy).getByText('outsideTag')).toBeInTheDocument();
    expect(within(vat).queryByText('outsideTag')).not.toBeInTheDocument();
    fireEvent.click(within(privacy).getByRole('button', { name: /why\.toggle/ }));
    expect(within(privacy).getByText('why.outside')).toBeInTheDocument();
    expect(within(privacy).getByText('why.nothingYet')).toBeInTheDocument();
    expect(within(privacy).queryByText('why.onlyArea')).not.toBeInTheDocument();
    fireEvent.click(within(vat).getByRole('button', { name: /why\.toggle/ }));
    expect(within(vat).getByText('why.onlyArea')).toBeInTheDocument();
  });
});

// ─── Beta-QA 29.11.2026: Sitzland und fehlende Abdeckung ─────────────────────
describe('ObligationClusters · seat and missing coverage', () => {
  it('a seat row is tagged without opening it, and says why in its explanation', () => {
    render(<ObligationClusters rows={[
      row({ title: 'Corporate tax', market: 'UK', evidence: 'confirmed', supports: ['established_in_market'], seat: true }),
      row({ title: 'VAT', market: 'DE', evidence: 'confirmed', supports: ['online_sales'] }),
    ]} />);
    const [corp, vat] = screen.getAllByTestId('obligation-row');
    expect(within(corp).getByTestId('row-seat')).toHaveTextContent('seatTag');
    expect(within(vat).queryByTestId('row-seat')).toBeNull();
    fireEvent.click(within(corp).getByRole('button', { name: /why\.toggle/ }));
    expect(within(corp).getByTestId('why-seat')).toHaveTextContent('why.seat');
  });

  it('a storage row shows every note on its own — one does not displace the other', () => {
    render(<ObligationClusters rows={[row({ title: 'Commodity codes', market: 'UK', evidence: 'open', storage: { explanation: 'Explained.', open: [], notes: ['Northern Ireland is not assessed yet.', 'Only the first six digits are used worldwide.'] } })]} />);
    const [r] = screen.getAllByTestId('obligation-row');
    fireEvent.click(within(r).getByRole('button', { name: /why\.toggle/ }));
    expect(within(r).getAllByTestId('storage-note').map((n) => n.textContent)).toEqual(['Northern Ireland is not assessed yet.', 'Only the first six digits are used worldwide.']);
  });

  it('a scope note stands before the row statement, other notes after it', () => {
    render(<ObligationClusters rows={[row({ title: 'Commodity codes', market: 'UK', evidence: 'open', storage: { explanation: 'For Great Britain: check the code.', open: [], scope: ['Northern Ireland is not assessed yet.'], notes: ['Only the first six digits are used worldwide.'] } })]} />);
    const [r] = screen.getAllByTestId('obligation-row');
    fireEvent.click(within(r).getByRole('button', { name: /why\.toggle/ }));
    const text = within(r).getByTestId('storage-why').textContent ?? '';
    expect(within(r).getByTestId('storage-scope-note')).toHaveTextContent('Northern Ireland is not assessed yet.');
    expect(text.indexOf('Northern Ireland')).toBeLessThan(text.indexOf('check the code'));
    expect(text.indexOf('check the code')).toBeLessThan(text.indexOf('first six digits'));
  });

  it('a hint row links the state pages and names the open question instead of a norm', () => {
    const links = [{ label: 'Oregon DEQ', url: 'https://www.oregon.gov/deq/x' }, { label: 'CalRecycle (SB 54)', url: 'https://calrecycle.ca.gov/y' }];
    render(<ObligationClusters rows={[row({ title: 'US packaging', market: 'US', evidence: 'open', decides: ['us_state_programs'], hint: true, law: 'stateSources Oregon DEQ, CalRecycle (SB 54)', sourceLinks: links })]} />);
    const [r] = screen.getAllByTestId('obligation-row');
    const src = within(r).getByTestId('row-source-links');
    expect(src).toHaveTextContent('stateSources');
    expect(within(src).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(links.map((l) => l.url));
    expect(within(r).getByTestId('row-open')).toHaveTextContent('why.ask.us_state_programs');
    // Der Wizard fragt die Angabe nicht ab: kein Versprechen einer neuen Einordnung.
    expect(r).toHaveTextContent('status.nextHint');
    expect(r).not.toHaveTextContent('status.nextAnswers');
    expect(within(r).queryByTestId('why-no-coverage')).toBeNull();
  });

  it('a row without a source states the missing coverage — not as a question to the user', () => {
    render(<ObligationClusters rows={[row({ title: 'Batteries', market: 'US', evidence: 'open', noSource: true, law: 'No named source yet' })]} />);
    const [r] = screen.getAllByTestId('obligation-row');
    fireEvent.click(within(r).getByRole('button', { name: /why\.toggle/ }));
    expect(within(r).getByTestId('why-no-coverage')).toHaveTextContent('why.noCoverage');
    expect(within(r).queryByText(/why\.decides/)).toBeNull();
  });
});

// ─── Entscheidung 30.11.2026: Wichtiges zuerst, der Rest hinter "See more checks" ─
describe('ObligationClusters · See more checks', () => {
  const many = (n: number, over: Partial<ClusterRow> = {}) => Array.from({ length: n }, (_, i) => row({ title: `Row ${i}`, rowKey: `k${i}-${over.outside ? 'o' : 'c'}`, evidence: 'likely', ...over }));

  it('rows from chosen areas come first; the others wait behind the button', () => {
    expect(splitRows([...many(2), ...many(7, { outside: true })])).toMatchObject({ first: { length: 2 }, more: { length: 7 } });
    // Kein gewaehlter Bereich in dieser Gruppe: die ersten Zeilen stehen da.
    expect(splitRows(many(8, { outside: true }))).toMatchObject({ first: { length: 5 }, more: { length: 3 } });
    // Gar kein Bereich gewaehlt und eine lange Liste: ebenfalls die ersten.
    expect(splitRows(many(12, { severity: 'low' }))).toMatchObject({ first: { length: 5 }, more: { length: 7 } });
    // Wichtige Schritte stehen nie hinter dem Knopf (Redesign 12.12.2026):
    // die Liste reicht mindestens bis zur letzten Zeile der Stufen Sofort und Hoch.
    expect(splitRows([...many(7, { severity: 'critical' }), ...many(5, { severity: 'low' })])).toMatchObject({ first: { length: 7 }, more: { length: 5 } });
    expect(splitRows(many(12))).toMatchObject({ first: { length: 12 }, more: { length: 0 } });
    // Eine kurze Liste bleibt ganz.
    expect(splitRows(many(6))).toMatchObject({ first: { length: 6 }, more: { length: 0 } });
  });

  it('a long section shows its first rows; the button names how many more there are', () => {
    render(<ObligationClusters rows={many(12, { severity: 'low' })} />);
    expect(screen.getAllByTestId('obligation-row')).toHaveLength(5);
    const more = screen.getByTestId('more-checks');
    expect(more).toHaveTextContent('moreChecks.show#7');
    fireEvent.click(more);
    expect(screen.getAllByTestId('obligation-row')).toHaveLength(12);
    expect(more).toHaveTextContent('moreChecks.hide');
  });
});

// ─── Beta-Feedback EPR (05.12.2026) A2/B4: offen ist nicht dringend ──────────
describe('ObligationClusters · relevance before warning level', () => {
  it('a row whose relevance is open carries no priority level, only a neutral note', () => {
    render(<ObligationClusters rows={[
      row({ title: 'WEEE', severity: 'high', evidence: 'open', decides: ['electronics'] }),
      row({ title: 'EPR', severity: 'critical', evidence: 'likely', supports: ['physical_goods', 'packaging_shipping'] }),
    ]} />);
    fireEvent.click(within(screen.getByTestId('section-open')).getByRole('button', { name: /sections\.open\.title/ }));
    const weee = screen.getByText('WEEE').closest('[data-testid="obligation-row"]') as HTMLElement;
    expect(within(weee).getByTestId('priority-unclear')).toHaveTextContent('priorityUnclear');
    expect(within(weee).queryByText(/^priority\.(high|immediate)$/)).toBeNull();
    const epr = screen.getByText('EPR').closest('[data-testid="obligation-row"]') as HTMLElement;
    expect(within(epr).queryByTestId('priority-unclear')).toBeNull();
    expect(within(epr).getByText('priority.immediate')).toBeInTheDocument();
    // B1: die Begruendung nennt die Verpackungsantwort des Nutzers.
    fireEvent.click(within(epr).getByRole('button', { name: /why\.toggle/ }));
    // An der Zeile (Einordnung) und in der Begruendung.
    expect(within(epr).getAllByText(/why\.fact\.packaging_shipping/)).toHaveLength(2);
    // Offen heisst auch: nichts ist faellig.
    expect(within(weee).getByTestId('row-due')).toHaveTextContent(/^—$/);
  });
});

// Vorgabe der Mitgruenderin, 08.12.2026: "besteht bereits" ist keine Warnung.
describe('ObligationClusters · already in place, according to the user', () => {
  const lucid = (over: Partial<ClusterRow> = {}) => row({
    title: 'LUCID', severity: 'critical', due: '—', evidence: 'likely', law: '§ 9 VerpackG',
    supports: ['physical_goods', 'epr_reg_in_place'], inPlace: { duty: 'lucid', handover: false, penalty: 'detail.penalty' }, ...over,
  });
  const open = (title: string) => screen.getByText(title).closest('[data-testid="obligation-row"]') as HTMLElement;

  it('carries no priority level; says neutrally that it is in place and what remains', () => {
    render(<ObligationClusters rows={[lucid()]} />);
    const r = open('LUCID');
    expect(within(r).getByTestId('priority-in-place')).toHaveTextContent('inPlace.chip');
    expect(within(r).queryByText(/^priority\./)).toBeNull();
    expect(within(r).getByTestId('row-in-place')).toHaveTextContent('inPlace.stated inPlace.remains.lucid');
    // Die Einordnung bleibt unveraendert.
    expect(within(r).getByTestId('row-classification')).toHaveTextContent('classification.current.likely');
  });
  it('shows the fine only in the details, with its source', () => {
    render(<ObligationClusters rows={[lucid()]} />);
    const r = open('LUCID');
    expect(within(r).queryByTestId('why-penalty')).toBeNull();
    expect(r).not.toHaveTextContent('detail.penalty');
    fireEvent.click(within(r).getByRole('button', { name: /why\.toggle/ }));
    expect(within(r).getByTestId('why-penalty')).toHaveTextContent('inPlace.penaltyLabel detail.penalty · inPlace.penaltySource');
  });
  it('a planned change stands apart; for the representative with the confirmation that completes it', () => {
    render(<ObligationClusters rows={[
      lucid({ title: 'Rep', inPlace: { duty: 'representative', handover: true } }),
      lucid({ title: 'System', inPlace: { duty: 'system', handover: true } }),
    ]} />);
    expect(within(open('Rep')).getByTestId('row-in-place')).toHaveTextContent('inPlace.remains.representative');
    expect(within(open('Rep')).getByTestId('row-handover')).toHaveTextContent('inPlace.handover.representative');
    expect(within(open('System')).getByTestId('row-handover')).toHaveTextContent('inPlace.handover.other');
  });
  it('an open relevance still comes first', () => {
    // Die einzige Card ist offen: kein Klick noetig.
    render(<ObligationClusters rows={[lucid({ evidence: 'open', decides: ['producer_role'] })]} />);
    expect(within(open('LUCID')).getByTestId('priority-unclear')).toBeInTheDocument();
  });
});
