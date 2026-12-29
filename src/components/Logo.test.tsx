import { afterEach, describe, expect, it } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import Logo from './Logo';

describe('Logo', () => {
  afterEach(() => document.documentElement.classList.remove('dark'));

  it('is the blue bird in light mode', () => {
    render(<Logo alt="logo" />);
    expect(screen.getByAltText('logo').getAttribute('src')).toMatch(/tzipur_logo\.png$/);
  });

  it('is the white bird in dark mode, and follows a switch at once', async () => {
    document.documentElement.classList.add('dark');
    render(<Logo alt="logo" className="h-9" />);
    const logo = screen.getByAltText('logo');
    expect(logo.getAttribute('src')).toMatch(/tzipur_logo_white\.webp$/);
    expect(logo).toHaveClass('h-9');

    await act(async () => document.documentElement.classList.remove('dark'));
    expect(logo.getAttribute('src')).toMatch(/tzipur_logo\.png$/);
  });
});
