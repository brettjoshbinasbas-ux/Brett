import { useState } from 'react';
import type { Account } from '../types/finance';
import type { Forecast } from '../lib/calculations';
import { getPurchaseImpact } from '../lib/calculations';
import { parseDateKey } from '../lib/calendar';
import { formatMoney, toMinorUnits } from '../lib/money';

interface ForecastPanelProps {
  forecast: Forecast;
  accounts: Account[];
}

function formatDateKey(dateKey: string): string {
  return parseDateKey(dateKey).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function ForecastPanel({ forecast, accounts }: ForecastPanelProps) {
  const [amountText, setAmountText] = useState('');
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? '');

  const parsed = Number.parseFloat(amountText);
  const purchaseMinor = Number.isFinite(parsed) && parsed > 0 ? toMinorUnits(parsed) : 0;
  const selectedAccountId = accounts.some((account) => account.id === accountId)
    ? accountId
    : (accounts[0]?.id ?? '');
  const impact =
    purchaseMinor > 0 && selectedAccountId
      ? getPurchaseImpact(forecast, selectedAccountId, purchaseMinor)
      : null;

  const overBudget = forecast.remainingBudgetMinor < 0;
  const monthEndLabel = parseDateKey(forecast.monthEndKey).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });

  return (
    <section
      aria-label="Month-end forecast"
      className="rounded-3xl border border-slate-800 bg-slate-900/70 p-4 sm:p-5"
    >
      <h2 className="text-base font-bold text-slate-50">Month-end forecast</h2>
      <p className="mt-0.5 text-xs text-slate-500">
        Today's money plus expected items up to {monthEndLabel}. Confirmed items are not counted
        twice.
      </p>

      <div className="mt-3 rounded-2xl bg-slate-950/60 px-4 py-3">
        <p className="text-xs text-slate-400">Projected balance at month end (all accounts)</p>
        <p
          className={`mt-0.5 text-3xl font-bold ${
            forecast.projectedMixedBalanceMinor < 0 ? 'text-rose-400' : 'text-slate-50'
          }`}
        >
          {formatMoney(forecast.projectedMixedBalanceMinor)}
        </p>
        <p className="mt-0.5 text-xs text-slate-500">
          Now: {formatMoney(forecast.currentMixedBalanceMinor)}
        </p>
      </div>

      <ul className="mt-2 flex flex-col gap-2">
        {accounts.map((account) => {
          const projected = forecast.projectedBalances[account.id] ?? 0;
          const current = forecast.currentBalances[account.id] ?? 0;
          return (
            <li
              key={account.id}
              className="flex items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-950/50 px-3 py-2.5"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-slate-100">{account.name}</p>
                <p className="text-xs text-slate-500">Now {formatMoney(current)}</p>
              </div>
              <p
                className={`shrink-0 text-base font-semibold ${
                  projected < 0 ? 'text-rose-400' : 'text-slate-100'
                }`}
              >
                {formatMoney(projected)}
              </p>
            </li>
          );
        })}
      </ul>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className="rounded-2xl bg-slate-800/60 px-3 py-2.5">
          <p className="text-xs text-slate-400">Projected spending</p>
          <p className="mt-0.5 text-base font-semibold text-slate-100">
            {formatMoney(forecast.projectedSpendMinor)}
          </p>
          <p className="text-xs text-slate-500">Budget {formatMoney(forecast.budgetMinor)}</p>
        </div>
        <div className="rounded-2xl bg-slate-800/60 px-3 py-2.5">
          <p className="text-xs text-slate-400">
            {overBudget ? 'Over budget by' : 'Budget left at month end'}
          </p>
          <p
            className={`mt-0.5 text-base font-semibold ${
              overBudget ? 'text-rose-400' : 'text-emerald-400'
            }`}
          >
            {formatMoney(Math.abs(forecast.remainingBudgetMinor))}
          </p>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-950/50 px-3 py-2.5">
        <p className="text-sm text-slate-300">Next allowance</p>
        <p className="text-right text-sm font-semibold text-emerald-300">
          {forecast.nextAllowanceDate
            ? formatDateKey(forecast.nextAllowanceDate)
            : 'No allowance day ahead'}
        </p>
      </div>

      <div className="mt-4 rounded-2xl border border-slate-800 bg-slate-950/60 p-3">
        <h3 className="text-sm font-semibold text-slate-100">What if I buy something today?</h3>
        <div className="mt-2 flex items-center gap-2 rounded-2xl border border-slate-700 bg-slate-900 px-3 py-2 focus-within:border-emerald-500">
          <span className="text-sm font-semibold text-slate-400">₱</span>
          <input
            type="text"
            inputMode="decimal"
            aria-label="What-if amount"
            placeholder="0.00"
            value={amountText}
            onChange={(event) => setAmountText(event.target.value.replace(/[^0-9.]/g, ''))}
            className="w-full min-w-0 bg-transparent text-lg font-semibold text-slate-50 outline-none placeholder:text-slate-700"
          />
        </div>

        <div className="mt-2 flex flex-wrap gap-2">
          {accounts.map((account) => {
            const active = account.id === selectedAccountId;
            return (
              <button
                key={account.id}
                type="button"
                onClick={() => setAccountId(account.id)}
                aria-pressed={active}
                className={`inline-flex min-h-9 items-center rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? 'border-sky-400 bg-sky-500/15 text-sky-200'
                    : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                }`}
              >
                {account.name}
              </button>
            );
          })}
        </div>

        {impact ? (
          <dl className="mt-3 flex flex-col gap-1.5 text-sm">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-slate-400">Account balance at month end after</dt>
              <dd className="font-semibold text-slate-100">
                {impact.accountBalanceAfterMinor === null
                  ? '—'
                  : formatMoney(impact.accountBalanceAfterMinor)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-slate-400">All accounts after</dt>
              <dd
                className={`font-semibold ${
                  impact.mixedBalanceAfterMinor < 0 ? 'text-rose-400' : 'text-slate-100'
                }`}
              >
                {formatMoney(impact.mixedBalanceAfterMinor)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-slate-400">
                {impact.overBudget ? 'Over budget by' : 'Budget left after'}
              </dt>
              <dd
                className={`font-semibold ${
                  impact.overBudget ? 'text-rose-400' : 'text-emerald-400'
                }`}
              >
                {formatMoney(Math.abs(impact.remainingBudgetAfterMinor))}
              </dd>
            </div>
          </dl>
        ) : (
          <p className="mt-3 text-xs text-slate-500">
            Type an amount to see the effect on your money and budget.
          </p>
        )}
      </div>
    </section>
  );
}
