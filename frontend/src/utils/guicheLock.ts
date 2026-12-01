const LOCK_STORAGE_KEY = 'cartorio_guiches_ocupados';
const TAB_ID_KEY = 'cartorio_tab_id';
const LOCK_TTL_MS = 6000;

interface GuicheLockEntry {
  tabId: string;
  updatedAt: number;
}

type GuicheLockMap = Record<string, GuicheLockEntry>;

/** Returns a stable ID for the current browser tab (isolated per tab via sessionStorage). */
export function getCurrentTabId(): string {
  let tabId = sessionStorage.getItem(TAB_ID_KEY);
  if (!tabId) {
    tabId = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem(TAB_ID_KEY, tabId);
  }
  return tabId;
}

function readLocks(): GuicheLockMap {
  try {
    const raw = localStorage.getItem(LOCK_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as GuicheLockMap;
    const now = Date.now();
    const active: GuicheLockMap = {};
    for (const [guicheId, entry] of Object.entries(parsed)) {
      if (entry && typeof entry.tabId === 'string' && now - entry.updatedAt <= LOCK_TTL_MS) {
        active[guicheId] = entry;
      }
    }
    return active;
  } catch {
    return {};
  }
}

function writeLocks(locks: GuicheLockMap): void {
  localStorage.setItem(LOCK_STORAGE_KEY, JSON.stringify(locks));
}

/** Lists guichê IDs currently locked by OTHER tabs. */
export function getGuichesOcupadosPorOutraAba(): Set<string> {
  const myTabId = getCurrentTabId();
  const locks = readLocks();
  const ocupados = new Set<string>();
  for (const [guicheId, entry] of Object.entries(locks)) {
    if (entry.tabId !== myTabId) {
      ocupados.add(guicheId);
    }
  }
  return ocupados;
}

/** Attempts to lock a guichê for the current tab. Returns false if another tab already holds it. */
export function tentarOcuparGuiche(guicheId: string): boolean {
  const myTabId = getCurrentTabId();
  const locks = readLocks();
  const existing = locks[guicheId];

  if (existing && existing.tabId !== myTabId) {
    return false;
  }

  locks[guicheId] = { tabId: myTabId, updatedAt: Date.now() };
  writeLocks(locks);
  return true;
}

/** Refreshes the heartbeat timestamp for the guichê held by the current tab. */
export function renovarLockGuiche(guicheId: string): void {
  const myTabId = getCurrentTabId();
  const locks = readLocks();
  const existing = locks[guicheId];
  if (!existing || existing.tabId === myTabId) {
    locks[guicheId] = { tabId: myTabId, updatedAt: Date.now() };
    writeLocks(locks);
  }
}

/** Releases a specific guichê lock if held by the current tab. */
export function liberarGuiche(guicheId: string): void {
  const myTabId = getCurrentTabId();
  const locks = readLocks();
  if (locks[guicheId]?.tabId === myTabId) {
    delete locks[guicheId];
    writeLocks(locks);
  }
}

export { LOCK_STORAGE_KEY };
