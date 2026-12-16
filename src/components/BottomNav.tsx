import { ListChecks, MoreHorizontal, ReceiptText, Target } from 'lucide-react';

export type AppTab = 'today' | 'plan' | 'track' | 'more';

const TABS: Array<{ id: AppTab; label: string; icon: typeof ListChecks }> = [
  { id: 'today', label: 'Today', icon: ListChecks },
  { id: 'plan', label: 'Plan', icon: Target },
  { id: 'track', label: 'Track', icon: ReceiptText },
  { id: 'more', label: 'More', icon: MoreHorizontal },
];

interface BottomNavProps {
  active: AppTab;
  onChange: (tab: AppTab) => void;
}

export function BottomNav({ active, onChange }: BottomNavProps) {
  return (
    <nav
      aria-label="Main navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-800/80 bg-slate-950/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md sm:bottom-5 sm:left-1/2 sm:right-auto sm:w-[420px] sm:-translate-x-1/2 sm:rounded-2xl sm:border sm:border-slate-800 sm:pb-0 sm:shadow-2xl sm:shadow-black/50"
    >
      <div className="mx-auto grid max-w-md grid-cols-4 gap-1 p-1.5">
        {TABS.map(({ id, label, icon: Icon }) => {
          const isActive = active === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onChange(id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl px-2 py-1.5 text-[11px] font-semibold transition ${
                isActive
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
              }`}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              {label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
