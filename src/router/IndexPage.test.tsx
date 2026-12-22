import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { Suspense } from 'react';
import IndexPage from './IndexPage';
import { renderPage } from '../test/renderPage';

vi.mock('../pages/HomePage', () => ({ default: () => <p>landing</p> }));
vi.mock('../pages/Main', () => ({ default: () => <p>main page</p> }));

const renderIndex = (isLoggedIn: boolean) =>
  renderPage(
    <Suspense fallback={null}>
      <IndexPage />
    </Suspense>,
    { auth: { isLoggedIn } },
  );

describe('IndexPage', () => {
  it('opens the main page (18) for a signed-in parent', async () => {
    renderIndex(true);
    expect(await screen.findByText('main page')).toBeInTheDocument();
  });

  it('opens Landing (01) for a guest or no session', async () => {
    renderIndex(false);
    expect(await screen.findByText('landing')).toBeInTheDocument();
  });
});
