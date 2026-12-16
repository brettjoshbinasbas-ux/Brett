/**
 * Small UI preferences kept in localStorage.
 * Only remembers the last-used account and category per action so quick
 * logging stays fast. Finance data itself stays in loadData/saveData.
 */

export interface UiPreferences {
  lastAccountId?: string;
  lastExpenseCategoryId?: string;
  lastIncomeCategoryId?: string;
  lastTransferFromId?: string;
  lastTransferToId?: string;
  lastDebtAccountId?: string;
  lastLostAccountId?: string;
}

const PREFS_KEY = 'brett_prefs_v1';

export function loadPreferences(): UiPreferences {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return {};
    return parsed as UiPreferences;
  } catch {
    return {};
  }
}

export function savePreferences(preferences: UiPreferences): void {
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(preferences));
  } catch {
    // Storage may be full or blocked. Defaults still work.
  }
}
