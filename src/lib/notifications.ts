import type { NotificationSettings } from '../types/finance';
import { toDateKey } from './calendar';

/**
 * Local notifications at 12:00 and 21:00 (or the times in Settings).
 *
 * BRETT is local-only right now, so a reminder can fire only while the app is
 * open or installed and running. True background push needs a server later.
 */

export type NotificationSlot = 'midday' | 'evening';

/** Which slots were already sent today (local date key). */
export interface SentNotifications {
  dateKey: string;
  midday?: boolean;
  evening?: boolean;
}

export interface DueNotification {
  slot: NotificationSlot;
  dateKey: string;
  title: string;
  body: string;
}

const SENT_KEY = 'brett_notifications_v1';

/** "12:00" -> 720 minutes after local midnight. Bad input -> null. */
export function parseTimeToMinutes(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

function localMinutes(now: Date): number {
  return now.getHours() * 60 + now.getMinutes();
}

export function getNotificationMessage(
  slot: NotificationSlot,
  pendingCount: number,
): { title: string; body: string } {
  const count = Math.max(0, Math.floor(pendingCount));
  const items = `${count} expected item${count === 1 ? '' : 's'}`;

  if (slot === 'midday') {
    return {
      title: 'BRETT midday check',
      body:
        count === 0
          ? 'All expected items are checked. Nice.'
          : `${items} still need${count === 1 ? 's' : ''} a Confirm or Skip.`,
    };
  }

  return {
    title: 'BRETT day-end check',
    body:
      count === 0
        ? 'All caught up for today. Good night.'
        : `${items} still need${count === 1 ? 's' : ''} a Confirm or Skip before bed.`,
  };
}

/**
 * The notification that is due right now, or null.
 *
 * - Disabled -> null.
 * - Evening time reached -> evening only, if not yet sent today.
 * - Midday time reached (before evening) -> midday only, if not yet sent today.
 * - Once a slot is marked sent for the local date, it does not fire again
 *   that day. A new local date starts fresh.
 */
export function getDueNotification(
  now: Date,
  settings: NotificationSettings,
  pendingCount: number,
  sent: SentNotifications | null = null,
): DueNotification | null {
  if (!settings.enabled) return null;

  const dateKey = toDateKey(now);
  const sentToday: SentNotifications = sent && sent.dateKey === dateKey ? sent : { dateKey };
  const minutes = localMinutes(now);
  const middayMinutes = parseTimeToMinutes(settings.middayTime);
  const eveningMinutes = parseTimeToMinutes(settings.eveningTime);

  if (eveningMinutes !== null && minutes >= eveningMinutes && !sentToday.evening) {
    return {
      slot: 'evening',
      dateKey,
      ...getNotificationMessage('evening', pendingCount),
    };
  }

  const eveningPassed = eveningMinutes !== null && minutes >= eveningMinutes;
  if (
    !eveningPassed &&
    middayMinutes !== null &&
    minutes >= middayMinutes &&
    !sentToday.midday
  ) {
    return {
      slot: 'midday',
      dateKey,
      ...getNotificationMessage('midday', pendingCount),
    };
  }

  return null;
}

/** Record that a slot was sent for the given local date. */
export function markNotificationSent(
  sent: SentNotifications | null,
  slot: NotificationSlot,
  dateKey: string,
): SentNotifications {
  const base = sent && sent.dateKey === dateKey ? sent : { dateKey };
  return { ...base, [slot]: true };
}

export function loadSentNotifications(): SentNotifications | null {
  try {
    const raw = window.localStorage.getItem(SENT_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const value = parsed as Partial<SentNotifications>;
    if (typeof value.dateKey !== 'string') return null;
    return {
      dateKey: value.dateKey,
      ...(value.midday === true ? { midday: true } : {}),
      ...(value.evening === true ? { evening: true } : {}),
    };
  } catch {
    return null;
  }
}

export function saveSentNotifications(sent: SentNotifications): void {
  try {
    window.localStorage.setItem(SENT_KEY, JSON.stringify(sent));
  } catch {
    // Storage may be full or blocked. The timer still works in memory.
  }
}
