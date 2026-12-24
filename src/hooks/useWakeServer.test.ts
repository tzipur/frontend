import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { pingServer } from '../api/api';
import { useWakeServer } from './useWakeServer';

describe('useWakeServer', () => {
  beforeEach(() => {
    vi.mocked(pingServer).mockClear();
  });

  it('pings when the screen opens', () => {
    renderHook(() => useWakeServer());
    expect(pingServer).toHaveBeenCalledTimes(1);
  });

  it('pings again when the key changes, and not on other renders', () => {
    const { rerender } = renderHook(({ step }) => useWakeServer(step), { initialProps: { step: 1 } });
    rerender({ step: 1 });
    expect(pingServer).toHaveBeenCalledTimes(1);
    rerender({ step: 2 });
    expect(pingServer).toHaveBeenCalledTimes(2);
  });
});
