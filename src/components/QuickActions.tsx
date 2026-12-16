import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, HandCoins, SearchX } from 'lucide-react';
import type { QuickAddMode } from './QuickAddSheet';

interface QuickActionsProps {
  onSelect: (mode: QuickAddMode) => void;
}

const ACTIONS: Array<{
  mode: QuickAddMode;
  label: string;
  icon: typeof ArrowUpRight;
  tone: string;
}> = [
  { mode: 'expense', label: 'Spend', icon: ArrowUpRight, tone: 'bg-rose-500/15 text-rose-300' },
  { mode: 'income', label: 'Income', icon: ArrowDownLeft, tone: 'bg-emerald-500/15 text-emerald-300' },
  { mode: 'transfer', label: 'Transfer', icon: ArrowLeftRight, tone: 'bg-sky-500/15 text-sky-300' },
  { mode: 'debt', label: 'Debt', icon: HandCoins, tone: 'bg-violet-500/15 text-violet-300' },
  { mode: 'lost', label: 'Lost', icon: SearchX, tone: 'bg-amber-500/15 text-amber-300' },
];

export function QuickActions({ onSelect }: QuickActionsProps) {
  return (
    <section aria-label="Quick actions" className="grid grid-cols-5 gap-2">
      {ACTIONS.map(({ mode, label, icon: Icon, tone }) => (
        <button
          key={mode}
          type="button"
          onClick={() => onSelect(mode)}
          className="flex min-h-[76px] flex-col items-center justify-center gap-1.5 rounded-2xl border border-slate-800 bg-slate-900/70 px-1 py-2.5 text-slate-200 transition hover:border-slate-600 hover:bg-slate-900 active:scale-95"
        >
          <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${tone}`}>
            <Icon className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="text-[11px] font-semibold leading-none">{label}</span>
        </button>
      ))}
    </section>
  );
}
