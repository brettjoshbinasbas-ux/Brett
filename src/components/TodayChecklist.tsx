import { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Flame,
  ListChecks,
  X,
} from 'lucide-react';
import type { Account, PlannedItem, RecurringRule } from '../types/finance';
import { parseDateKey } from '../lib/calendar';
import { formatMoney } from '../lib/money';

interface TodayChecklistProps {
  todayKey: string;
  /** Every planned item for today, any status. */
  todayItems: PlannedItem[];
  /** Pending items from earlier days. */
  overdueItems: PlannedItem[];
  rules: RecurringRule[];
  accounts: Account[];
  streakDays?: number;
  onPlanDays?: number;
  onConfirm: (itemId: string) => void;
  onSkip: (itemId: string) => void;
}

function formatDayLabel(dateKey: string): string {
  return parseDateKey(dateKey).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

function ItemActions({
  item,
  rule,
  onConfirm,
  onSkip,
  dayEnd,
}: {
  item: PlannedItem;
  rule: RecurringRule;
  onConfirm: (itemId: string) => void;
  onSkip: (itemId: string) => void;
  dayEnd?: boolean;
}) {
  const prefix = dayEnd ? 'Day-end ' : '';
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      <button
        type="button"
        onClick={() => onConfirm(item.id)}
        aria-label={`${prefix}Confirm ${rule.name}`}
        className="flex min-h-9 items-center gap-1 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 active:scale-95"
      >
        <Check className="h-3.5 w-3.5" aria-hidden="true" />
        Confirm
      </button>
      <button
        type="button"
        onClick={() => onSkip(item.id)}
        aria-label={`${prefix}Skip ${rule.name}`}
        className="flex min-h-9 items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-300 transition hover:border-slate-500 hover:text-white active:scale-95"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
        Skip
      </button>
    </div>
  );
}

function ItemRow({
  item,
  rule,
  accountName,
  onConfirm,
  onSkip,
  dayEnd,
  showDate,
}: {
  item: PlannedItem;
  rule: RecurringRule;
  accountName: string;
  onConfirm: (itemId: string) => void;
  onSkip: (itemId: string) => void;
  dayEnd?: boolean;
  showDate?: boolean;
}) {
  const isIncome = rule.type === 'income';
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-slate-800 bg-slate-950/60 px-3 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-slate-100">{rule.name}</p>
        <p className="truncate text-xs text-slate-500">
          {showDate ? `${formatDayLabel(item.date)} · ` : ''}
          {accountName}
        </p>
      </div>
      <p
        className={`shrink-0 text-sm font-semibold ${
          isIncome ? 'text-emerald-400' : 'text-slate-100'
        }`}
      >
        {isIncome ? '+' : '-'}
        {formatMoney(rule.amountMinor)}
      </p>
      <ItemActions
        item={item}
        rule={rule}
        onConfirm={onConfirm}
        onSkip={onSkip}
        dayEnd={dayEnd}
      />
    </li>
  );
}

export function TodayChecklist({
  todayKey,
  todayItems,
  overdueItems,
  rules,
  accounts,
  streakDays = 0,
  onPlanDays = 0,
  onConfirm,
  onSkip,
}: TodayChecklistProps) {
  const [showDayEnd, setShowDayEnd] = useState(false);
  const [now] = useState(() => Date.now());

  const ruleById = useMemo(() => new Map(rules.map((rule) => [rule.id, rule])), [rules]);
  const accountNames = useMemo(
    () => new Map(accounts.map((account) => [account.id, account.name])),
    [accounts],
  );

  const pendingToday = useMemo(
    () => todayItems.filter((item) => item.status === 'pending'),
    [todayItems],
  );

  const totals = useMemo(() => {
    let expectedOut = 0;
    let confirmedOut = 0;
    let expectedIn = 0;
    let confirmedIn = 0;
    for (const item of todayItems) {
      const rule = ruleById.get(item.ruleId);
      if (!rule) continue;
      if (rule.type === 'income') {
        expectedIn += rule.amountMinor;
        if (item.status === 'confirmed') confirmedIn += rule.amountMinor;
      } else {
        expectedOut += rule.amountMinor;
        if (item.status === 'confirmed') confirmedOut += rule.amountMinor;
      }
    }
    return { expectedOut, confirmedOut, expectedIn, confirmedIn };
  }, [todayItems, ruleById]);

  const checkedCount = todayItems.filter((item) => item.status !== 'pending').length;
  const waitingCount = todayItems.length - checkedCount;
  const pendingCount = pendingToday.length + overdueItems.length;
  const todayClosed = todayItems.length > 0 && waitingCount === 0;

  const dayEndHint = useMemo(() => {
    const hour = new Date(now).getHours();
    return hour >= 18 ? 'Time for the day-end check.' : 'See what is done and what is waiting.';
    // The hint is set when the card is first shown.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <section
      aria-label="Today checklist"
      className="rounded-3xl border border-slate-800 bg-slate-900/70 p-4 shadow-xl shadow-black/20 sm:p-5"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-200">
            <ListChecks className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            Today
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">{formatDayLabel(todayKey)}</p>
        </div>
        {todayClosed ? (
          <span className="flex items-center gap-1 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            Checked
          </span>
        ) : pendingCount > 0 ? (
          <span className="rounded-full bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-300">
            {pendingCount} to check
          </span>
        ) : (
          <span className="rounded-full bg-slate-800 px-3 py-1 text-xs font-semibold text-slate-400">
            No items today
          </span>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-2xl bg-slate-950/50 px-3 py-2 text-xs text-slate-400">
        <span
          className={`flex items-center gap-1 font-semibold ${
            streakDays > 0 ? 'text-amber-300' : 'text-slate-400'
          }`}
        >
          <Flame className="h-3.5 w-3.5" aria-hidden="true" />
          {streakDays > 0
            ? `${streakDays}-day check streak`
            : 'No streak yet. Check all items to start one.'}
        </span>
        {onPlanDays > 0 && (
          <span>
            · {onPlanDays} on-plan day{onPlanDays === 1 ? '' : 's'} this month
          </span>
        )}
      </div>

      {(totals.expectedOut > 0 || totals.expectedIn > 0) && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          {totals.expectedOut > 0 && (
            <div className="rounded-2xl bg-slate-800/60 px-3 py-2.5">
              <p className="text-xs text-slate-400">Expected out</p>
              <p className="mt-0.5 text-base font-semibold text-slate-100">
                {formatMoney(totals.expectedOut)}
              </p>
              <p className="text-xs text-slate-500">
                Confirmed <span className="font-semibold text-slate-300">{formatMoney(totals.confirmedOut)}</span>
              </p>
            </div>
          )}
          {totals.expectedIn > 0 && (
            <div className="rounded-2xl bg-slate-800/60 px-3 py-2.5">
              <p className="text-xs text-slate-400">Expected in</p>
              <p className="mt-0.5 text-base font-semibold text-emerald-400">
                +{formatMoney(totals.expectedIn)}
              </p>
              <p className="text-xs text-slate-500">
                Confirmed <span className="font-semibold text-emerald-300">+{formatMoney(totals.confirmedIn)}</span>
              </p>
            </div>
          )}
        </div>
      )}

      {pendingToday.length > 0 ? (
        <ul className="mt-3 flex flex-col gap-2">
          {pendingToday.map((item) => {
            const rule = ruleById.get(item.ruleId);
            if (!rule) return null;
            return (
              <ItemRow
                key={item.id}
                item={item}
                rule={rule}
                accountName={accountNames.get(rule.accountId) ?? 'Unknown account'}
                onConfirm={onConfirm}
                onSkip={onSkip}
              />
            );
          })}
        </ul>
      ) : todayItems.length === 0 ? (
        <p className="mt-3 text-sm text-slate-400">
          No expected items today. Anything you spend is still logged with Quick add.
        </p>
      ) : (
        <p className="mt-3 flex items-center gap-2 text-sm text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          All expected items for today are checked.
        </p>
      )}

      {overdueItems.length > 0 && (
        <div className="mt-4">
          <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-amber-300">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            Overdue ({overdueItems.length})
          </h3>
          <p className="mb-2 text-xs text-slate-500">
            Still pending from earlier days. Confirm or skip each one. They do not count until you do.
          </p>
          <ul className="flex flex-col gap-2">
            {overdueItems.map((item) => {
              const rule = ruleById.get(item.ruleId);
              if (!rule) return null;
              return (
                <ItemRow
                  key={item.id}
                  item={item}
                  rule={rule}
                  accountName={accountNames.get(rule.accountId) ?? 'Unknown account'}
                  onConfirm={onConfirm}
                  onSkip={onSkip}
                  showDate
                />
              );
            })}
          </ul>
        </div>
      )}

      <div className="mt-4 border-t border-slate-800 pt-3">
        <button
          type="button"
          onClick={() => setShowDayEnd((value) => !value)}
          aria-expanded={showDayEnd}
          className="flex w-full items-center justify-between gap-2 rounded-xl px-1 py-1.5 text-left text-sm font-semibold text-slate-200 transition hover:text-white"
        >
          <span>
            Day-end check
            <span className="ml-2 hidden text-xs font-normal text-slate-500 sm:inline">
              {dayEndHint}
            </span>
          </span>
          {showDayEnd ? (
            <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
          )}
        </button>

        {showDayEnd && (
          <div className="mt-2 rounded-2xl bg-slate-950/50 p-3">
            {todayItems.length === 0 ? (
              <p className="text-sm text-slate-400">No expected items today.</p>
            ) : (
              <>
                <p className="mb-2 text-xs text-slate-400">
                  <span className="font-semibold text-slate-200">
                    {checkedCount} of {todayItems.length}
                  </span>{' '}
                  items checked
                  {waitingCount > 0 ? ` · ${waitingCount} still waiting` : ' · today is closed'}
                </p>
                {todayClosed && (
                  <p className="mb-2 flex items-center gap-2 text-sm text-emerald-300">
                    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    Today is closed. Good job.
                  </p>
                )}
                <ul className="flex flex-col gap-2">
                  {todayItems.map((item) => {
                    const rule = ruleById.get(item.ruleId);
                    if (!rule) return null;
                    if (item.status === 'pending') {
                      return (
                        <ItemRow
                          key={item.id}
                          item={item}
                          rule={rule}
                          accountName={accountNames.get(rule.accountId) ?? 'Unknown account'}
                          onConfirm={onConfirm}
                          onSkip={onSkip}
                          dayEnd
                        />
                      );
                    }
                    const confirmed = item.status === 'confirmed';
                    return (
                      <li
                        key={item.id}
                        className="flex items-center gap-3 rounded-2xl border border-slate-800/60 bg-slate-900/50 px-3 py-2.5"
                      >
                        <span
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                            confirmed
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {confirmed ? (
                            <Check className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <X className="h-4 w-4" aria-hidden="true" />
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p
                            className={`truncate text-sm ${
                              confirmed ? 'text-slate-200' : 'text-slate-500 line-through'
                            }`}
                          >
                            {rule.name}
                          </p>
                          <p className="truncate text-xs text-slate-500">
                            {accountNames.get(rule.accountId) ?? 'Unknown account'}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p
                            className={`text-sm font-semibold ${
                              confirmed
                                ? rule.type === 'income'
                                  ? 'text-emerald-400'
                                  : 'text-slate-100'
                                : 'text-slate-500'
                            }`}
                          >
                            {rule.type === 'income' ? '+' : '-'}
                            {formatMoney(rule.amountMinor)}
                          </p>
                          <p className="text-[11px] font-medium text-slate-500">
                            {confirmed ? 'Confirmed' : 'Skipped'}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
