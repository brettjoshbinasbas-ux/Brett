import { useMemo, useState } from 'react';
import type { Account, AppSettings } from '../types/finance';
import { getEstimateRules, getEstimates, type EstimateAmounts } from '../lib/estimates';
import { formatMoney } from '../lib/money';

type Period = 'daily' | 'weekly' | 'monthly' | 'yearly';

const PERIODS: Array<{ id: Period; label: string }> = [
  { id: 'daily', label: 'Daily' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'monthly', label: 'Monthly' },
  { id: 'yearly', label: 'Yearly' },
];

function amountFor(amounts: EstimateAmounts, period: Period): number {
  switch (period) {
    case 'daily':
      return amounts.dailyMinor;
    case 'weekly':
      return amounts.weeklyMinor;
    case 'monthly':
      return amounts.monthlyMinor;
    case 'yearly':
      return amounts.yearlyMinor;
  }
}

function EstimateRow({
  name,
  expenseMinor,
  incomeMinor,
  highlight,
}: {
  name: string;
  expenseMinor: number;
  incomeMinor: number;
  highlight?: boolean;
}) {
  return (
    <li
      className={`flex items-center justify-between gap-3 rounded-2xl px-3 py-3 ${
        highlight
          ? 'border border-emerald-500/30 bg-emerald-500/5'
          : 'border border-slate-800 bg-slate-950/50'
      }`}
    >
      <p className="min-w-0 truncate text-sm font-semibold text-slate-100">{name}</p>
      <div className="shrink-0 text-right">
        <p className="text-base font-bold text-rose-300">{formatMoney(expenseMinor)}</p>
        <p className="text-xs text-slate-500">
          in <span className="font-semibold text-emerald-400">{formatMoney(incomeMinor)}</span>
        </p>
      </div>
    </li>
  );
}

interface EstimatesPanelProps {
  accounts: Account[];
  settings: AppSettings;
  year: number;
}

export function EstimatesPanel({ accounts, settings, year }: EstimatesPanelProps) {
  const [period, setPeriod] = useState<Period>('monthly');
  const estimates = useMemo(
    () => getEstimates(getEstimateRules(settings), accounts, settings, year),
    [accounts, settings, year],
  );

  return (
    <section
      aria-label="Stingy estimates"
      className="rounded-3xl border border-slate-800 bg-slate-900/70 p-4 sm:p-5"
    >
      <h2 className="text-base font-bold text-slate-50">Stingy estimates</h2>
      <p className="mt-0.5 text-xs text-slate-500">
        The low end of your normal costs, from your rules and school calendar.
      </p>

      <div className="mt-3 grid grid-cols-4 gap-1 rounded-2xl bg-slate-950/60 p-1">
        {PERIODS.map((option) => {
          const active = period === option.id;
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => setPeriod(option.id)}
              aria-pressed={active}
              className={`min-h-9 rounded-xl px-1 py-2 text-xs font-semibold transition ${
                active ? 'bg-slate-700 text-slate-50' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      <p className="mt-3 text-xs text-slate-500">
        Spent is the expense estimate. In is the income estimate.
      </p>

      <ul className="mt-2 flex flex-col gap-2">
        <EstimateRow
          name="Mixed (all accounts)"
          expenseMinor={amountFor(estimates.mixed.expense, period)}
          incomeMinor={amountFor(estimates.mixed.income, period)}
          highlight
        />
        {accounts.map((account) => {
          const summary = estimates.byAccount[account.id];
          if (!summary) return null;
          return (
            <EstimateRow
              key={account.id}
              name={account.name}
              expenseMinor={amountFor(summary.expense, period)}
              incomeMinor={amountFor(summary.income, period)}
            />
          );
        })}
      </ul>
    </section>
  );
}
