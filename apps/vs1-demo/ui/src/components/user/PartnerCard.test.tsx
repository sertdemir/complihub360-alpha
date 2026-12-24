import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { PartnerCard, MatchBasis, coverageLine } from './PartnerCard';
import { prioritiesCoveredBy } from '../../pages/ResultsRiskMap';
import type { AnonProvider, SearchLaw } from '../../api/search';

// ─── Anbieterkarte · Handover 1.0 §5 ─────────────────────────────────────────
// Die anonyme Karte zeigt, was der Vergleich braucht: Expertise, Maerkte,
// abgedeckte Prioritaeten, Preisspanne, Leistungsdauer, abgeschlossene
// Auftraege. Jede Zeile nur mit Daten; die Identitaet nie.

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, o?: Record<string, unknown>) => (o && Object.keys(o).length ? `${key}${JSON.stringify(o)}` : key),
    i18n: { resolvedLanguage: 'en' },
  }),
}));

const BASE = {
  public_ref: 'a1b2c3d4e5f6', title: 'Verified Provider A', letter: 'A', descriptor: 'Tax and VAT · Norditalien',
  region: null, active_since: 2015, specializations: ['VAT & OSS', 'E-Commerce', 'EU-weit', 'Vierte'], languages: [],
  rating: null, completed_count: 210, avg_response_hours: 3, billing_model: 'project', is_verified: true,
  match: 100, match_tier: 'high', price_range: { min: 180, max: 450, currency: 'EUR' },
  timeline_days: { min: 10, max: 15 }, markets_covered: ['DE', 'NL'],
  match_basis: { country: 'DE', country_covered: true, domains_requested: ['tax-vat', 'data-privacy'], domains_matched: ['tax-vat'] },
} as unknown as AnonProvider;

describe('PartnerCard · Felder', () => {
  it('zeigt Expertise (hoechstens drei), Maerkte, Prioritaeten, Dauer und Auftraege', () => {
    render(<PartnerCard provider={BASE} onDetails={() => {}} priorities={{ immediate: 2, high: 1 }} />);
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['VAT & OSS', 'E-Commerce', 'EU-weit']);
    expect(screen.getByText('card.markets:').nextSibling).toHaveTextContent('Germany · Netherlands');
    expect(screen.getByText('card.priorities:').nextSibling).toHaveTextContent('2 priority.immediate · 1 priority.high');
    expect(screen.getByText('card.timeline:').nextSibling).toHaveTextContent('card.daysRange{"min":10,"max":15}');
    expect(screen.getByText('card.completed:').nextSibling).toHaveTextContent('210');
  });

  it('ohne Daten keine Zeile — keine erfundene Dauer, keine 0 Auftraege', () => {
    const p = { ...BASE, timeline_days: null, completed_count: 0, markets_covered: [], specializations: [] } as AnonProvider;
    render(<PartnerCard provider={p} onDetails={() => {}} />);
    expect(screen.queryByText('card.timeline:')).not.toBeInTheDocument();
    expect(screen.queryByText('card.completed:')).not.toBeInTheDocument();
    expect(screen.queryByText('card.markets:')).not.toBeInTheDocument();
    expect(screen.queryByText('card.priorities:')).not.toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });

  it('gleiche Grenzen: eine Zahl statt Spanne', () => {
    const p = { ...BASE, timeline_days: { min: 7, max: 7 } } as AnonProvider;
    render(<PartnerCard provider={p} onDetails={() => {}} />);
    expect(screen.getByText('card.timeline:').nextSibling).toHaveTextContent('card.days{"count":7}');
  });

  it('mit onBook: "Book a Consultation" bucht, "View details" oeffnet das Profil', () => {
    const onBook = vi.fn(); const onDetails = vi.fn();
    render(<PartnerCard provider={BASE} onDetails={onDetails} onBook={onBook} />);
    fireEvent.click(screen.getByRole('button', { name: 'card.book' }));
    expect(onBook).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'snapshot.providerDetails' }));
    expect(onDetails).toHaveBeenCalledOnce();
  });

  it('Add to Selection: Knopf mit aria-pressed, umschaltbar, Fehler sichtbar', () => {
    const onToggleSave = vi.fn();
    const { rerender } = render(<PartnerCard provider={BASE} onDetails={() => {}} onBook={() => {}} saved={false} onToggleSave={onToggleSave} />);
    const knopf = screen.getByRole('button', { name: 'card.addToSelection' });
    expect(knopf).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(knopf);
    expect(onToggleSave).toHaveBeenCalledOnce();
    rerender(<PartnerCard provider={BASE} onDetails={() => {}} onBook={() => {}} saved onToggleSave={onToggleSave} saveFailed />);
    expect(screen.getByRole('button', { name: 'card.inSelection' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('card.saveFailed');
  });

  it('volle Merkliste: sagt das statt "nochmal versuchen"', () => {
    render(<PartnerCard provider={BASE} onDetails={() => {}} onBook={() => {}} saved={false} onToggleSave={() => {}} saveFailed="full" />);
    expect(screen.getByRole('alert')).toHaveTextContent('card.saveFull');
  });

  it('ohne onToggleSave kein Merken-Knopf (Gast, Merkliste nicht ladbar)', () => {
    render(<PartnerCard provider={BASE} onDetails={() => {}} onBook={() => {}} />);
    expect(screen.queryByRole('button', { name: 'card.addToSelection' })).not.toBeInTheDocument();
  });

  it('nach der Buchung: kein Buchungsknopf mehr', () => {
    render(<PartnerCard provider={BASE} onDetails={() => {}} onBook={() => {}} booking={{ name: 'Studio Bianchi', slotStart: '2026-10-01T09:00:00Z' }} />);
    expect(screen.queryByRole('button', { name: 'card.book' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'snapshot.providerBooked' })).toBeInTheDocument();
  });
});

describe('PartnerCard · isolierter Testmodus', () => {
  it('nennt den Namen des fiktiven Testprofils — und sonst nichts dergleichen', () => {
    const { unmount } = render(<PartnerCard provider={{ ...BASE, test_label: 'TEST · Fiktiv Mail' }} onDetails={() => {}} />);
    expect(screen.getByTestId('test-profile').textContent).toContain('TEST · Fiktiv Mail');
    unmount();
    render(<PartnerCard provider={BASE} onDetails={() => {}} />);
    expect(screen.queryByTestId('test-profile')).toBeNull();
  });
});

describe('MatchBasis · Strecken und hinterlegte Angaben', () => {
  const basis = {
    country: 'DE', country_covered: true, domains_requested: ['logistics-customs'], domains_matched: ['logistics-customs'],
    markets_requested: ['DE'], markets_covered: ['DE'], confirmed: true, full: false,
    items: [{ kind: 'service' as const, area: 'logistics-customs', card: 'G04', option: 'parcel_courier', markets: [],
      routes: [{ from: 'DE', to: 'UK', confirmed: true }, { from: 'UK', to: 'DE', confirmed: false }] }],
    unverified: [], unchecked: [],
    details_listed: [{ area: 'marketing-seo', card: 'M02', options: ['setup_and_improvements'] }],
    details_not_listed: [{ area: 'marketing-seo', card: 'M02', options: ['ongoing_support'] }],
  };

  it('nennt jede gerichtete Strecke fuer sich: bestaetigt oder keine Freigabe hinterlegt', () => {
    render(<MatchBasis basis={basis} />);
    const text = screen.getByTestId('match-basis').textContent ?? '';
    expect(text).toContain('matchBasis.routeConfirmed');
    expect(text).toContain('matchBasis.routeNone');
  });

  it('eine von zwei Strecken ist ein Teil, kein Haken — und zaehlt als teilweise bestaetigt', () => {
    expect(coverageLine(basis, ((k: string, o?: Record<string, unknown>) => `${k}${o ? JSON.stringify(o) : ''}`) as never))
      .toBe('results:matchBasis.confirmedCountOne{"n":0,"total":1} · results:matchBasis.partlyCount{"count":1}');
    const all = { ...basis, items: [{ ...basis.items[0], routes: [{ from: 'DE', to: 'UK', confirmed: true }] }] };
    expect(coverageLine(all, ((k: string, o?: Record<string, unknown>) => `${k}${o ? JSON.stringify(o) : ''}`) as never))
      .toContain('results:matchBasis.baseCountOne{"n":1,"total":1} · results:matchBasis.countNotListed');
    // Ohne offenes Detail bleibt es bei "bestaetigt".
    expect(coverageLine({ ...all, details_not_listed: undefined }, ((k: string, o?: Record<string, unknown>) => `${k}${o ? JSON.stringify(o) : ''}`) as never))
      .toBe('results:matchBasis.confirmedCountOne{"n":1,"total":1}');
  });

  it('Anbieterwechsel: zeigt die Selbstauskunft nur, wenn danach gefragt wurde', () => {
    const { unmount } = render(<MatchBasis basis={basis} />);
    expect(screen.queryByTestId('match-takeover')).toBeNull();
    unmount();
    const { unmount: u2 } = render(<MatchBasis basis={{ ...basis, takeover: 'yes' }} />);
    expect(screen.getByTestId('match-takeover').textContent).toContain('matchBasis.takeoverYes');
    expect(screen.getByTestId('match-takeover').textContent).toContain('matchBasis.takeoverSub');
    u2();
    render(<MatchBasis basis={{ ...basis, takeover: 'not_stated' }} />);
    expect(screen.getByTestId('match-takeover').textContent).toContain('matchBasis.takeoverNotStated');
    expect(screen.getByTestId('match-takeover').textContent).not.toContain('matchBasis.takeoverSub');
  });

  it('trennt hinterlegte von nicht hinterlegten Angaben und sagt, dass das keine Ablehnung ist', () => {
    render(<MatchBasis basis={basis} />);
    expect(screen.getByTestId('match-details-listed')).toBeTruthy();
    expect(screen.getByTestId('match-details-not-listed').textContent).toContain('matchBasis.detailsNotListedSub');
    expect(screen.queryByTestId('match-unchecked')).toBeNull();
  });
});

describe('prioritiesCoveredBy', () => {
  const law = (domain: string, severity: SearchLaw['severity']) => ({ domain, severity } as SearchLaw);
  const laws = [law('tax-vat', 'critical'), law('tax-vat', 'critical'), law('tax-vat', 'high'), law('data-privacy', 'critical'), law('tax-vat', 'low')];

  it('zaehlt nur Pflichten in abgedeckten Bereichen, nach Stufe', () => {
    expect(prioritiesCoveredBy(laws, laws.map(() => ({})), BASE)).toEqual({ immediate: 2, high: 1, low: 1 });
  });

  it('"On the radar" zaehlt nicht', () => {
    expect(prioritiesCoveredBy(laws, [{}, { radar: true }, {}, {}, { radar: true }], BASE)).toEqual({ immediate: 1, high: 1 });
  });

  it('Live-Format: domain als Engine-Enum, PRODUCT getrennt nach Subdomain', () => {
    const live = [
      { id: 'tax-vat-registration', domain: 'TAX', severity: 'critical' },
      { id: 'prod-safety', domain: 'PRODUCT', severity: 'high' },
      { id: 'prod-packaging', domain: 'PRODUCT', severity: 'medium' },
    ] as SearchLaw[];
    const verpackung = { match_basis: { country: 'DE', country_covered: true, domains_requested: ['product-packaging'], domains_matched: ['product-packaging'] } };
    const produkt = { match_basis: { country: 'DE', country_covered: true, domains_requested: ['product-compliance'], domains_matched: ['product-compliance'] } };
    expect(prioritiesCoveredBy(live, live.map(() => ({})), BASE)).toEqual({ immediate: 1 });
    expect(prioritiesCoveredBy(live, live.map(() => ({})), verpackung)).toEqual({ medium: 1 });
    expect(prioritiesCoveredBy(live, live.map(() => ({})), produkt)).toEqual({ high: 1 });
  });

  it('erledigt oder nicht zutreffend zaehlt nicht', () => {
    const live = [
      { id: 'a', domain: 'TAX', severity: 'critical' },
      { id: 'b', domain: 'TAX', severity: 'high' },
    ] as SearchLaw[];
    expect(prioritiesCoveredBy(live, live.map(() => ({})), BASE, new Set(['a']))).toEqual({ high: 1 });
  });

  it('ohne match_basis: nichts', () => {
    expect(prioritiesCoveredBy(laws, laws.map(() => ({})), { match_basis: undefined })).toEqual({});
  });
});

// ─── Match-Basis · Wizard Build 2 ────────────────────────────────────────────
// Je geprueftem Markt und je angefragter Leistung. Eine Freigabe im Bereich
// ist keine Freigabe der Leistung, Teilabdeckung steht als solche da, und eine
// Leistung ohne Leistungscode ist weder abgedeckt noch Luecke.
describe('MatchBasis · je Leistung und Markt', () => {
  const basis = {
    country: 'DE', country_covered: true, domains_requested: ['tax-vat', 'data-privacy'], domains_matched: ['tax-vat'],
    markets_requested: ['DE', 'FR'], markets_covered: ['DE'],
    items: [
      { kind: 'service', area: 'tax-vat', card: 'T01', option: 'tax_registration', markets: ['DE', 'FR'] },
      { kind: 'service', area: 'tax-vat', card: 'T01', option: 'returns_and_ongoing_support', markets: ['DE'] },
      { kind: 'area', area: 'data-privacy', markets: [] },
    ],
    unverified: [{ area: 'tax-vat', card: 'T01', option: 'review_and_advice' }],
  } as NonNullable<AnonProvider['match_basis']>;

  it('nennt jeden Markt einzeln, mit und ohne Freigabe', () => {
    render(<MatchBasis basis={basis} />);
    expect(screen.getByText(/matchBasis\.marketIn/)).toBeInTheDocument();
    expect(screen.getByText(/matchBasis\.marketNotIn/)).toBeInTheDocument();
  });

  it('volle, teilweise und fehlende Abdeckung sind drei verschiedene Zeilen', () => {
    render(<MatchBasis basis={basis} />);
    const rows = screen.getByTestId('match-basis').querySelectorAll('ul')[1].querySelectorAll('li');
    expect(rows).toHaveLength(3);
    expect(rows[0].textContent).toContain('✓');
    expect(rows[0].textContent).toContain('matchBasis.cellAll');
    expect(rows[1].querySelector('[data-state="partial"]')).not.toBeNull();
    expect(rows[1].textContent).not.toContain('✓');
    expect(rows[1].textContent).toContain('matchBasis.partApproved');
    expect(rows[1].textContent).toContain('matchBasis.partNone');
    expect(rows[2].textContent).toContain('–');
    expect(rows[2].textContent).toContain('matchBasis.cellNone');
  });

  it('zaehlt die bestaetigten unter allen genannten Leistungen', () => {
    // Drei genannte Leistungen (zwei mit Code, eine ohne), eine in allen Maerkten bestaetigt.
    render(<MatchBasis basis={basis} />);
    const line = screen.getByTestId('match-confirmed-count');
    expect(line.textContent).toContain('matchBasis.confirmedCountMarkets');
    expect(line.textContent).toContain('"n":1');
    expect(line.textContent).toContain('"total":3');
  });

  it('eine genannte Leistung ohne Freigabe: "keine Freigabe hinterlegt", Zaehlzeile "0 von 1"', () => {
    const item = { kind: 'service' as const, area: 'tax-vat', card: 'T01', option: 'tax_registration', markets: [], area_markets: [] };
    render(<MatchBasis basis={{ ...basis, markets_requested: ['DE'], markets_covered: ['DE'], items: [item], unverified: [] }} />);
    const row = screen.getByTestId('match-basis').querySelectorAll('ul')[1].querySelector('li')!;
    expect(row.textContent).toContain('matchBasis.serviceNone');
    const line = screen.getByTestId('match-confirmed-count');
    expect(line.textContent).toContain('matchBasis.confirmedCountOne');
    expect(line.textContent).toContain('"n":0');
  });

  // Befunde der Fachpruefung (14.12.2026).
  it('offenes Detail: "Basisleistung bestaetigt" und das Detail steht beim Zaehler', () => {
    const item = { kind: 'service' as const, area: 'legal-advisory', card: 'J01', option: 'contracts_and_agreements', markets: ['UK'], area_markets: [] };
    const pair = { area: 'legal-advisory', card: 'J03_contracts_and_agreements_customer_or_supplier', options: ['create_new_documents'], with: { card: 'J06', option: 'customer_or_supplier' } };
    render(<MatchBasis basis={{ ...basis, markets_requested: ['UK'], markets_covered: ['UK'], items: [item], unverified: [], details_not_listed: [pair] }} />);
    const line = screen.getByTestId('match-confirmed-count');
    expect(line.textContent).toContain('matchBasis.baseCountOne');
    expect(line.textContent).not.toContain('matchBasis.confirmedCountOne');
    expect(line.textContent).toContain('matchBasis.countNotListed');
    // Das Paar steht als Paar da: Vertragsart und Handlung zusammen.
    expect(screen.getByTestId('match-details-not-listed').textContent).toMatch(/J06.*customer_or_supplier.*: .*create_new_documents/);
  });

  // Befunde der Fachpruefung (16.12.2026).
  it('Paar aus Vertragsart und Handlung: die Vertragsart steht nur einmal davor', () => {
    const item = { kind: 'service' as const, area: 'legal-advisory', card: 'J01', option: 'contracts_and_agreements', markets: ['UK'], area_markets: [] };
    const pair = { area: 'legal-advisory', card: 'J03_contracts_and_agreements_employment_or_contractor', options: ['review_existing_documents'], with: { card: 'J06', option: 'employment_or_contractor' } };
    render(<MatchBasis basis={{ ...basis, markets_requested: ['UK'], markets_covered: ['UK'], items: [item], unverified: [], details_listed: [pair] }} />);
    const text = screen.getByTestId('match-details-listed').textContent ?? '';
    expect(text.match(/employment_or_contractor/g)).toHaveLength(1);
    expect(text).not.toContain('topicAnswer');
    expect(text).toContain('review_existing_documents');
  });

  it('Zollanmeldung: das gewaehlte Land steht je Richtung da, nie "Land offen"', () => {
    const directions = [{ direction: 'export' as const, countries: ['DE'] }, { direction: 'import' as const, countries: ['UK'] }];
    render(<MatchBasis basis={{ ...basis, markets_requested: ['DE', 'UK'], markets_covered: ['DE'],
      items: [{ kind: 'service', area: 'logistics-customs', card: 'GX_clearance', option: 'customs_declarations', markets: ['DE'], area_markets: [], directions }],
      unverified: [{ area: 'logistics-customs', card: 'GX_clearance', option: 'customs_declarations', countries: ['DE', 'UK'], directions }] }} />);
    // Bestaetigte Zeile: die Richtung ist gesondert als nicht bestaetigt gekennzeichnet.
    const note = screen.getByTestId('match-directions').textContent ?? '';
    expect(note).toContain('matchBasis.directionsNote');
    expect(note).toContain('matchBasis.direction.export');
    expect(note).toContain('matchBasis.direction.import');
    const box = screen.getByTestId('match-unverified').textContent ?? '';
    expect(box).toContain('matchBasis.unverifiedIn');
    expect(box).not.toContain('matchBasis.unverifiedCountryOpen');
  });

  it('Zollvertretung: Richtung genannt, Land offen — beides steht da', () => {
    render(<MatchBasis basis={{ ...basis, markets_requested: ['UK'], markets_covered: [], items: [],
      unverified: [{ area: 'logistics-customs', card: 'GX_clearance', option: 'customs_representation', country_open: true, directions: [{ direction: 'import', countries: [] }] }] }} />);
    const box = screen.getByTestId('match-unverified').textContent ?? '';
    expect(box).toContain('matchBasis.unverifiedCountryOpen');
    expect(box).toContain('matchBasis.directionOnly.import');
  });

  it('ohne offenes Detail bleibt es bei "bestaetigt"', () => {
    const item = { kind: 'service' as const, area: 'legal-advisory', card: 'J01', option: 'contracts_and_agreements', markets: ['UK'], area_markets: [] };
    render(<MatchBasis basis={{ ...basis, markets_requested: ['UK'], markets_covered: ['UK'], items: [item], unverified: [] }} />);
    expect(screen.getByTestId('match-confirmed-count').textContent).toContain('matchBasis.confirmedCountOne');
  });

  it('eine bestaetigte Strecke: keine Zeile "Keine Freigabe" fuer ihr Abgangsland', () => {
    const item = { kind: 'service' as const, area: 'logistics-customs', card: 'G04', option: 'parcel_courier', markets: [], routes: [{ from: 'DE', to: 'UK', confirmed: true }] };
    const { unmount } = render(<MatchBasis basis={{ ...basis, markets_requested: ['DE'], markets_covered: [], items: [item], unverified: [] }} />);
    expect(screen.getByTestId('match-basis').textContent).not.toContain('matchBasis.marketNotIn');
    unmount();
    // Ohne bestaetigte Strecke bleibt die Zeile stehen.
    render(<MatchBasis basis={{ ...basis, markets_requested: ['DE'], markets_covered: [], items: [{ ...item, routes: [{ from: 'DE', to: 'UK', confirmed: false }] }], unverified: [] }} />);
    expect(screen.getByTestId('match-basis').textContent).toContain('matchBasis.marketNotIn');
  });

  it('Absatzmarkt ausserhalb der genannten Laender: neutral, nicht "keine Freigabe" (Nachtest 64007f4b)', () => {
    // COR04: Jahresabschluss in DE gefragt, Absatzmarkt US.
    const filing = { kind: 'service' as const, area: 'corporate', card: 'C04', option: 'annual_filings', markets: ['DE'], asked: ['DE'] };
    const { unmount } = render(<MatchBasis basis={{ ...basis, markets_requested: ['DE', 'US'], markets_covered: ['DE'], items: [filing], unverified: [] }} />);
    let text = screen.getByTestId('match-basis').textContent!;
    expect(text).toContain('matchBasis.marketNotAsked');
    expect(text).not.toContain('matchBasis.marketNotIn');
    unmount();
    // Gilt eine Leistung fuer alle Absatzmaerkte, bleibt "keine Freigabe" stehen.
    render(<MatchBasis basis={{ ...basis, markets_requested: ['DE', 'US'], markets_covered: ['DE'], items: [filing, { kind: 'area' as const, area: 'tax-vat', markets: ['DE'] }], unverified: [] }} />);
    text = screen.getByTestId('match-basis').textContent!;
    expect(text).toContain('matchBasis.marketNotIn');
  });

  it('eigene Laender des Bereichs: geprueft wird gegen sie, und sie stehen beim Namen', () => {
    // Anfrage-Markt DE, Registrierung aber fuer FR gefragt: die Freigabe in DE bestaetigt nichts.
    const missing = { kind: 'service' as const, area: 'tax-vat', card: 'T01', option: 'tax_registration', markets: [], area_markets: [], asked: ['FR'] };
    const { unmount } = render(<MatchBasis basis={{ ...basis, markets_requested: ['DE'], markets_covered: ['DE'], items: [missing], unverified: [] }} />);
    let row = screen.getByTestId('match-basis').querySelectorAll('ul')[1].querySelector('li')!;
    expect(row.textContent).toContain('matchBasis.partNone');
    expect(row.textContent).not.toContain('matchBasis.serviceNone');
    expect(screen.getByTestId('match-confirmed-count').textContent).toContain('"n":0');
    unmount();
    const there = { ...missing, markets: ['FR'] };
    render(<MatchBasis basis={{ ...basis, markets_requested: ['DE'], markets_covered: ['DE'], items: [there], unverified: [] }} />);
    row = screen.getByTestId('match-basis').querySelectorAll('ul')[1].querySelector('li')!;
    expect(row.textContent).toContain('matchBasis.partApproved');
    expect(screen.getByTestId('match-confirmed-count').textContent).toContain('"n":1');
  });

  it('Logistik je Leistung: eigenes Land, offenes Land und ungepruefte Strecke stehen dabei', () => {
    render(<MatchBasis basis={{ ...basis, items: [{ kind: 'area', area: 'logistics-customs', markets: ['GB'], asked: ['GB', 'US'] }], unverified: [
      { area: 'logistics-customs', card: 'G06', option: 'storage', countries: ['GB'] },
      { area: 'logistics-customs', card: 'G06', option: 'returns_handling', country_open: true },
      { area: 'logistics-customs', card: 'G01', option: 'shipping_freight', route: true },
    ] }} />);
    const box = screen.getByTestId('match-unverified').textContent ?? '';
    expect(box).toContain('matchBasis.unverifiedIn');
    expect(box).toContain('matchBasis.unverifiedCountryOpen');
    expect(box).toContain('matchBasis.unverifiedRoute');
    // Freigabe nur im Lagerland: die Zeile nennt, wo sie fehlt.
    expect(screen.getByTestId('match-basis').textContent).toContain('matchBasis.partNone');
  });

  it('nicht pruefbare Angaben stehen getrennt, auch neben einer bestaetigten Leistung', () => {
    const ok = { kind: 'service' as const, area: 'data-privacy', card: 'D01', option: 'privacy_review_and_advice', markets: ['DE'], area_markets: [] };
    render(<MatchBasis basis={{ ...basis, markets_requested: ['DE'], markets_covered: ['DE'], items: [ok], unverified: [], unchecked: [{ area: 'data-privacy', card: 'D02', options: ['employees_or_job_applicants'] }] }} />);
    expect(screen.getByTestId('match-unchecked').textContent).toContain('matchBasis.uncheckedTitle');
    expect(screen.getByTestId('match-confirmed-count').textContent).toContain('"n":1');
  });

  it('ohne genannte Leistung gibt es keine Zaehlzeile', () => {
    render(<MatchBasis basis={{ ...basis, items: [{ kind: 'area', area: 'tax-vat', markets: ['DE'] }], unverified: [] }} />);
    expect(screen.queryByTestId('match-confirmed-count')).toBeNull();
  });

  it('eine Leistung ohne Code steht getrennt und nie als Zeile mit Haken', () => {
    render(<MatchBasis basis={basis} />);
    const box = screen.getByTestId('match-unverified');
    expect(box.textContent).toContain('q_T01_review_and_advice');
    expect(box.textContent).toContain('matchBasis.unverifiedSub');
    expect(box.textContent).not.toContain('✓');
  });

  it('Bereichsfreigabe ohne bestaetigte Leistung: eigener Zustand, kein Haken und kein Strich', () => {
    const item = { kind: 'service' as const, area: 'tax-vat', card: 'T01', option: 'tax_registration', markets: [], area_markets: ['DE'] };
    const { unmount } = render(<MatchBasis basis={{ ...basis, items: [item], unverified: [] }} />);
    let row = screen.getByTestId('match-basis').querySelectorAll('ul')[1].querySelector('li')!;
    expect(row.querySelector('[data-state="unconfirmed"]')).not.toBeNull();
    expect(row.textContent).not.toContain('✓');
    expect(row.textContent).toContain('matchBasis.partArea');
    expect(row.textContent).toContain('matchBasis.partNone');
    unmount();
    // Ein Markt: der Satz steht ohne Laenderliste.
    render(<MatchBasis basis={{ ...basis, markets_requested: ['DE'], markets_covered: ['DE'], items: [item], unverified: [] }} />);
    row = screen.getByTestId('match-basis').querySelectorAll('ul')[1].querySelector('li')!;
    expect(row.textContent).toContain('matchBasis.cellAreaOnly');
    expect(row.querySelector('[data-state="unconfirmed"]')).not.toBeNull();
  });

  it('ein Markt: kein Zusatz unter der Zeile, der Haken sagt es allein', () => {
    render(<MatchBasis basis={{ ...basis, markets_requested: ['DE'], markets_covered: ['DE'], items: [{ kind: 'area', area: 'tax-vat', markets: ['DE'] }], unverified: [] }} />);
    expect(screen.queryByText(/matchBasis\.cell/)).toBeNull();
    expect(screen.queryByTestId('match-unverified')).toBeNull();
  });

  it('aeltere Antwort ohne Aufschluesselung: Markt und Bereiche wie bisher', () => {
    render(<MatchBasis basis={{ country: 'DE', country_covered: true, domains_requested: ['tax-vat'], domains_matched: ['tax-vat'] }} />);
    expect(screen.getByText(/matchBasis\.market\{/)).toBeInTheDocument();
    expect(screen.queryByTestId('match-basis')).toBeNull();
  });
});
