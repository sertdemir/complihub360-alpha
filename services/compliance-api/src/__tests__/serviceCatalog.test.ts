import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { catalogFrom, visibleServiceName, SERVICE_KEYWORDS, type CategoryRow } from '../serviceCatalog.js';

// ─── Leistungskatalog fuer die Auswahl (Befund P01, 28.11.2026) ──────────────
// Die Auswahl zeigt Namen, gespeichert wird der Katalogcode. Suchbegriffe
// gehoeren nur zu Codes, die es im Katalog gibt.

const ROWS: CategoryRow[] = [
    { code: 'tax-vat', parent_code: null, label_en: 'Tax and VAT', sort_order: 1 },
    { code: 'environment', parent_code: null, label_en: 'Environment and Substances', sort_order: 9 },
    { code: 'tax-vat.returns', parent_code: 'tax-vat', label_en: 'VAT returns', sort_order: 2 },
    { code: 'tax-vat.registrations', parent_code: 'tax-vat', label_en: 'VAT registrations', sort_order: 1 },
    { code: 'tax-vat.old', parent_code: 'tax-vat', label_en: 'Retired thing', sort_order: 3, active: false },
    { code: 'environment.weee', parent_code: 'environment', label_en: 'WEEE', sort_order: 1 },
];

describe('catalogFrom', () => {
    it('liefert Leistungen mit Namen, Bereich und Code in Katalogreihenfolge', () => {
        const c = catalogFrom(ROWS);
        expect(c.areas).toEqual([{ code: 'tax-vat', label: 'Tax and VAT' }, { code: 'environment', label: 'Environment and Substances' }]);
        expect(c.services.map((s) => s.code)).toEqual(['tax-vat.registrations', 'tax-vat.returns', 'environment.weee']);
        expect(c.services[1]).toMatchObject({ code: 'tax-vat.returns', area_code: 'tax-vat', area_label: 'Tax and VAT', label: 'VAT returns' });
        expect(c.services[1].keywords).toContain('vat return');
    });

    it('laesst stillgelegte Leistungen und Leistungen stillgelegter Bereiche weg', () => {
        expect(catalogFrom(ROWS).services.map((s) => s.code)).not.toContain('tax-vat.old');
        const ohne = catalogFrom(ROWS.map((r) => (r.code === 'environment' ? { ...r, active: false } : r)));
        expect(ohne.services.map((s) => s.code)).not.toContain('environment.weee');
    });

    it('ein Code ohne Suchbegriffe steht trotzdem in der Liste', () => {
        const c = catalogFrom(ROWS, {});
        expect(c.services).toHaveLength(3);
        expect(c.services[0].keywords).toEqual([]);
    });
});

describe('Suchbegriffe', () => {
    // Die Codes der Migration sind die Wahrheit: ein Suchbegriff fuer einen
    // Code, den es nicht gibt, waere toter Text, der niemandem auffaellt.
    const sql = readFileSync(fileURLToPath(new URL('../../../../supabase/migrations/20260920000000_provider_data_model.sql', import.meta.url)), 'utf8');
    // Nur Zeilen der Taxonomie: ('bereich.leistung', 'bereich', …) — der zweite
    // Wert ist der Bereich des ersten.
    const codes = new Set([...sql.matchAll(/\('(([a-z0-9-]+)\.[a-z0-9-]+)',\s*'\2'\s*,/g)].map((m) => m[1]));

    it('gehoeren nur zu Codes aus dem Katalog, und jeder Katalogcode hat welche', () => {
        expect(codes.size).toBeGreaterThan(40);
        expect(Object.keys(SERVICE_KEYWORDS).filter((k) => !codes.has(k))).toEqual([]);
        expect([...codes].filter((c) => !SERVICE_KEYWORDS[c]?.length)).toEqual([]);
    });

    it('sind klein geschrieben und ohne Dopplung je Code', () => {
        for (const [code, words] of Object.entries(SERVICE_KEYWORDS)) {
            expect(words.filter((w) => w !== w.toLowerCase()), code).toEqual([]);
            expect(new Set(words).size, code).toBe(words.length);
        }
    });
});

describe('visibleServiceName · nie ein Code in der Oberflaeche', () => {
    const labels = new Map([['tax-vat.returns', 'VAT returns']]);
    it('laesst einen echten Namen stehen', () => {
        expect(visibleServiceName({ service_name: 'EU VAT filing', service_code: 'tax-vat.returns' }, labels)).toBe('EU VAT filing');
    });
    it('ersetzt einen Namen, der nur den Code wiederholt, durch die Bezeichnung der Taxonomie', () => {
        expect(visibleServiceName({ service_name: 'tax-vat.returns', service_code: 'tax-vat.returns' }, labels)).toBe('VAT returns');
    });
    it('laesst den Eintrag fallen, wenn es keine lesbare Bezeichnung gibt', () => {
        expect(visibleServiceName({ service_name: 'tax-vat.returns', service_code: 'tax-vat.returns' })).toBeNull();
        expect(visibleServiceName({ service_name: 'epr.take-back', service_code: 'other' }, labels)).toBeNull();
        expect(visibleServiceName({ service_name: '', service_code: 'tax-vat.returns' }, new Map([['tax-vat.returns', 'tax-vat.returns']]))).toBeNull();
    });
});
