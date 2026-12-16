import { describe, expect, it } from 'vitest';
import type { NotificationSettings } from '../types/finance';
import {
  getDueNotification,
  getNotificationMessage,
  markNotificationSent,
  parseTimeToMinutes,
} from './notifications';

const settings: NotificationSettings = {
  enabled: true,
  middayTime: '12:00',
  eveningTime: '21:00',
};

/** Local date helper so tests do not depend on the machine timezone. */
function local(year: number, month: number, day: number, hour: number, minute = 0): Date {
  return new Date(year, month - 1, day, hour, minute, 0, 0);
}

describe('parseTimeToMinutes', () => {
  it('reads valid 24-hour times', () => {
    expect(parseTimeToMinutes('00:00')).toBe(0);
    expect(parseTimeToMinutes('12:00')).toBe(720);
    expect(parseTimeToMinutes('21:00')).toBe(1260);
    expect(parseTimeToMinutes('9:05')).toBe(545);
  });

  it('returns null for bad input', () => {
    expect(parseTimeToMinutes('')).toBeNull();
    expect(parseTimeToMinutes('24:00')).toBeNull();
    expect(parseTimeToMinutes('12:60')).toBeNull();
    expect(parseTimeToMinutes('noon')).toBeNull();
  });
});

describe('getDueNotification', () => {
  it('returns null when notifications are disabled', () => {
    const off = { ...settings, enabled: false };
    expect(getDueNotification(local(2026, 12, 16, 12, 0), off, 2)).toBeNull();
    expect(getDueNotification(local(2026, 12, 16, 21, 0), off, 2)).toBeNull();
  });

  it('returns null before the midday time', () => {
    expect(getDueNotification(local(2026, 12, 16, 8, 0), settings, 2)).toBeNull();
    expect(getDueNotification(local(2026, 12, 16, 11, 59), settings, 2)).toBeNull();
  });

  it('fires the midday message at 12:00 local time', () => {
    const due = getDueNotification(local(2026, 12, 16, 12, 0), settings, 2);
    expect(due).toEqual({
      slot: 'midday',
      dateKey: '2026-12-16',
      ...getNotificationMessage('midday', 2),
    });
    expect(due?.title).toBe('BRETT midday check');
    expect(due?.body).toContain('2 expected items');
  });

  it('keeps the midday slot due until it is marked sent', () => {
    const now = local(2026, 12, 16, 15, 30);
    const due = getDueNotification(now, settings, 1);
    expect(due?.slot).toBe('midday');

    const sent = markNotificationSent(null, 'midday', '2026-12-16');
    expect(getDueNotification(now, settings, 1, sent)).toBeNull();
    // Still nothing before 21:00.
    expect(getDueNotification(local(2026, 12, 16, 20, 59), settings, 1, sent)).toBeNull();
  });

  it('fires the evening message at 21:00 local time, once', () => {
    const sentMidday = markNotificationSent(null, 'midday', '2026-12-16');
    const due = getDueNotification(local(2026, 12, 16, 21, 0), settings, 3, sentMidday);
    expect(due).toEqual({
      slot: 'evening',
      dateKey: '2026-12-16',
      ...getNotificationMessage('evening', 3),
    });
    expect(due?.title).toBe('BRETT day-end check');
    expect(due?.body).toContain('3 expected items');

    const sentBoth = markNotificationSent(sentMidday, 'evening', '2026-12-16');
    expect(getDueNotification(local(2026, 12, 16, 21, 0), settings, 3, sentBoth)).toBeNull();
    expect(getDueNotification(local(2026, 12, 16, 23, 59), settings, 3, sentBoth)).toBeNull();
  });

  it('fires only the evening message if both times already passed today', () => {
    const due = getDueNotification(local(2026, 12, 16, 22, 15), settings, 0);
    expect(due?.slot).toBe('evening');

    const sentEvening = markNotificationSent(null, 'evening', '2026-12-16');
    // Midday is not fired late after the evening slot.
    expect(getDueNotification(local(2026, 12, 16, 22, 16), settings, 0, sentEvening)).toBeNull();
  });

  it('starts fresh on the next local day', () => {
    const sentYesterday = { dateKey: '2026-12-15', midday: true, evening: true };
    expect(getDueNotification(local(2026, 12, 16, 11, 0), settings, 1, sentYesterday)).toBeNull();
    const due = getDueNotification(local(2026, 12, 16, 12, 0), settings, 1, sentYesterday);
    expect(due?.slot).toBe('midday');
    expect(due?.dateKey).toBe('2026-12-16');
  });

  it('uses custom times from Settings', () => {
    const custom: NotificationSettings = {
      enabled: true,
      middayTime: '13:30',
      eveningTime: '22:15',
    };
    expect(getDueNotification(local(2026, 12, 16, 13, 29), custom, 1)).toBeNull();
    expect(getDueNotification(local(2026, 12, 16, 13, 30), custom, 1)?.slot).toBe('midday');
    expect(getDueNotification(local(2026, 12, 16, 22, 14), custom, 1)?.slot).toBe('midday');
    expect(getDueNotification(local(2026, 12, 16, 22, 15), custom, 1)?.slot).toBe('evening');
  });

  it('ignores a bad time string for that slot', () => {
    const badMidday: NotificationSettings = { ...settings, middayTime: 'noon' };
    expect(getDueNotification(local(2026, 12, 16, 12, 0), badMidday, 1)).toBeNull();
    expect(getDueNotification(local(2026, 12, 16, 21, 0), badMidday, 1)?.slot).toBe('evening');

    // A bad evening time is ignored, so only the midday slot can still fire (once).
    const badEvening: NotificationSettings = { ...settings, eveningTime: '25:00' };
    const sentMidday = markNotificationSent(null, 'midday', '2026-12-16');
    expect(getDueNotification(local(2026, 12, 16, 21, 0), badEvening, 1, sentMidday)).toBeNull();
    expect(getDueNotification(local(2026, 12, 16, 12, 0), badEvening, 1)?.slot).toBe('midday');
  });
});

describe('notification messages', () => {
  it('uses singular and plural wording', () => {
    expect(getNotificationMessage('midday', 1).body).toBe(
      '1 expected item still needs a Confirm or Skip.',
    );
    expect(getNotificationMessage('midday', 2).body).toBe(
      '2 expected items still need a Confirm or Skip.',
    );
    expect(getNotificationMessage('evening', 1).body).toBe(
      '1 expected item still needs a Confirm or Skip before bed.',
    );
    expect(getNotificationMessage('evening', 0).body).toBe('All caught up for today. Good night.');
    expect(getNotificationMessage('midday', 0).body).toBe('All expected items are checked. Nice.');
  });
});
