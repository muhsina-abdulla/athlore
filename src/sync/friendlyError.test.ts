import { describe, expect, it } from 'vitest';

import { friendlySyncError } from '@/sync/friendlyError';

describe('friendlySyncError', () => {
  it('says offline when offline or on network errors', () => {
    expect(friendlySyncError(null, true)).toMatch(/offline/);
    expect(friendlySyncError('TypeError: Network request failed', false)).toMatch(/offline/);
  });
  it('explains a missing server function or table', () => {
    expect(friendlySyncError('PGRST202 no function', false)).toMatch(/server needs an update/);
    expect(friendlySyncError('could not find in the schema cache', false)).toMatch(/server needs an update/);
  });
  it('never echoes the raw message', () => {
    const out = friendlySyncError('Bearer secret-token-123', false);
    expect(out).not.toContain('secret');
    expect(out).toMatch(/safe on this phone/);
  });
});
