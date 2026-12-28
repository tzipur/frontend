import { afterEach, describe, expect, it } from 'vitest';
import { useRef } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useHistoryOverlay } from './useHistoryOverlay';

function Probe() {
  const [value, open, close] = useHistoryOverlay<string>('sheet');
  const location = useLocation();
  const navigate = useNavigate();
  const kept = useRef<() => void>(() => {});
  return (
    <div>
      <p data-testid="where">{`${location.pathname} ${value ?? 'none'}`}</p>
      <button type="button" onClick={() => open('actions')}>open actions</button>
      <button type="button" onClick={() => open('tags')}>open tags</button>
      <button type="button" onClick={close}>close</button>
      <button
        type="button"
        onClick={() => {
          close();
          close();
        }}
      >
        close twice
      </button>
      <button type="button" onClick={() => (kept.current = close)}>keep close</button>
      <button type="button" onClick={() => kept.current()}>run kept close</button>
      <button type="button" onClick={() => navigate(-1)}>back</button>
    </div>
  );
}

/** `behind`: the router's place in the browser history (shell.historyIndex) is past the first page. */
function renderProbe({ behind }: { behind: boolean }) {
  window.history.replaceState(behind ? { idx: 1 } : null, '');
  render(
    <MemoryRouter initialEntries={behind ? ['/before', '/library'] : ['/library']} initialIndex={behind ? 1 : 0}>
      <Routes>
        <Route path="*" element={<Probe />} />
      </Routes>
    </MemoryRouter>,
  );
}

const tap = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const where = () => screen.getByTestId('where').textContent;

afterEach(() => window.history.replaceState(null, ''));

describe('useHistoryOverlay (LIB 3.4)', () => {
  it('opens as an entry of its own: back closes it, and the page stays', () => {
    renderProbe({ behind: true });
    tap('open actions');
    expect(where()).toBe('/library actions');
    tap('back');
    expect(where()).toBe('/library none');
  });

  it('a sheet opened from another takes its entry, so one close shuts both', () => {
    renderProbe({ behind: true });
    tap('open actions');
    tap('open tags');
    expect(where()).toBe('/library tags');
    tap('close');
    expect(where()).toBe('/library none');
    // Closed already: closing again doesn't leave the page.
    tap('close');
    expect(where()).toBe('/library none');
  });

  it('goes back once, however many times close runs', () => {
    renderProbe({ behind: true });
    tap('open actions');
    tap('close twice');
    expect(where()).toBe('/library none');
  });

  it('a close kept from before back was pressed does nothing', () => {
    renderProbe({ behind: true });
    tap('open actions');
    tap('keep close');
    tap('back');
    tap('run kept close');
    expect(where()).toBe('/library none');
  });

  it('on the first page of the tab, closing clears it in place', () => {
    renderProbe({ behind: false });
    tap('open actions');
    tap('close');
    expect(where()).toBe('/library none');
  });
});
