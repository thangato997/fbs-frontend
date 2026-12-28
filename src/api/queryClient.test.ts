import { describe, expect, it } from 'vitest';
import { createAppQueryClient, shouldRetryQuery } from './queryClient';

describe('queryClient defaults and retry policy', () => {
  it('does not retry HTTP 4xx client errors', () => {
    expect(shouldRetryQuery(0, { status: 400 })).toBe(false);
    expect(shouldRetryQuery(0, { status: 404 })).toBe(false);
    expect(shouldRetryQuery(0, { status: 422 })).toBe(false);
  });

  it('retries HTTP 5xx and network errors exactly once', () => {
    expect(shouldRetryQuery(0, { status: 500 })).toBe(true);
    expect(shouldRetryQuery(1, { status: 500 })).toBe(false);
    expect(shouldRetryQuery(0, new Error('Network failure'))).toBe(true);
    expect(shouldRetryQuery(1, new Error('Network failure'))).toBe(false);
  });

  it('disables refetchOnWindowFocus by default and uses shouldRetryQuery', () => {
    const client = createAppQueryClient();
    const defaults = client.getDefaultOptions().queries;

    expect(defaults?.refetchOnWindowFocus).toBe(false);
    expect(defaults?.staleTime).toBe(60 * 1000);
    expect(defaults?.retry).toBe(shouldRetryQuery);
  });
});
