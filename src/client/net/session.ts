export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const NAME_KEY = "champul2:name";
const sessionKey = (code: string): string => `champul2:session:${code}`;

function safe<T>(label: string, fallback: T, fn: () => T): T {
  try {
    return fn();
  } catch (error) {
    console.error(`storage ${label} failed`, error);
    return fallback;
  }
}

export function loadName(storage: StorageLike): string | null {
  return safe("loadName", null, () => storage.getItem(NAME_KEY));
}

export function saveName(storage: StorageLike, name: string): void {
  safe("saveName", undefined, () => storage.setItem(NAME_KEY, name));
}

export function loadSession(storage: StorageLike, code: string): string | null {
  return safe("loadSession", null, () => storage.getItem(sessionKey(code)));
}

export function saveSession(storage: StorageLike, code: string, id: string): void {
  safe("saveSession", undefined, () => storage.setItem(sessionKey(code), id));
}

export function clearSession(storage: StorageLike, code: string): void {
  safe("clearSession", undefined, () => storage.removeItem(sessionKey(code)));
}
