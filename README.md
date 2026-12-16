# BRETT

A personal money tracker for school life. Dark, mobile-first, local-first.

BRETT tracks a monthly budget, safe-to-spend per day, recurring school-day costs (allowance, load, transport, food), and real expenses. All money is stored as integer centavos (PHP `₱` by default).

## Run

```bash
npm install
npm run dev        # http://127.0.0.1:5173/
npm test           # Vitest
npm run typecheck  # tsc --noEmit
npm run build      # typecheck + production build
```

## What is in the app

- **Today:** safe-to-spend gauge, pace banner, checklist of expected items (Confirm / Skip, overdue, day-end check), check streak and on-plan days, quick actions (Spend, Income, Transfer, Debt, Lost).
- **Plan:** stingy estimates (per account and mixed; daily, weekly, monthly, yearly), month-end forecast, next allowance date, what-if purchase, and the rules editor.
- **Track:** month cashflow with transfer, lost, and debt buckets, plus type filters and search.
- **More:** accounts and categories, debts, and Settings (reminders, school terms, holidays, rules).

Reminders at 12:00 and 21:00 work only while the app is open. Data lives in `localStorage` under `brett_data_v2`. An older `brett_data_v1` save is migrated on load.

## Stack

Vite, React 18, TypeScript (strict), Tailwind CSS v4, lucide-react, Vitest.

## Docs

- `PROJECT_BRAIN.md` — source of truth: rules, status, roadmap, progress log.
- `PLAN.md` — Phase 3 plan and Done-when checklist (all met).

## Status

Phase 3 is complete. Data is still local-only. Next: swap `loadData` / `saveData` in `src/lib/storage.ts` for Supabase / PostgreSQL.
