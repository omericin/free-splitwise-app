import type { DB } from "./types";

export const DB_VERSION = 1;
export const DB_KEY = "free-splitwise-db-v1";

export function emptyDB(): DB {
  return {
    version: DB_VERSION,
    users: [],
    groups: [],
    memberships: [],
    invites: [],
    expenses: [],
    settlements: [],
    activities: [],
    comments: [],
    revisions: [],
    notificationPrefs: {},
    currentUserId: null,
  };
}

export function loadDB(): DB | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(DB_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as DB;
    if (parsed.version !== DB_VERSION) return migrate(parsed);
    return parsed;
  } catch {
    return null;
  }
}

export function saveDB(db: DB): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(DB_KEY, JSON.stringify(db));
}

function migrate(db: DB): DB {
  return db;
}

export function resetDB(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(DB_KEY);
}
