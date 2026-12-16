import { ChevronRight, HandCoins, Settings, Wallet } from 'lucide-react';
import type { Account, Debt } from '../types/finance';
import { getDebtSummary } from '../lib/calculations';
import { formatMoney } from '../lib/money';

interface MoreScreenProps {
  accounts: Account[];
  debts: Debt[];
  onManage: () => void;
  onSettings: () => void;
  onOpenDebt: () => void;
}

export function MoreScreen({ accounts, debts, onManage, onSettings, onOpenDebt }: MoreScreenProps) {
  const summary = getDebtSummary(debts);

  return (
    <section aria-label="More" className="flex flex-col gap-4">
      <h2 className="text-base font-bold text-slate-50">More</h2>

      <div className="flex flex-col gap-2">
        <button
          type="button"
          onClick={onManage}
          className="flex min-h-14 items-center gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 px-4 py-3 text-left transition hover:border-slate-600 hover:bg-slate-900 active:scale-[0.99]"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-300">
            <Wallet className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-slate-100">
              Accounts and categories
            </span>
            <span className="block text-xs text-slate-500">
              {accounts.length} account{accounts.length === 1 ? '' : 's'} · edit balances and
              categories
            </span>
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onSettings}
          className="flex min-h-14 items-center gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 px-4 py-3 text-left transition hover:border-slate-600 hover:bg-slate-900 active:scale-[0.99]"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300">
            <Settings className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-slate-100">Settings</span>
            <span className="block text-xs text-slate-500">
              School terms, holidays, rules, and reminders
            </span>
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
        </button>
      </div>

      <section
        aria-label="Debts"
        className="rounded-3xl border border-slate-800 bg-slate-900/70 p-4 sm:p-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <HandCoins className="h-4 w-4 text-violet-300" aria-hidden="true" />
              Debts
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">Simple lend and borrow, no interest.</p>
          </div>
          <button
            type="button"
            onClick={onOpenDebt}
            className="min-h-9 shrink-0 rounded-xl border border-violet-400/50 bg-violet-500/15 px-3 py-2 text-xs font-semibold text-violet-200 transition hover:bg-violet-500/25"
          >
            Add or repay
          </button>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <div className="rounded-2xl bg-slate-800/60 px-3 py-2.5">
            <p className="text-xs text-slate-400">Owed to you</p>
            <p className="mt-0.5 text-base font-semibold text-emerald-400">
              {formatMoney(summary.owedToYouMinor)}
            </p>
          </div>
          <div className="rounded-2xl bg-slate-800/60 px-3 py-2.5">
            <p className="text-xs text-slate-400">You owe</p>
            <p className="mt-0.5 text-base font-semibold text-amber-300">
              {formatMoney(summary.youOweMinor)}
            </p>
          </div>
        </div>

        {summary.openDebts.length === 0 ? (
          <p className="mt-3 text-sm text-slate-400">No open debts.</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {summary.openDebts.map((debt) => {
              const progress =
                debt.amountMinor > 0
                  ? Math.min(100, Math.round((debt.paidMinor / debt.amountMinor) * 100))
                  : 0;
              return (
                <li
                  key={debt.id}
                  className="rounded-2xl border border-slate-800 bg-slate-950/50 px-3 py-2.5"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-100">
                        {debt.counterparty}
                      </p>
                      <p className="text-xs text-slate-500">
                        {debt.direction === 'lent' ? 'Owes you' : 'You owe'} ·{' '}
                        {formatMoney(debt.remainingMinor)} left of {formatMoney(debt.amountMinor)}
                      </p>
                    </div>
                    <p className="shrink-0 text-sm font-semibold text-slate-100">
                      {formatMoney(debt.remainingMinor)}
                    </p>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-violet-400"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </section>
  );
}
