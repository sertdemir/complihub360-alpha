import type { TodayArea } from '@ui/api/adminCockpit';
import { countsOf, newItems, nextStep } from './news';

const today = (inbox: Array<[string, number]>) => ({ inbox: inbox.map(([kind, count]) => ({ kind, count, to: '' })) }) as unknown as TodayArea;

describe('Mitteilungen', () => {
  it('meldet beim ersten Start nicht den ganzen Bestand', () => {
    expect(newItems(null, today([['invoices_overdue', 2]]))).toEqual([]);
  });
  it('meldet nur, was mehr geworden ist und Handeln braucht', () => {
    const before = countsOf(today([['invoices_overdue', 2], ['applications_new', 1]]));
    expect(newItems(before, today([['invoices_overdue', 2], ['applications_new', 5]]))).toEqual([]);
    expect(newItems(before, today([['invoices_overdue', 3], ['system_failing', 1]])).map((i) => i.kind)).toEqual(['invoices_overdue', 'system_failing']);
  });
  it('stellt Ausfälle vor alles andere', () => {
    expect(nextStep(today([['applications_new', 4], ['system_failing', 1]]))?.kind).toBe('system_failing');
    expect(nextStep(today([]))).toBeNull();
  });
});
