import { CalendarDays, PiggyBank } from 'lucide-react';
import type { SafeToSpend, SafeToSpendStatus } from '../lib/calculations';
import { formatMoney } from '../lib/money';

interface SafeToSpendCardProps {
  safeToSpend: SafeToSpend;
}

const STATUS_STYLES: Record<
  SafeToSpendStatus,
  { label: string; text: string; bar: string; chip: string }
> = {
  safe: {
    label: 'Safe',
    text: 'text-emerald-400',
    bar: 'bg-emerald-400',
    chip: 'bg-emerald-500/15 text-emerald-300',
  },
  caution: {
    label: 'Caution',
    text: 'text-amber-400',
    bar: 'bg-amber-400',
    chip: 'bg-amber-500/15 text-amber-300',
  },
  danger: {
    label: 'Danger',
    text: 'text-rose-400',
    bar: 'bg-rose-500',
    chip: 'bg-rose-500/15 text-rose-300',
  },
};

export function SafeToSpendCard({ safeToSpend }: SafeToSpendCardProps) {
  const { remainingBudgetMinor, daysLeftInMonth, dailySafeMinor, percentSpent, status } =
    safeToSpend;
  const style = STATUS_STYLES[status];
  const barWidth = Math.min(100, Math.max(0, percentSpent));
  const overBudget = remainingBudgetMinor < 0;

  return (
    <section className="rounded-3xl border border-slate-800 bg-slate-900/70 p-5 shadow-xl shadow-black/20 sm:p-6">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-medium text-slate-400">
          <PiggyBank className="h-4 w-4" aria-hidden="true" />
          Safe to spend today
        </p>
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${style.chip}`}>
          {style.label}
        </span>
      </div>

      <p className={`mt-3 text-5xl font-bold tracking-tight sm:text-6xl ${style.text}`}>
        {formatMoney(dailySafeMinor)}
      </p>
      <p className="mt-1 text-sm text-slate-400">per day for the rest of the month</p>

      <div className="mt-5">
        <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
          <span>{Math.round(percentSpent)}% of budget spent</span>
          <span>{daysLeftInMonth} day{daysLeftInMonth === 1 ? '' : 's'} left</span>
        </div>
        <div className="h-3 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className={`h-full rounded-full transition-all duration-500 ${style.bar}`}
            style={{ width: `${barWidth}%` }}
          />
        </div>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-2xl bg-slate-800/60 px-4 py-3">
          <p className="text-xs text-slate-400">
            {overBudget ? 'Over budget by' : 'Budget left'}
          </p>
          <p
            className={`mt-0.5 text-lg font-semibold ${
              overBudget ? 'text-rose-400' : 'text-slate-100'
            }`}
          >
            {formatMoney(Math.abs(remainingBudgetMinor))}
          </p>
        </div>
        <div className="flex items-center gap-3 rounded-2xl bg-slate-800/60 px-4 py-3">
          <CalendarDays className="h-5 w-5 shrink-0 text-slate-400" aria-hidden="true" />
          <div>
            <p className="text-xs text-slate-400">Days left</p>
            <p className="mt-0.5 text-lg font-semibold text-slate-100">{daysLeftInMonth}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
