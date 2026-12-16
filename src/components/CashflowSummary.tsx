import { Banknote, Landmark, Smartphone, TrendingDown, TrendingUp, Wallet } from 'lucide-react';
import type { MonthlyTotals } from '../lib/calculations';
import type { Account, AccountType } from '../types/finance';
import { formatMoney } from '../lib/money';

interface CashflowSummaryProps {
  totals: MonthlyTotals;
  accounts: Account[];
  balances: Record<string, number>;
}

const ACCOUNT_ICONS: Record<AccountType, typeof Wallet> = {
  cash: Banknote,
  bank: Landmark,
  ewallet: Smartphone,
};

export function CashflowSummary({ totals, accounts, balances }: CashflowSummaryProps) {
  const { incomeMinor, expenseMinor, netMinor, transfersMinor, lostMinor, debtNetMinor } = totals;
  const hasExtraBuckets = transfersMinor > 0 || lostMinor > 0 || debtNetMinor !== 0;

  return (
    <section className="flex flex-col gap-4">
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-3 sm:p-4">
          <p className="flex items-center gap-1.5 text-xs text-slate-400">
            <TrendingUp className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
            Income
          </p>
          <p className="mt-1 truncate text-sm font-semibold text-emerald-400 sm:text-base">
            {formatMoney(incomeMinor)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-3 sm:p-4">
          <p className="flex items-center gap-1.5 text-xs text-slate-400">
            <TrendingDown className="h-3.5 w-3.5 text-rose-400" aria-hidden="true" />
            Expenses
          </p>
          <p className="mt-1 truncate text-sm font-semibold text-rose-400 sm:text-base">
            {formatMoney(expenseMinor)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-3 sm:p-4">
          <p className="text-xs text-slate-400">Net cashflow</p>
          <p
            className={`mt-1 truncate text-sm font-semibold sm:text-base ${
              netMinor >= 0 ? 'text-slate-100' : 'text-rose-400'
            }`}
          >
            {formatMoney(netMinor)}
          </p>
        </div>
      </div>

      {hasExtraBuckets && (
        <div className="flex flex-wrap gap-x-4 gap-y-1 rounded-2xl border border-slate-800 bg-slate-900/70 px-4 py-3 text-xs text-slate-400">
          {transfersMinor > 0 && (
            <span>
              Transfers <span className="font-semibold text-sky-300">{formatMoney(transfersMinor)}</span>
            </span>
          )}
          {lostMinor > 0 && (
            <span>
              Lost <span className="font-semibold text-amber-300">{formatMoney(lostMinor)}</span>
            </span>
          )}
          {debtNetMinor !== 0 && (
            <span>
              Debt net{' '}
              <span
                className={`font-semibold ${
                  debtNetMinor > 0 ? 'text-emerald-400' : 'text-slate-200'
                }`}
              >
                {debtNetMinor > 0 ? '+' : '-'}
                {formatMoney(Math.abs(debtNetMinor))}
              </span>
            </span>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 sm:gap-3">
        {accounts.map((account) => {
          const Icon = ACCOUNT_ICONS[account.type];
          const balanceMinor = balances[account.id] ?? account.initialBalanceMinor;
          return (
            <div
              key={account.id}
              className="flex items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 px-4 py-3 sm:flex-col sm:items-start"
            >
              <p className="flex items-center gap-2 text-sm text-slate-400">
                <Icon className="h-4 w-4" aria-hidden="true" />
                {account.name}
              </p>
              <p
                className={`text-base font-semibold sm:text-lg ${
                  balanceMinor < 0 ? 'text-rose-400' : 'text-slate-100'
                }`}
              >
                {formatMoney(balanceMinor)}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
