import { ReceiptText, Trash2 } from 'lucide-react';
import type { Account, Category, Debt, DebtAction, Transaction } from '../types/finance';
import { formatMoney } from '../lib/money';

interface TransactionListProps {
  transactions: Transaction[];
  accounts: Account[];
  categories: Category[];
  debts?: Debt[];
  onDelete: (id: string) => void;
}

interface TransactionDisplay {
  icon: string;
  title: string;
  meta: string;
  amountText: string;
  amountClass: string;
}

const DEBT_ACTION_LABELS: Record<DebtAction, string> = {
  lend: 'Lent',
  borrow: 'Borrowed',
  'repayment-in': 'Repayment received',
  'repayment-out': 'Repayment paid',
};

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function getDisplay(
  tx: Transaction,
  category: Category | undefined,
  accountNames: Map<string, string>,
  debtById: Map<string, Debt>,
): TransactionDisplay {
  const accountName = accountNames.get(tx.accountId) ?? 'Unknown account';

  switch (tx.type) {
    case 'income':
      return {
        icon: category?.icon ?? '➕',
        title: category?.name ?? 'Income',
        meta: accountName,
        amountText: `+${formatMoney(tx.amountMinor)}`,
        amountClass: 'text-emerald-400',
      };
    case 'expense':
      return {
        icon: category?.icon ?? '📦',
        title: category?.name ?? 'Uncategorized',
        meta: accountName,
        amountText: `-${formatMoney(tx.amountMinor)}`,
        amountClass: 'text-slate-100',
      };
    case 'transfer': {
      const toName = tx.toAccountId
        ? (accountNames.get(tx.toAccountId) ?? 'Unknown account')
        : 'Unknown account';
      return {
        icon: '🔁',
        title: 'Transfer',
        meta: `${accountName} → ${toName}`,
        amountText: formatMoney(tx.amountMinor),
        amountClass: 'text-sky-300',
      };
    }
    case 'lost':
      return {
        icon: '💸',
        title: 'Lost money',
        meta: accountName,
        amountText: `-${formatMoney(tx.amountMinor)}`,
        amountClass: 'text-amber-300',
      };
    case 'debt': {
      const debt = tx.debtId ? debtById.get(tx.debtId) : undefined;
      const incoming = tx.debtAction === 'borrow' || tx.debtAction === 'repayment-in';
      const title = tx.debtAction ? DEBT_ACTION_LABELS[tx.debtAction] : 'Debt';
      const meta = debt?.counterparty ? `${debt.counterparty} · ${accountName}` : accountName;
      return {
        icon: '🤝',
        title,
        meta,
        amountText: `${incoming ? '+' : '-'}${formatMoney(tx.amountMinor)}`,
        amountClass: incoming ? 'text-emerald-400' : 'text-slate-100',
      };
    }
  }
}

export function TransactionList({
  transactions,
  accounts,
  categories,
  debts = [],
  onDelete,
}: TransactionListProps) {
  const accountNames = new Map(accounts.map((account) => [account.id, account.name]));
  const category = new Map(categories.map((item) => [item.id, item]));
  const debtById = new Map(debts.map((debt) => [debt.id, debt]));

  const sorted = [...transactions].sort(
    (a, b) => b.occurredAt.localeCompare(a.occurredAt) || b.createdAt.localeCompare(a.createdAt),
  );

  return (
    <section>
      <h2 className="mb-3 text-sm font-semibold text-slate-300">Transactions</h2>

      {sorted.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-3xl border border-dashed border-slate-700 px-4 py-10 text-center">
          <ReceiptText className="h-8 w-8 text-slate-600" aria-hidden="true" />
          <p className="text-sm text-slate-400">No transactions yet.</p>
          <p className="text-sm text-slate-500">Use the + button or a quick action to log one.</p>
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {sorted.map((tx) => {
            const display = getDisplay(
              tx,
              category.get(tx.categoryId),
              accountNames,
              debtById,
            );
            return (
              <li
                key={tx.id}
                className="flex items-center gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 px-3 py-3 sm:px-4"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-800 text-lg">
                  <span aria-hidden="true">{display.icon}</span>
                </div>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-100">{display.title}</p>
                  <p className="truncate text-xs text-slate-500">
                    {tx.note ? `${tx.note} · ` : ''}
                    {display.meta} · {formatDate(tx.occurredAt)}
                  </p>
                </div>

                <p className={`shrink-0 text-sm font-semibold sm:text-base ${display.amountClass}`}>
                  {display.amountText}
                </p>

                <button
                  type="button"
                  onClick={() => onDelete(tx.id)}
                  aria-label={`Delete ${display.title}`}
                  className="shrink-0 rounded-xl p-2 text-slate-500 transition hover:bg-rose-500/10 hover:text-rose-400"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
