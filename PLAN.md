# PLAN — BRETT: Allowance Automation, Stingy Estimates, New Types, New Feel

## Goal
Turn BRETT into a school-life money planner that knows your weekly allowance, your school-day costs, and your occasional costs. It predicts your money upfront, asks you each day to confirm what really happened, and lets you log anything else in a tap.

## Done when
- [x] Stingy estimates show for each account (Cash, Bank, E-Wallet) and for all accounts mixed, with daily, weekly, monthly, and yearly totals. Unit tests cover the math.
- [x] Recurring rules exist and generate expected items (allowance every Sunday in school term, load every week, transport + food each school day, monthly AI subscription, etc.). Duplicate items never appear.
- [x] Each expected item can be confirmed (becomes a real transaction) or skipped. Unconfirmed items do not change real balances. A day-end check screen exists.
- [x] Allowance automation stops on Dec 19, 2026, starts again on Jan 11, 2027, and stops during summer. The term dates are editable in Settings.
- [x] A notification fires at 12:00 PM and 9:00 PM local time when the app is open (or installed), with a clear explanation of that limit. The "which notification is due" logic has unit tests.
- [x] Transactions support `transfer`, `debt`, and `lost` in addition to `income` and `expense`. Balances stay correct for each one. Old saved data migrates without loss.
- [x] Predictions show: projected balance per account, projected month-end spend and remaining budget, next allowance date, and what-if (one extra purchase today) impact.
- [x] Unplanned expense, saving, and transfer can be logged from the home screen in 2–3 taps.
- [x] The UI has a fresh feel. Screens are checked by hand in the browser at phone and desktop widths.
- [x] `npm test`, `npx tsc --noEmit`, and `npm run build` all pass with zero errors.
- [x] `PROJECT_BRAIN.md` is updated (phase, MVP list, progress log).

Verification notes (2026-12-16): all 11 items met. Two caveats: (1) the browser notification permission prompt is blocked in the preview browser, so a real system notification was not seen; the due-time unit tests, the in-app banner, and the once-per-day timer were checked. (2) The desktop layout was checked by size measurements (centered 768px main, 420px bottom bar, no horizontal overflow), not by a full visual review; phone widths (390px and 375px) were checked by eye.

## What BRETT knows about you (stingy defaults)
Stingy means the low end of your range. All values are editable in Settings. All amounts are stored in centavos (₱100 = `10000`).

| Item | Kind | Stingy amount | When | Paid from | Monthly avg (est.) |
|---|---|---|---|---|---|
| Allowance | income | ₱1,000 | every Sunday in school term | Cash | ~₱4,300 |
| Load | expense | ₱110 | every week (default Sunday) | E-Wallet | ~₱477 |
| Transport | expense | ₱100 | each school day | Cash | ~₱2,000 (20 school days) |
| School food | expense | ₱50 | each school day | Cash | ~₱1,000 (20 school days) |
| AI subscriptions | expense | ₱300 | monthly, on renewal day | E-Wallet | ₱300 |
| Online shopping | expense | ₱300 | monthly, optional plan | E-Wallet | ₱300 |
| Friend hangouts | expense | ₱100 | monthly, optional plan | Cash | ₱100 |
| Study snacks | expense | ₱100 | monthly, optional plan | Cash | ₱100 |
| Physical malls | expense | ₱500 | every 3 months | Cash | ~₱167 |
| Finals hangout | expense | ₱300 | 2× a year (term end) | Cash | ₱50 |
| Games | expense | ₱100 | 3× a year | E-Wallet | ₱25 |
| December holiday ("holy") | expense | ₱1,000 | December only | Cash | ~₱83 |

Notes:
- "Optional plan" items are in the estimate and have one-tap log buttons, but they do not auto-generate daily confirmations unless you turn them on.
- Daily/weekly/monthly/yearly views are all computed from the same rules and the school calendar, so they stay consistent.

## Steps

### 0. Data model v2 + migration (`src/types/finance.ts`, `src/lib/storage.ts`, new `src/lib/migrate.ts`) — DONE (2026-12-16)
- Extend `TransactionType` to `'income' | 'expense' | 'transfer' | 'debt' | 'lost'`.
- Extend `Transaction`: `accountId` (source account or the only account), optional `toAccountId` (transfer target), optional `debtId`.
- Add types: `Debt` (direction `lent` | `borrowed`, counterparty, amountMinor, paidMinor, note, createdAt), `RecurringRule`, `PlannedItem` (id `ruleId:YYYY-MM-DD`, date, status `pending` | `confirmed` | `skipped`, transactionId), `SchoolTerm` (start, end), `Holiday`, `AppSettings` (terms, holidays, notification on/off + times, estimates config).
- Storage key `brett_data_v2`, `STORAGE_VERSION = 2`. A pure `migrateV1ToV2(old)` fills new fields with safe defaults and keeps all old accounts, categories, transactions, and budgets.
- Verify: unit tests for migration and `isValidData`; `tsc --noEmit`.

### 1. Date + calendar helpers (new `src/lib/calendar.ts`) — DONE (2026-12-16)
- Pure helpers: `toDateKey(date)` (local `YYYY-MM-DD`), `isSchoolDay(date, terms, holidays)`, `isInSchoolTerm`, `getWeekStart`, `addDays`, `getSchoolDaysInRange`.
- Fix the month-key mismatch: use local date keys everywhere instead of `occurredAt.slice(0, 7)` (UTC), so late-night entries land on the right local day.
- Verify: unit tests with Dec 18 / Dec 19 / Jan 11 and summer dates.

### 2. Stingy estimate engine (new `src/lib/estimates.ts`) — DONE (2026-12-16)
- `getEstimateRules(settings)`: the table above as data, in minor units.
- `getEstimates(rules, accounts, range)`: per-account and mixed totals for daily, weekly, monthly, yearly. Uses the school calendar for school-day items and weekly counts for allowance. Yearly = exact 52 weeks / actual school days in the year where possible; monthly = yearly / 12 or per-month rule, documented in tests.
- Verify: unit tests for each period and account filter; totals add up.

### 3. Recurring rules + expected items (new `src/lib/automation.ts`) — DONE (2026-12-16)
- `generatePlannedItems(rules, fromDate, toDate, terms, holidays)`: deterministic, deduplicated, skips disabled rules and non-school days.
- `confirmPlannedItem(item, rule)`: builds the real `Transaction` and marks the item confirmed. `skipPlannedItem`: marks skipped.
- Generating covers today and the next 7 days; past pending items stay visible as "overdue".
- Default rules seeded: allowance (Sunday, school term, Cash, ₱1,000), load (weekly, E-Wallet, ₱110), transport (school day, Cash, ₱100), school food (school day, Cash, ₱50), AI subscription (monthly on renewal day, E-Wallet, ₱300). Occasional items are available as optional rules.
- Verify: unit tests for "allowance only on Sundays inside term", "no double items on reload", confirm/skip effects on balances.

### 4. Balances and totals for new types (`src/lib/calculations.ts`) — DONE (2026-12-16)
- `getAccountBalances`: income `+`; expense `-`; transfer `-` from `accountId`, `+` to `toAccountId`; lost `-`; debt lent `-`, borrowed `+`, repayment moves money back.
- `getMonthlyTotals`: income and expense as now; add `transfersMinor`, `lostMinor`, `debtNetMinor` (separate buckets, so lost money does not look like normal spending).
- `getDebtSummary`: open debts, total owed to you, total you owe.
- `getForecast`: projected balance per account at month end (confirmed + pending planned + estimate for remaining school days), projected spend vs budget, next allowance date, one-purchase what-if.
- Verify: unit tests for every type, forecast math, and no double counting of confirmed items.

### 5. Fast logging + new types UI (`src/components/QuickAddModal.tsx` → `QuickAddSheet.tsx`, new `src/components/QuickActions.tsx`) — DONE (2026-12-16)
- One row of quick actions on the home screen: Spend, Income, Save/Transfer, Debt, Lost. Smart defaults: last-used account and category, amount pad kept, one tap to save.
- Transfer: from account → to account. Debt: lend or borrow with name, plus "repay" on open debts. Lost: account + amount + optional note.
- Savings are a transfer to a savings account (E-Wallet/Bank or a new "Savings" account), not an expense.
- Verify: hand test in browser for each type; balances update; `tsc`.

### 6. Confirmations + notifications — DONE (2026-12-16)
- Home "Today" checklist: expected items for today with Confirm / Skip buttons and overdue items. One tap each. Show running totals: expected vs confirmed.
- `src/lib/notifications.ts`: pure `getDueNotification(now, settings, pendingCount)` → midday (12:00) and evening (21:00) messages. A timer calls it while the app is open; fires at most once per slot per day (track last sent in storage).
- `public/manifest.webmanifest` + `public/sw.js` so the app can be installed. Permission is requested only from a button in Settings, not on load.
- Honest limit: without a server, a notification can only fire while the app is open or installed and running. True background push needs Supabase + Web Push (later phase). This is stated in Settings and in the plan result.
- Verify: unit tests for due-time logic (12:00, 21:00, once per day, disabled); hand check permission flow.

### 7. New feel + screens (`src/App.tsx`, `src/components/*`) — DONE (2026-12-16)
- Simple bottom navigation on phones: **Today** (safe-to-spend, checklist, quick actions) · **Plan** (estimates by account + mixed, forecasts, rules) · **Track** (transactions + filters) · **More** (accounts, categories, debts, settings).
- Warmer, personal visual style (keep dark base, one clear accent, bigger numbers, less chrome). Keep existing color meanings: green safe, amber caution, red danger.
- Settings screen: school terms, holidays, rules on/off and amounts, notification times and permission.
- Verify: browser check at phone (375px) and desktop widths; `npm run build`.

### 8. Tests, docs, final check — DONE (2026-12-16)
- New tests: `calendar.test.ts`, `estimates.test.ts`, `automation.test.ts`, `migrate.test.ts`, `notifications.test.ts`, `streak.test.ts`; extended `calculations.test.ts`. Final: 137 tests in 8 files.
- Update `PROJECT_BRAIN.md` (Current Phase, MVP checklist, Progress Log).
- Verify: `npm test`, `npx tsc --noEmit`, `npm run build` — all pass on 2026-12-16.

## Skills
- `emil-design-eng` — during Step 7 (visual feel, spacing, states, buttons).
- `animate` / `choreograph` — if checklist confirmations and tab changes need motion (Step 6–7). Keep motion small and fast.
- `mobile-native` — during Step 6–7 for tap targets, safe areas, input zoom, PWA install feel.
- `break-ui` — optional pass on Step 7 (long names, zero items, big numbers).
- Note: these are user-run skills in your setup. Suggest `/review-animations` and `/break-ui` after execution if you want a review.

## Gamification (where it fits)
- A small "confirmed today" streak on the Today screen. You win it by confirming or skipping all expected items before 9:00 PM. This makes the daily check fun, and it keeps data honest.
- "On-plan days" count per month. No points, no fake badges. Nothing that hides real overspending.

## Risks / open questions (answer before or during execution; defaults are my pick)
1. **Term dates:** Sem 1 ends Dec 18, 2026. Sem 2 starts Jan 11, 2027. What is the Sem 2 end date and the Sem 1 start date? Default: Sem 2 ends May 29, 2027. Summer = no allowance. All dates editable in Settings. (Used: Sem 1 = Aug 3 – Dec 18, 2026; Sem 2 = Jan 11 – May 29, 2027.)
2. **"holy 1k–4k during December":** User confirmed it means December holiday spending, including gifts and the semester celebration with friends. Treated as one optional December estimate of ₱1,000 (stingy low end).
3. **Frequencies of "rarely" items:** malls every 3 months, games 3×/year, study snacks monthly, finals hangout at each term end. OK?
4. **Load day:** you said weekly, no day. Default Sunday (same day as allowance). OK?
5. **AI subscription:** amount and renewal day for Google AI Pro. Default ₱300 on the 1st. You can edit it per rule.
6. **"School days"** = Monday–Friday inside a term, minus a holiday list (empty at first, editable). OK?
7. **Notifications:** local-only for now (works when the app is open or installed and running). True background push needs a server later. OK?
8. **Unconfirmed expected items:** after the day ends, they stay "overdue" until you confirm or skip. They never auto-count as real. OK?
9. **Debt:** simple lend/borrow records with partial repayments. No interest. OK?

## Out of scope (now)
- Supabase/Postgres backend swap (still the next big step after this plan).
- True background push notifications.
- Desktop/mobile wrappers (Tauri/Expo).
