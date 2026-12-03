import type { SavedAccount } from '../types';

const SAVED_ACCOUNTS_KEY = 'messageme_saved_accounts_v1';
const ASK_ON_START_KEY = 'messageme_ask_account_on_start';
const TAB_CHOSEN_KEY = 'messageme_tab_account_chosen';

export function getSavedAccounts(): SavedAccount[] {
  try {
    const raw = window.localStorage.getItem(SAVED_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SavedAccount =>
          Boolean(item && typeof item.userId === 'string' && typeof item.email === 'string')
      )
      .sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
  } catch {
    return [];
  }
}

function writeSavedAccounts(list: SavedAccount[]): SavedAccount[] {
  try {
    window.localStorage.setItem(SAVED_ACCOUNTS_KEY, JSON.stringify(list));
  } catch {
    // ignore storage limits in strict privacy mode
  }
  return list;
}

export function upsertSavedAccount(account: SavedAccount): SavedAccount[] {
  const existing = getSavedAccounts();
  const filtered = existing.filter((item) => item.userId !== account.userId);
  return writeSavedAccounts([account, ...filtered].slice(0, 8));
}

export function removeSavedAccount(userId: string): SavedAccount[] {
  const existing = getSavedAccounts();
  return writeSavedAccounts(existing.filter((item) => item.userId !== userId));
}

export function clearAllSavedAccounts(): void {
  try {
    window.localStorage.removeItem(SAVED_ACCOUNTS_KEY);
  } catch {
    // ignore
  }
}

export function getAskAccountOnStart(): boolean {
  try {
    const val = window.localStorage.getItem(ASK_ON_START_KEY);
    return val === null ? true : val === 'true';
  } catch {
    return true;
  }
}

export function setAskAccountOnStart(enabled: boolean): void {
  try {
    window.localStorage.setItem(ASK_ON_START_KEY, String(enabled));
  } catch {
    // ignore
  }
}

export function isTabAccountChosen(): boolean {
  try {
    return window.sessionStorage.getItem(TAB_CHOSEN_KEY) === '1';
  } catch {
    return true;
  }
}

export function markTabAccountChosen(): void {
  try {
    window.sessionStorage.setItem(TAB_CHOSEN_KEY, '1');
  } catch {
    // ignore
  }
}
