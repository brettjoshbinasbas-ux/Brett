import { useMemo } from 'react';
import type { Account, AppSettings, PlannedItem, RecurringRule, Transaction } from '../types/finance';
import { getForecast } from '../lib/calculations';
import { EstimatesPanel } from './EstimatesPanel';
import { ForecastPanel } from './ForecastPanel';
import { RulesEditor } from './RulesEditor';

interface PlanScreenProps {
  accounts: Account[];
  transactions: Transaction[];
  monthBudgetMinor: number;
  settings: AppSettings;
  plannedItems: PlannedItem[];
  now: Date;
  onRulesChange: (rules: RecurringRule[]) => void;
}

export function PlanScreen({
  accounts,
  transactions,
  monthBudgetMinor,
  settings,
  plannedItems,
  now,
  onRulesChange,
}: PlanScreenProps) {
  const forecast = useMemo(
    () =>
      getForecast({
        accounts,
        transactions,
        monthBudgetMinor,
        settings,
        plannedItems,
        today: now,
      }),
    [accounts, transactions, monthBudgetMinor, settings, plannedItems, now],
  );

  return (
    <div className="flex flex-col gap-5">
      <EstimatesPanel accounts={accounts} settings={settings} year={now.getFullYear()} />
      <ForecastPanel forecast={forecast} accounts={accounts} />

      <section
        aria-label="Rules"
        className="rounded-3xl border border-slate-800 bg-slate-900/70 p-4 sm:p-5"
      >
        <h2 className="text-base font-bold text-slate-50">Rules</h2>
        <p className="mb-3 mt-0.5 text-xs text-slate-500">
          Turn a rule on or off, or change its amount. Changes also update estimates and expected
          items.
        </p>
        <RulesEditor rules={settings.rules} accounts={accounts} onChange={onRulesChange} />
      </section>
    </div>
  );
}
