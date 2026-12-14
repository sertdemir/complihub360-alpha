import { describe, expect, it } from 'vitest';
import { isTestAccount } from './rulePreview';

describe('rulePreview · Testkonto', () => {
  it('nur app_metadata.test_account === true zaehlt', () => {
    expect(isTestAccount({ app_metadata: { test_account: true } })).toBe(true);
    expect(isTestAccount({ app_metadata: { test_account: 'true' } })).toBe(false);
    expect(isTestAccount({ app_metadata: {} })).toBe(false);
    expect(isTestAccount(null)).toBe(false);
    expect(isTestAccount(undefined)).toBe(false);
  });
  it('eine Kennzeichnung in user_metadata zaehlt nicht', () => {
    expect(isTestAccount({ user_metadata: { test_account: true } } as never)).toBe(false);
  });
});
