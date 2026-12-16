import { useEffect, useState } from 'react';
import { Bell, BellRing, Plus, Trash2, X } from 'lucide-react';
import type {
  Account,
  AppSettings,
  Holiday,
  NotificationSettings,
  RecurringRule,
  SchoolTerm,
} from '../types/finance';
import { RulesEditor } from './RulesEditor';

interface SettingsModalProps {
  settings: AppSettings;
  accounts: Account[];
  todayKey: string;
  onNotificationsChange: (notifications: NotificationSettings) => void;
  onTermsChange: (terms: SchoolTerm[]) => void;
  onHolidaysChange: (holidays: Holiday[]) => void;
  onRulesChange: (rules: RecurringRule[]) => void;
  onClose: () => void;
}

type SettingsTab = 'reminders' | 'terms' | 'holidays' | 'rules';
type PermissionState = NotificationPermission | 'unsupported';

const TABS: Array<{ id: SettingsTab; label: string }> = [
  { id: 'reminders', label: 'Reminders' },
  { id: 'terms', label: 'Terms' },
  { id: 'holidays', label: 'Holidays' },
  { id: 'rules', label: 'Rules' },
];

const INPUT_CLASS =
  'min-w-0 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 outline-none focus:border-emerald-500 [color-scheme:dark]';

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function readPermission(): PermissionState {
  if (typeof Notification === 'undefined') return 'unsupported';
  return Notification.permission;
}

function RemindersSection({
  notifications,
  onChange,
}: {
  notifications: NotificationSettings;
  onChange: (notifications: NotificationSettings) => void;
}) {
  const [permission, setPermission] = useState<PermissionState>(() => readPermission());
  const [message, setMessage] = useState('');

  async function requestPermission() {
    if (typeof Notification === 'undefined') {
      setMessage('This browser does not support notifications.');
      return;
    }
    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      setMessage(
        result === 'granted'
          ? 'Browser notifications are on.'
          : result === 'denied'
            ? 'Blocked. Allow notifications for this site in your browser settings.'
            : 'Permission was not given yet.',
      );
    } catch {
      setPermission(readPermission());
      setMessage('Could not ask for permission.');
    }
  }

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <Bell className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            Reminders
          </h3>
          <p className="mt-1 text-xs text-slate-400">A midday check and a day-end check.</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={notifications.enabled}
          aria-label="Reminders on"
          onClick={() => {
            onChange({ ...notifications, enabled: !notifications.enabled });
            setMessage('');
          }}
          className={`relative h-7 w-12 shrink-0 rounded-full transition ${
            notifications.enabled ? 'bg-emerald-500' : 'bg-slate-700'
          }`}
        >
          <span
            className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-all ${
              notifications.enabled ? 'left-6' : 'left-1'
            }`}
          />
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1 text-xs font-medium text-slate-400">
          Midday time
          <input
            type="time"
            aria-label="Midday reminder time"
            value={notifications.middayTime}
            onChange={(event) => onChange({ ...notifications, middayTime: event.target.value })}
            className={INPUT_CLASS}
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-slate-400">
          Evening time
          <input
            type="time"
            aria-label="Evening reminder time"
            value={notifications.eveningTime}
            onChange={(event) => onChange({ ...notifications, eveningTime: event.target.value })}
            className={INPUT_CLASS}
          />
        </label>
      </div>

      <div className="rounded-2xl bg-slate-950/60 px-3 py-3">
        <p className="text-xs font-medium text-slate-400">Browser notifications</p>
        <p className="mt-0.5 text-sm font-semibold text-slate-100">
          {permission === 'unsupported'
            ? 'Not supported in this browser'
            : permission === 'granted'
              ? 'Allowed'
              : permission === 'denied'
                ? 'Blocked in browser settings'
                : 'Not asked yet'}
        </p>
        <button
          type="button"
          onClick={() => void requestPermission()}
          disabled={permission === 'granted' || permission === 'unsupported'}
          className="mt-2 flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-sm font-semibold text-emerald-200 transition hover:bg-emerald-500/25 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <BellRing className="h-4 w-4" aria-hidden="true" />
          {permission === 'granted' ? 'Notifications allowed' : 'Allow notifications'}
        </button>
        {message && (
          <p role="status" className="mt-2 text-xs font-medium text-amber-300">
            {message}
          </p>
        )}
      </div>

      <p className="text-xs leading-relaxed text-slate-500">
        BRETT is local-only right now. A reminder can fire only while BRETT is open, or installed
        and running in the background. True push when the app is closed needs a server (later).
      </p>
    </section>
  );
}

function TermsSection({
  terms,
  todayKey,
  onChange,
}: {
  terms: SchoolTerm[];
  todayKey: string;
  onChange: (terms: SchoolTerm[]) => void;
}) {
  function update(id: string, patch: Partial<SchoolTerm>) {
    onChange(terms.map((term) => (term.id === id ? { ...term, ...patch } : term)));
  }

  function addTerm() {
    const year = todayKey.slice(0, 4);
    onChange([
      ...terms,
      { id: makeId('term'), name: 'New term', start: `${year}-01-01`, end: `${year}-12-31` },
    ]);
  }

  return (
    <section className="flex flex-col gap-3">
      <p className="text-xs text-slate-500">
        School terms control allowance and school-day items. Dates are local and include both
        start and end days.
      </p>

      {terms.length === 0 && <p className="text-sm text-slate-400">No terms yet.</p>}

      <ul className="flex flex-col gap-2">
        {terms.map((term) => (
          <li
            key={term.id}
            className="flex flex-col gap-2 rounded-2xl border border-slate-800 bg-slate-900/70 p-3"
          >
            <div className="flex items-center gap-2">
              <input
                type="text"
                aria-label="Term name"
                maxLength={40}
                value={term.name}
                onChange={(event) => update(term.id, { name: event.target.value })}
                className={`${INPUT_CLASS} flex-1`}
              />
              <button
                type="button"
                onClick={() => onChange(terms.filter((item) => item.id !== term.id))}
                aria-label={`Delete term ${term.name}`}
                className="rounded-xl p-2 text-slate-500 transition hover:bg-rose-500/10 hover:text-rose-400"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1 text-xs font-medium text-slate-400">
                Start
                <input
                  type="date"
                  aria-label="Term start"
                  value={term.start}
                  onChange={(event) => update(term.id, { start: event.target.value })}
                  className={INPUT_CLASS}
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium text-slate-400">
                End
                <input
                  type="date"
                  aria-label="Term end"
                  value={term.end}
                  onChange={(event) => update(term.id, { end: event.target.value })}
                  className={INPUT_CLASS}
                />
              </label>
            </div>
            {term.start > term.end && (
              <p className="text-xs font-medium text-amber-300">Start date is after end date.</p>
            )}
          </li>
        ))}
      </ul>

      <button
        type="button"
        onClick={addTerm}
        className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm font-semibold text-slate-200 transition hover:border-slate-500"
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
        Add term
      </button>
    </section>
  );
}

function HolidaysSection({
  holidays,
  todayKey,
  onChange,
}: {
  holidays: Holiday[];
  todayKey: string;
  onChange: (holidays: Holiday[]) => void;
}) {
  function update(id: string, patch: Partial<Holiday>) {
    onChange(holidays.map((holiday) => (holiday.id === id ? { ...holiday, ...patch } : holiday)));
  }

  function addHoliday() {
    onChange([...holidays, { id: makeId('holiday'), date: todayKey, name: 'No classes' }]);
  }

  return (
    <section className="flex flex-col gap-3">
      <p className="text-xs text-slate-500">
        Holidays are days with no school inside a term. No school-day items appear on them.
      </p>

      {holidays.length === 0 && <p className="text-sm text-slate-400">No holidays yet.</p>}

      <ul className="flex flex-col gap-2">
        {holidays.map((holiday) => (
          <li
            key={holiday.id}
            className="flex items-center gap-2 rounded-2xl border border-slate-800 bg-slate-900/70 p-3"
          >
            <input
              type="date"
              aria-label="Holiday date"
              value={holiday.date}
              onChange={(event) => update(holiday.id, { date: event.target.value })}
              className={`${INPUT_CLASS} w-36 shrink-0`}
            />
            <input
              type="text"
              aria-label="Holiday name"
              maxLength={40}
              value={holiday.name}
              onChange={(event) => update(holiday.id, { name: event.target.value })}
              className={`${INPUT_CLASS} flex-1`}
            />
            <button
              type="button"
              onClick={() => onChange(holidays.filter((item) => item.id !== holiday.id))}
              aria-label={`Delete holiday ${holiday.name}`}
              className="rounded-xl p-2 text-slate-500 transition hover:bg-rose-500/10 hover:text-rose-400"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>

      <button
        type="button"
        onClick={addHoliday}
        className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm font-semibold text-slate-200 transition hover:border-slate-500"
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
        Add holiday
      </button>
    </section>
  );
}

export function SettingsModal({
  settings,
  accounts,
  todayKey,
  onNotificationsChange,
  onTermsChange,
  onHolidaysChange,
  onRulesChange,
  onClose,
}: SettingsModalProps) {
  const [tab, setTab] = useState<SettingsTab>('reminders');

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
    >
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="absolute inset-0 h-full w-full cursor-default"
        tabIndex={-1}
      />

      <div className="relative z-10 flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border border-slate-800 bg-slate-950 shadow-2xl sm:rounded-3xl">
        <div className="flex items-center justify-between border-b border-slate-800 p-5 pb-4">
          <h2 id="settings-title" className="text-lg font-bold text-slate-50">
            Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Settings"
            className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-4 gap-1 border-b border-slate-800 p-3">
          {TABS.map((option) => {
            const active = tab === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => setTab(option.id)}
                aria-pressed={active}
                className={`min-h-10 rounded-xl px-1 py-2 text-xs font-semibold transition ${
                  active ? 'bg-slate-700 text-slate-50' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        <div className="overflow-y-auto p-4 pb-6">
          {tab === 'reminders' && (
            <RemindersSection
              notifications={settings.notifications}
              onChange={onNotificationsChange}
            />
          )}
          {tab === 'terms' && (
            <TermsSection terms={settings.terms} todayKey={todayKey} onChange={onTermsChange} />
          )}
          {tab === 'holidays' && (
            <HolidaysSection
              holidays={settings.holidays}
              todayKey={todayKey}
              onChange={onHolidaysChange}
            />
          )}
          {tab === 'rules' && (
            <RulesEditor rules={settings.rules} accounts={accounts} onChange={onRulesChange} />
          )}
        </div>
      </div>
    </div>
  );
}
