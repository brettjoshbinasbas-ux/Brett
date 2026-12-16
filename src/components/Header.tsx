import { useState } from 'react';
import { Pencil, Wallet } from 'lucide-react';
import { formatMoney, fromMinorUnits, toMinorUnits } from '../lib/money';

interface HeaderProps {
  monthLabel: string;
  budgetMinor: number;
  onSaveBudget: (limitMinor: number) => void;
}

export function Header({ monthLabel, budgetMinor, onSaveBudget }: HeaderProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');

  function startEdit() {
    setDraft(String(fromMinorUnits(budgetMinor)));
    setEditing(true);
  }

  function submitEdit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = Number.parseFloat(draft);
    if (!Number.isFinite(value) || value < 0) return;
    onSaveBudget(toMinorUnits(value));
    setEditing(false);
  }

  return (
    <header className="flex flex-col gap-4 pb-2">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400">
            <Wallet className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-50">BRETT</h1>
            <p className="text-sm text-slate-400">{monthLabel}</p>
          </div>
        </div>

        {!editing && (
          <button
            type="button"
            onClick={startEdit}
            aria-label="Edit budget"
            className="flex items-center gap-2 rounded-full border border-slate-700 bg-slate-900 px-3 py-2 text-sm font-medium text-slate-200 transition hover:border-slate-500 hover:text-white sm:px-4"
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Edit Budget</span>
          </button>
        )}
      </div>

      {editing ? (
        <form
          onSubmit={submitEdit}
          className="flex items-center gap-2 rounded-2xl border border-slate-700 bg-slate-900 p-2"
        >
          <label htmlFor="budget-input" className="pl-2 text-sm text-slate-400">
            Monthly budget ₱
          </label>
          <input
            id="budget-input"
            type="number"
            inputMode="decimal"
            min="0"
            step="0.01"
            autoFocus
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            className="min-w-0 flex-1 rounded-xl bg-slate-800 px-3 py-2 text-right font-semibold text-slate-50 outline-none ring-emerald-500 focus:ring-2"
          />
          <button
            type="submit"
            className="rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
          >
            Save
          </button>
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="rounded-xl px-3 py-2 text-sm text-slate-400 transition hover:text-slate-200"
          >
            Cancel
          </button>
        </form>
      ) : (
        <p className="text-sm text-slate-400">
          Monthly budget:{' '}
          <span className="font-semibold text-slate-200">{formatMoney(budgetMinor)}</span>
        </p>
      )}
    </header>
  );
}
