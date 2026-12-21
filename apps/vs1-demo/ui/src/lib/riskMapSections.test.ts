import { describe, it, expect } from 'vitest';
import { sectionOf, sortInSection } from './riskMapSections';

describe('planned formation comes first (Beta feedback 11.12.2026)', () => {
  it('"Set up your company" leads the planned steps, whatever its area and priority', () => {
    const rows = [
      { evidence: 'likely' as const, phase: 'planned' as const, area: 'legal-advisory', severity: 'critical' as const, rowKey: 'legal-commercial-contracts@DE:planned' },
      { evidence: 'likely' as const, phase: 'planned' as const, area: 'tax-vat', severity: 'high' as const, rowKey: 'tax-vat-registration@DE:planned' },
      { evidence: 'likely' as const, phase: 'planned' as const, area: 'company-setup', severity: 'medium' as const, rowKey: 'corp-registration@DE:formation' },
    ];
    expect(sortInSection(rows).map((r) => r.rowKey)).toEqual(['corp-registration@DE:formation', 'legal-commercial-contracts@DE:planned', 'tax-vat-registration@DE:planned']);
    expect(sectionOf(rows[2])).toBe('planned');
  });
});
