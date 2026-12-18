import { describe, it, expect } from 'vitest';
import { takeoverState } from '../takeover.js';

const rows = [
    { coverage_id: 'c1', service_code: 'tax-vat.registrations', area_code: 'tax' },
    { coverage_id: 'c2', service_code: 'tax-vat.returns', area_code: 'tax' },
    { coverage_id: 'c3', service_code: 'legal.contracts', area_code: 'legal' },
];

describe('takeoverState', () => {
    it('is yes when an asked service confirms', () => {
        const m = new Map([['c1', true], ['c2', null]]);
        expect(takeoverState(rows, m, ['tax'], new Set(['tax-vat.registrations']))).toBe('yes');
    });
    it('reads only the asked services when they are on file', () => {
        const m = new Map<string, boolean | null>([['c1', false], ['c3', true]]);
        expect(takeoverState(rows, m, ['tax'], new Set(['tax-vat.registrations']))).toBe('no');
    });
    it('falls back to the asked areas', () => {
        const m = new Map<string, boolean | null>([['c2', true], ['c3', false]]);
        expect(takeoverState(rows, m, ['tax'], new Set())).toBe('yes');
    });
    it('is not_stated when nothing is on file', () => {
        expect(takeoverState(rows, new Map(), ['tax'], new Set())).toBe('not_stated');
    });
    it('is no only when every relevant row declines', () => {
        const m = new Map<string, boolean | null>([['c1', false], ['c2', null]]);
        expect(takeoverState(rows, m, ['tax'], new Set())).toBe('not_stated');
        m.set('c2', false);
        expect(takeoverState(rows, m, ['tax'], new Set())).toBe('no');
    });
});
