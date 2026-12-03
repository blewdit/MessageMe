import type { SavedAccount } from '../types';

const SAVED_ACCOUNTS_KEY = 'messageme_saved_accounts_v1';
const ASK_ON_START_KEY = 'messageme_ask_account_on_start';
const TAB_CHOSEN_KEY = 'messageme_tab_account_chosen';

let memoryVault: SavedAccount[] = [];
let memoryAskOnStart = true;
let memoryTabChosen = false;

function normalizeAccounts(rawList: unknown): SavedAccount[] {
  if (!Array.isArray(rawList)) return [];
  return rawList
    .filter(
      (item): item is SavedAccount =>
        Boolean(item && typeof item.userId === 'string' && typeof item.email === 'string')
    )
    .sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
}

export function getSavedAccounts(): SavedAccount[] {
  try {
    const raw = window.localStorage.getItem(SAVED_ACCOUNTS_KEY);
    if (!raw) return memoryVault;
    const parsed = normalizeAccounts(JSON.parse(raw));
    memoryVault = parsed;
    return parsed;
  } catch {
    return memoryVault;
  }
}

function writeSavedAccounts(list: SavedAccount[]): SavedAccount[] {
  memoryVault = list;
  try {
    window.localStorage.setItem(SAVED_ACCOUNTS_KEY, JSON.stringify(list));
  } catch {
    // ignore storage limits in strict privacy mode
  }
  return list;
}

export function upsertSavedAccount(account: SavedAccount): SavedAccount[] {
  const existing = getSavedAccounts();
  const prev = existing.find((item) => item.userId === account.userId);
  const merged: SavedAccount = {
    ...account,
    fullName:
      account.fullName && account.fullName !== account.email.split('@')[0]
        ? account.fullName
        : prev?.fullName || account.fullName,
    username: account.username ?? prev?.username ?? null,
    avatarUrl: account.avatarUrl ?? prev?.avatarUrl ?? null,
  };
  const filtered = existing.filter((item) => item.userId !== account.userId);
  return writeSavedAccounts([merged, ...filtered].slice(0, 8));
}

export function removeSavedAccount(userId: string): SavedAccount[] {
  const existing = getSavedAccounts();
  return writeSavedAccounts(existing.filter((item) => item.userId !== userId));
}

export function clearAllSavedAccounts(): void {
  memoryVault = [];
  try {
    window.localStorage.removeItem(SAVED_ACCOUNTS_KEY);
  } catch {
    // ignore
  }
}

export function getAskAccountOnStart(): boolean {
  try {
    const val = window.localStorage.getItem(ASK_ON_START_KEY);
    if (val === null) return memoryAskOnStart;
    memoryAskOnStart = val === 'true';
    return memoryAskOnStart;
  } catch {
    return memoryAskOnStart;
  }
}

export function setAskAccountOnStart(enabled: boolean): void {
  memoryAskOnStart = enabled;
  try {
    window.localStorage.setItem(ASK_ON_START_KEY, String(enabled));
  } catch {
    // ignore
  }
}

export function isTabAccountChosen(): boolean {
  try {
    if (window.sessionStorage.getItem(TAB_CHOSEN_KEY) === '1') {
      memoryTabChosen = true;
      return true;
    }
    return memoryTabChosen;
  } catch {
    return memoryTabChosen;
  }
}

export function markTabAccountChosen(): void {
  memoryTabChosen = true;
  try {
    window.sessionStorage.setItem(TAB_CHOSEN_KEY, '1');
  } catch {
    // ignore
  }
}
