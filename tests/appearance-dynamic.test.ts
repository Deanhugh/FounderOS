import { describe, expect, test, vi } from 'vitest';

vi.mock('next/headers', () => ({
  cookies: () => {
    const err = new Error('Dynamic server usage: cookies');
    (err as Error & { digest: string }).digest = 'DYNAMIC_SERVER_USAGE';
    throw err;
  },
}));

import { getStoredAppearance, isDynamicServerError } from '@/lib/appearance-server';

describe('appearance cookie bailout', () => {
  test('a dynamic-server error from cookies() is rethrown, not swallowed', () => {
    expect(isDynamicServerError(Object.assign(new Error('x'), { digest: 'DYNAMIC_SERVER_USAGE' }))).toBe(true);
    expect(isDynamicServerError(new Error('outside a request'))).toBe(false);
    expect(() => getStoredAppearance()).toThrow(/Dynamic server usage/);
  });
});
