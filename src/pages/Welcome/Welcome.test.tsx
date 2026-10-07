import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen } from '@testing-library/react';
import { useEffect, type ReactNode } from 'react';
import Welcome from '.';
import { renderPage, t } from '../../test/renderPage';

// Swiper needs real layout. The stand-in renders every slide and gives the
// page a swiper whose slideNext fires onSlideChange, like the real one.
vi.mock('swiper/react', () => ({
  Swiper: ({ children, onSwiper, onSlideChange }: {
    children: ReactNode;
    onSwiper: (s: unknown) => void;
    onSlideChange: (s: { activeIndex: number }) => void;
  }) => {
    useEffect(() => {
      const swiper = {
        activeIndex: 0,
        slideNext() {
          swiper.activeIndex += 1;
          onSlideChange(swiper);
        },
      };
      onSwiper(swiper);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    return <div>{children}</div>;
  },
  SwiperSlide: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

const slides = t('welcome.slides', { returnObjects: true }) as Array<{ title: string; text: string }>;
const nextButton = () => screen.getByRole('button', { name: t('welcome.next') });

function renderWelcome() {
  return renderPage(<Welcome />, { path: '/welcome' });
}

describe('Welcome', () => {
  afterEach(() => { vi.restoreAllMocks(); });

  it('renders every onboarding slide with its picture', () => {
    renderWelcome();
    expect(slides).toHaveLength(3);
    for (const slide of slides) {
      expect(screen.getByRole('heading', { name: slide.title })).toBeInTheDocument();
      expect(screen.getByRole('img', { name: slide.title })).toBeInTheDocument();
    }
  });

  it('next moves through the slides and the last one offers start', () => {
    renderWelcome();
    fireEvent.click(nextButton());
    expect(nextButton()).toBeInTheDocument();
    fireEvent.click(nextButton());
    expect(screen.getByRole('button', { name: t('welcome.start') })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t('welcome.next') })).not.toBeInTheDocument();
  });

  it('next before the last slide neither finishes onboarding nor leaves', () => {
    renderWelcome();
    fireEvent.click(nextButton());
    expect(localStorage.getItem('has_seen_onboarding')).toBeNull();
    expect(screen.queryByTestId('location')).not.toBeInTheDocument();
  });

  it('start on the last slide remembers onboarding and goes home', () => {
    renderWelcome();
    fireEvent.click(nextButton());
    fireEvent.click(nextButton());
    fireEvent.click(screen.getByRole('button', { name: t('welcome.start') }));
    expect(localStorage.getItem('has_seen_onboarding')).toBe('true');
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/);
  });

  it('still goes home when storage refuses the write', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    renderWelcome();
    fireEvent.click(nextButton());
    fireEvent.click(nextButton());
    fireEvent.click(screen.getByRole('button', { name: t('welcome.start') }));
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/);
    expect(console.warn).toHaveBeenCalled();
  });

  it('moves to the next slide by itself after 10 seconds', () => {
    vi.useFakeTimers();
    renderWelcome();
    act(() => { vi.advanceTimersByTime(9_900); });
    expect(nextButton()).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(200); });
    act(() => { vi.advanceTimersByTime(10_000); });
    expect(screen.getByRole('button', { name: t('welcome.start') })).toBeInTheDocument();
  });

  it('never finishes onboarding by itself on the last slide', () => {
    vi.useFakeTimers();
    renderWelcome();
    // One step per act, so each slide change re-renders and arms the next timer.
    for (let i = 0; i < 6; i++) act(() => { vi.advanceTimersByTime(10_000); });
    expect(screen.getByRole('button', { name: t('welcome.start') })).toBeInTheDocument();
    expect(localStorage.getItem('has_seen_onboarding')).toBeNull();
    expect(screen.queryByTestId('location')).not.toBeInTheDocument();
  });
});
