import { describe, expect, it } from 'vitest';
import {
  blockEnd,
  formatActivity,
  formatAgeGroup,
  formatDate,
  formatDateTime,
  formatDayMonth,
  formatRelative,
  formatShortDateTime,
  shortId,
} from './format';

// 09:12 in Israel (UTC+3 in summer).
const MORNING = '2026-08-12T06:12:00Z';
const NOW = new Date('2026-08-12T15:00:00Z');

describe('admin formats', () => {
  it('writes dates and times in Israel time', () => {
    expect(formatDate(MORNING)).toBe('12.08.2026');
    expect(formatDayMonth(MORNING)).toBe('12.08');
    expect(formatDateTime(MORNING)).toBe('12.08.2026 09:12');
    expect(formatShortDateTime(MORNING)).toBe('12.08 09:12');
    // 23:30 UTC is already the next day in Israel.
    expect(formatDate('2026-08-12T23:30:00Z')).toBe('13.08.2026');
  });

  it('shows a dash for a missing or broken date', () => {
    expect(formatDate(null)).toBe('–');
    expect(formatDateTime('nonsense')).toBe('–');
    expect(formatRelative(undefined)).toBe('–');
  });

  it('says how long ago, with the Hebrew dual forms', () => {
    const ago = (days: number) => new Date(NOW.getTime() - days * 86_400_000).toISOString();
    expect(formatRelative(MORNING, NOW)).toBe('היום');
    expect(formatRelative(ago(1), NOW)).toBe('אתמול');
    expect(formatRelative(ago(2), NOW)).toBe('לפני יומיים');
    expect(formatRelative(ago(5), NOW)).toBe('לפני 5 ימים');
    expect(formatRelative(ago(30), NOW)).toBe('לפני חודש');
    expect(formatRelative(ago(65), NOW)).toBe('לפני חודשיים');
    expect(formatRelative(ago(400), NOW)).toBe('לפני שנה');
    expect(formatRelative(ago(800), NOW)).toBe('לפני שנתיים');
  });

  it('writes the last activity with the time', () => {
    expect(formatActivity(MORNING, NOW)).toBe('היום, 09:12');
    expect(formatActivity('2026-08-11T06:12:00Z', NOW)).toBe('אתמול, 09:12');
    expect(formatActivity('2026-08-01T06:12:00Z', NOW)).toBe('01.08.2026, 09:12');
  });

  it('shortens ids and age groups as drawn', () => {
    expect(shortId('a1b2c3d4-0000-4000-8000-00000000e5f6')).toBe('a1b2…f6');
    expect(shortId('abc')).toBe('abc');
    expect(formatAgeGroup('6-7')).toBe('6–7');
    expect(formatAgeGroup(null)).toBe('–');
  });

  it('adds the block length to now', () => {
    const now = Date.parse('2026-08-12T06:00:00Z');
    expect(blockEnd('24h', now)).toBe('2026-08-13T06:00:00.000Z');
    expect(blockEnd('7d', now)).toBe('2026-08-19T06:00:00.000Z');
    expect(blockEnd('30d', now)).toBe('2026-09-11T06:00:00.000Z');
  });
});
