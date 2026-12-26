const KEY = 'learn.progress.completed';

/** Ids of the lessons this browser has marked as read. */
export function readProgress(): Set<string> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return new Set(Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string') : []);
  } catch {
    return new Set();
  }
}

/** Returns false when the browser does not allow storage. */
export function writeProgress(ids: Set<string>): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify([...ids]));
    return true;
  } catch {
    return false;
  }
}
