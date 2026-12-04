import { describe, it, expect } from 'vitest';
import { buildLabel } from './BuildTag';

describe('BuildTag · nur auf Testumgebungen', () => {
  const sha = 'dc7a6d127d098400e8335e6ccd2a7fcba77f09dc';
  it('zeigt die kurze Kennung auf Beta und Staging', () => {
    expect(buildLabel({ sha, channel: 'beta' }, 'beta.complihub360.com')).toBe('dc7a6d12');
    expect(buildLabel({ sha }, 'staging.complihub360.com')).toBe('dc7a6d12');
  });
  it('zeigt nichts auf anderen Umgebungen, ohne Datei oder mit unbrauchbarem Inhalt', () => {
    expect(buildLabel({ sha }, 'complihub360.com')).toBeNull();
    expect(buildLabel({ sha }, 'localhost')).toBeNull();
    expect(buildLabel(null, 'beta.complihub360.com')).toBeNull();
    expect(buildLabel({ sha: '<html>' }, 'beta.complihub360.com')).toBeNull();
    expect(buildLabel({ sha: 42 }, 'staging.complihub360.com')).toBeNull();
  });
});
