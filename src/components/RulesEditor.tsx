import { useState } from 'react';
import type { Account, RecurringRule } from '../types/finance';
import { CURRENCY_SYMBOL } from '../config/currency';
import { fromMinorUnits, toMinorUnits } from '../lib/money';

interface RulesEditorProps {
  rules: RecurringRule[];
  accounts: Account[];
  onChange: (rules: RecurringRule[]) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function describeRule(rule: RecurringRule): string {
  switch (rule.frequency) {
    case 'weekly':
      return `Every ${WEEKDAYS[rule.weekday ?? 0]}${rule.schoolOnly ? ' (school term)' : ''}`;
    case 'monthly':
      return `Monthly on day ${rule.dayOfMonth ?? 1}`;
    case 'every-months':
      return `Every ${rule.everyMonths ?? 1} months on day ${rule.dayOfMonth ?? 1}`;
    case 'yearly':
      return `Yearly in ${MONTHS[(rule.month ?? 1) - 1]} on day ${rule.dayOfMonth ?? 1}`;
    case 'school-day':
      return 'Every school day';
    default:
      return '';
  }
}

function RuleRow({
  rule,
  accountName,
  onToggle,
  onAmountChange,
}: {
  rule: RecurringRule;
  accountName: string;
  onToggle: () => void;
  onAmountChange: (amountMinor: number) => void;
}) {
  const [amountText, setAmountText] = useState(() => String(fromMinorUnits(rule.amountMinor)));

  function saveAmount() {
    const value = Number.parseFloat(amountText);
    if (!Number.isFinite(value) || value <= 0) {
      setAmountText(String(fromMinorUnits(rule.amountMinor)));
      return;
    }
    const minor = toMinorUnits(value);
    if (minor !== rule.amountMinor) onAmountChange(minor);
    setAmountText(String(fromMinorUnits(minor)));
  }

  return (
    <li className="flex flex-col gap-2 rounded-2xl border border-slate-800 bg-slate-950/50 px-3 py-2.5">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p
            className={`truncate text-sm font-semibold ${
              rule.enabled ? 'text-slate-100' : 'text-slate-500'
            }`}
          >
            {rule.name}
          </p>
          <p className="truncate text-xs text-slate-500">
            {describeRule(rule)} · {accountName}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={rule.enabled}
          aria-label={`${rule.name} on`}
          onClick={onToggle}
          className={`relative h-6 w-11 shrink-0 rounded-full transition ${
            rule.enabled ? 'bg-emerald-500' : 'bg-slate-700'
          }`}
        >
          <span
            className={`absolute top-1 h-4 w-4 rounded-full bg-white transition-all ${
              rule.enabled ? 'left-6' : 'left-1'
            }`}
          />
        </button>
      </div>
      <div className="flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-2 focus-within:border-emerald-500">
        <span className="text-xs text-slate-400">{CURRENCY_SYMBOL}</span>
        <input
          type="text"
          inputMode="decimal"
          aria-label={`${rule.name} amount`}
          value={amountText}
          onChange={(event) => setAmountText(event.target.value.replace(/[^0-9.]/g, ''))}
          onBlur={saveAmount}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur();
          }}
          className="w-full min-w-0 bg-transparent py-1.5 text-right text-sm font-semibold text-slate-100 outline-none"
        />
      </div>
    </li>
  );
}

export function RulesEditor({ rules, accounts, onChange }: RulesEditorProps) {
  const accountNames = new Map(accounts.map((account) => [account.id, account.name]));
  const autoRules = rules.filter((rule) => !rule.optional);
  const optionalRules = rules.filter((rule) => rule.optional);

  function updateRule(id: string, patch: Partial<RecurringRule>) {
    onChange(rules.map((rule) => (rule.id === id ? { ...rule, ...patch } : rule)));
  }

  function renderGroup(title: string, hint: string, list: RecurringRule[]) {
    if (list.length === 0) return null;
    return (
      <div>
        <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-400">{title}</h4>
        <p className="mb-2 mt-0.5 text-xs text-slate-500">{hint}</p>
        <ul className="flex flex-col gap-2">
          {list.map((rule) => (
            <RuleRow
              key={rule.id}
              rule={rule}
              accountName={accountNames.get(rule.accountId) ?? 'Unknown account'}
              onToggle={() => updateRule(rule.id, { enabled: !rule.enabled })}
              onAmountChange={(amountMinor) => updateRule(rule.id, { amountMinor })}
            />
          ))}
        </ul>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {renderGroup(
        'Daily checks',
        'These become expected items on the Today checklist.',
        autoRules,
      )}
      {renderGroup(
        'Optional plans',
        'These count in estimates and do not make daily checklist items.',
        optionalRules,
      )}
    </div>
  );
}
