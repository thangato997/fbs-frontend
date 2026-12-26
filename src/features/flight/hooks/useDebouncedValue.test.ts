import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useDebouncedValue } from './useDebouncedValue';

describe('useDebouncedValue', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('only updates after the configured delay has elapsed', () => {
    const { result, rerender } = renderHook(({ value }) => useDebouncedValue(value, 300), {
      initialProps: { value: 'S' },
    });

    expect(result.current).toBe('S');

    rerender({ value: 'SG' });
    expect(result.current).toBe('S');

    act(() => {
      vi.advanceTimersByTime(299);
    });
    expect(result.current).toBe('S');

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current).toBe('SG');
  });

  it('restarts the timer when the value changes before the delay ends', () => {
    const { result, rerender } = renderHook(({ value }) => useDebouncedValue(value, 300), {
      initialProps: { value: '' },
    });

    rerender({ value: 'S' });
    act(() => {
      vi.advanceTimersByTime(200);
    });
    rerender({ value: 'SGN' });
    act(() => {
      vi.advanceTimersByTime(299);
    });
    expect(result.current).toBe('');

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current).toBe('SGN');
  });
});
