# PROJECT_BRAIN.md — BRETT

> **AGENT INSTRUCTION:** Read this entire file before writing code, suggesting refactors, or making architectural decisions. This is the single source of truth for the project.

---

## 1. Project Identity & Core Goal
- **Project Name:** BRETT
- **Purpose:** An interactive, personal money management tracker built to stop overspending and make tracking finances engaging rather than a chore.
- **Philosophy:** Ship fast, avoid perfectionism, build web-first, keep the data layer rock-solid.
- **Target Platforms (Phased):**
  1. **Phase 1:** Web App (responsive, PWA-enabled for mobile home screen).
  2. **Phase 2:** Desktop wrapper (Tauri or Electron) using the same web codebase.
  3. **Phase 3:** Native Mobile (React Native / Expo) sharing the same backend & TypeScript types.

---

## 2. Tech Stack & Non-Negotiable Rules
- **Frontend:** Vite + React + TypeScript + Tailwind CSS (no Next.js)
- **Icons:** lucide-react
- **Charts / Interactivity:** Recharts or Tremor (to be chosen when charts are built)
- **Backend / Database:** PostgreSQL (via Supabase or local Postgres)
- **Currency:** Configurable via a central config constant (`src/config/currency.ts`). Defaults to `PHP` (`₱`). All money is stored as integer minor units (centavos).
- **Starter Accounts:** Cash, Bank, E-Wallet
- **Strict Rules:**
  1. **Money Math:** Always store monetary values as **integers in the smallest currency unit** (e.g., centavos/cents) or strict SQL `NUMERIC/DECIMAL`. Never use `float` or `double` for balances or calculations.
  2. **No Over-Engineering:** Build only what is requested in the current milestone. Do not introduce unnecessary state libraries, microservices, or complex abstractions.
  3. **Type Safety:** Keep TypeScript strict. Shared types for transactions, accounts, and categories should live in a dedicated `types/` folder for future mobile/desktop reuse.

---

## 3. Current Status
- **Current Phase:** Phase 3 — Allowance Automation & New Feel (from `PLAN.md`): complete. Steps 0–8 done; all 11 Done-when items ticked.
- **Active Branch:** `main` (pushed to `https://github.com/brettjoshbinasbas-ux/Brett`, first commit `0a839a4`, 2026-12-16)
- **Next Immediate Action:** Swap the local data layer (`loadData`/`saveData` in `src/lib/storage.ts`) for Supabase/Postgres. True background push notifications (server + Web Push) are the next optional step after that.

---

## 4. Feature Roadmap

### Current MVP (Must-Have for v1)
- [x] 5-second Quick-Add income/expense entry (tap-to-select category chips & account pills)
- [x] Live "Safe-to-Spend" daily gauge (remaining monthly budget ÷ days left in month, with color states)
- [x] Blunt Pace Indicator (dynamic status banner reacting to spending velocity)
- [x] Monthly Net Cashflow overview (Income vs. Expenses)
- [x] Custom Categories & Accounts (starter accounts: Cash, Bank, E-Wallet) — Manage modal: edit/add/delete accounts and categories
- [x] Stingy estimates per account and mixed (daily/weekly/monthly/yearly) from rules + school calendar
- [x] Recurring rules → expected items → Today checklist with Confirm/Skip, overdue items, day-end check, check streak, and on-plan days
- [x] `transfer`, `debt` (lend/borrow with partial repayments), and `lost` transactions; v1→v2 data migration
- [x] Month-end forecast (projected balances, projected spend vs budget, next allowance date) and what-if purchase
- [x] Bottom tabs (Today, Plan, Track, More) and Settings (terms, holidays, rules, reminder times/permission)
- [x] PWA manifest + service worker; local reminders at 12:00 and 21:00 while the app is open (once per slot per day)

### Expanding / Future Ideas (Backlog — DO NOT BUILD YET)
- [ ] Interactive "What-If" savings/spending sliders (a simple purchase box exists)
- [ ] True background push notifications (needs Supabase + Web Push)
- [ ] Budget caps with visual alerts
- [ ] Desktop build (Tauri/Electron)
- [ ] Native Mobile app (Expo)

---

## 5. Agent Operating Protocol (For Executioner / Tester)
When given a task prompt:
1. **Verify Context:** Check `Current Status` and `Strict Rules` above before coding.
2. **Stay Scoped:** Only touch files relevant to the current task. Do not refactor unrelated code unless explicitly asked.
3. **Test & Verify:** Run type-checks, linters, and tests after making changes. Confirm the app builds cleanly.
4. **Update the Log:** After completing a task, append a 1–3 line entry to Section 6 (`Progress Log`) with the date, what was built, and any known issues or next steps.

---

## 6. Progress Log
- **[YYYY-MM-DD]** — Project initialized. Created `PROJECT_BRAIN.md` to manage cross-agent handoffs.
- **[2026-12-15]** — Named the project BRETT. Updated the project name and the file title in `PROJECT_BRAIN.md`.
- **[2026-12-15]** — Locked Phase 0 decisions (Vite + React + TS + Tailwind, PHP default currency in centavos, starter accounts, MVP feature list). Scaffolded the Vite app in the root and added `src/config/currency.ts`, `src/types/finance.ts`, `src/lib/money.ts`, and a placeholder `src/App.tsx`. Next step: build the Quick-Add entry screen.
- **[2026-12-15]** — Phase 2 (Local-First): added `src/lib/storage.ts` (`localStorage` key `brett_data_v1`, seed accounts/categories, default ₱15,000 monthly budget), `src/lib/calculations.ts` (totals, balances, safe-to-spend, pace indicator), and UI components (Header with budget editor, Safe-to-Spend gauge, Pace banner, Cashflow + account cards, transaction list, Quick-Add modal). `tsc --noEmit` and `npm run build` pass. Known gap: Custom Categories & Accounts management UI is not built yet.
- **[2026-12-15]** — Phase 2 MVP complete. Added `src/components/ManageModal.tsx` (Accounts and Categories tabs: edit name/starting balance, add, and delete only when unused) and a Manage button in `Header.tsx`. Added Vitest (`npm test`) with `src/lib/money.test.ts` and `src/lib/calculations.test.ts`. Known issue: UI was not checked in a browser. Next step: choose the database backend and swap `src/lib/storage.ts`.
- **[2026-12-16]** — Phase 3, Steps 0–3 done (paused for user check). Data model v2 (`transfer`/`debt`/`lost` types, `Debt`, `RecurringRule`, `PlannedItem`, `SchoolTerm`, `Holiday`, `AppSettings`) with pure v1→v2 migration in `src/lib/migrate.ts` and storage key `brett_data_v2`. Added `src/lib/calendar.ts` (local date keys; fixes the UTC month-key mismatch in `getMonthlyTotals`), `src/lib/estimates.ts` (stingy estimates per account + mixed), and `src/lib/automation.ts` (deterministic planned items, merge without duplicates, confirm/skip, overdue/today helpers). New tests: `calendar`, `migrate`, `estimates`, `automation`; `npm test` 94/94 pass, `tsc --noEmit` and `npm run build` pass. Not done yet: Steps 4–8 (new-type balances/totals/forecast, UI for new types, Today checklist, notifications, new feel) and no browser check.
- **[2026-12-16]** — Reviewed Steps 0–3 code. Confirmed all month/day logic uses local date keys (`toDateKey`); no UTC slicing left in date logic. Small cleanups only: `getMonthKey` now uses `toDateKey`, removed a redundant array copy and an unused cast, fixed the estimates comment (averages are rounded per rule, then summed), added tests for a Saturday inside a term and corrupt v1 data. Behavior unchanged.
- **[2026-12-16]** — Phase 3, Step 4 done (paused for user check). `src/lib/calculations.ts`: `getAccountBalances` handles transfer, debt, and lost; `getMonthlyTotals` adds `transfersMinor`, `lostMinor`, `debtNetMinor`; added `getDebtSummary`, `getNextAllowanceDate`, `getForecast`, `getPurchaseImpact`, and `getDebtCashDelta`. Added `DebtAction` (`lend`/`borrow`/`repayment-in`/`repayment-out`) on debt transactions so partial repayments move money the right way. Forecast = current balance + pending planned items today→month end + enabled school-day rules for school days with no planned item yet; confirmed, skipped, and overdue items are not double counted. Tests: `npm test` 120/120 pass, `tsc --noEmit` and `npm run build` pass. UI still does not show the new types or buckets (Steps 5–8).
- **[2026-12-16]** — Phase 3, Step 5 done. Added `QuickActions` row (Spend, Income, Transfer, Debt, Lost), `QuickAddSheet` (replaces `QuickAddModal`) with transfer (from/to, savings tip), lost money, debt lend/borrow, and Repay on open debts; `src/lib/preferences.ts` remembers last-used accounts/categories; `TransactionList` shows transfer, lost, and debt rows with correct signs; App adds debt/repayment records and updates `paidMinor`; `ManageModal` counts transfer target accounts. Hand-tested in the preview at phone width: income, expense, transfer, lost, lend, and partial repayment gave Cash ₱400 and Bank ₱300, then test data was cleared. `npm test` 120/120 pass, `tsc --noEmit` and `npm run build` pass. Dev server running at http://127.0.0.1:5173/.
- **[2026-12-16]** — Phase 3, Step 6 done (paused for user check). App generates planned items for today + next 7 days and shows a `TodayChecklist` on the home screen: expected vs confirmed totals, Confirm/Skip for today's items, an Overdue section, and a Day-end check panel. Confirm creates the real transaction on the planned local date; skip creates none. Added `src/lib/notifications.ts` (pure `getDueNotification` for 12:00 and 21:00 local, once per slot per day via `brett_notifications_v1`, plus messages and sent-marking helpers) with 12 tests; a 15s timer fires an in-app banner and a browser notification when allowed. Added a first `SettingsModal` (Reminders on/off, times, Allow notifications button, local-only limit note) opened from a gear button in the header. Added `public/manifest.webmanifest`, `public/sw.js`, PNG icons, and manifest links; service worker registers in production builds only. Hand-checked in the preview at 390×844: confirm/skip, overdue, day-end panel, evening reminder fired once and not again after reload; the preview browser blocks Notification permission, so the grant prompt was not seen. Test data cleared. `npm test` 132/132 pass, `tsc --noEmit` and `npm run build` pass. Dev server at http://127.0.0.1:5173/.
- **[2026-12-16]** — Phase 3, Step 7 done (paused for user check). Added bottom tabs (`BottomNav`: Today, Plan, Track, More). Today shows safe-to-spend, pace, checklist with streak/on-plan line, and quick actions. Plan shows `EstimatesPanel` (mixed + per account, daily/weekly/monthly/yearly from `getEstimates`), `ForecastPanel` (projected balances, projected spend vs budget, next allowance date, what-if purchase via `getPurchaseImpact`), and `RulesEditor`. Track shows `CashflowSummary` (now with transfer/lost/debt buckets when nonzero) + `TrackScreen` (type chips + search). More shows accounts/categories, Settings, and debts (`MoreScreen`). Settings modal now has Reminders, Terms (editable dates/add/delete), Holidays (add/delete), and Rules (on/off + amounts); changing terms/holidays/rules calls `refreshPendingItems` so expected items update at once. Added `src/lib/streak.ts` (check streak + on-plan days, 5 tests) and `refreshPendingItems` in automation. Warmer look: warm dark slate palette in `src/index.css`, soft warm glow `.app-shell`, bigger safe-to-spend number. Header slimmed to budget edit only. Hand-checked at 375px and 1280px: all tabs, estimates switch to yearly (mixed ₱34,220 / ₱19,000), what-if (₱200 on Cash: -450 → -650, budget left 14,440 → 14,240), rule toggle off/on, amount edit, holiday add/remove, term end date edit, Track filters + search, no horizontal overflow, no console errors. Test data cleared. `npm test` 137/137 pass, `tsc --noEmit` and `npm run build` pass. Dev server at http://127.0.0.1:5173/.
- **[2026-12-16]** — Phase 3, Step 8 done. Final checks: `npm test` 137/137 pass (8 files), `npx tsc --noEmit` 0 errors, `npm run build` pass. All 11 Done-when items in `PLAN.md` are ticked. Known limits: the browser notification permission prompt is blocked in the preview browser, so a real system notification was not seen (due-time tests and the in-app banner passed); the desktop layout was checked by size measurements, not a full visual review; data is still local-only; true background push needs a server. Next: Supabase/Postgres backend swap.
- **[2026-12-16]** — Pushed to GitHub. Added `README.md`; added `.cloud-attachments` and `.freebuff` to `.gitignore`. `git init -b main`, first commit `0a839a4`, pushed to `https://github.com/brettjoshbinasbas-ux/Brett`. No source code changed.
