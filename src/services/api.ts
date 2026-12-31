import { AppDatabase } from '../types';
import { INITIAL_DB } from '../data/seedData';
import { apiUrl } from './apiUrl';

const STORAGE_KEY = 'agromar_mtto_pro_db_v1';

export async function loadDatabase(): Promise<{ db: AppDatabase; source: 'api' | 'local' }> {
  try {
    const res = await fetch(apiUrl('/api/state'), { headers: { Accept: 'application/json' } });
    if (res.ok) {
      const json = await res.json();
      if (json?.ok && json.data && Array.isArray(json.data.users)) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(json.data));
        return { db: json.data as AppDatabase, source: 'api' };
      }
      // API is reachable but empty -> seed it
      const seeded = getLocalOrSeed();
      await saveDatabase(seeded);
      return { db: seeded, source: 'api' };
    }
  } catch {
    // Fallback to localStorage
  }
  return { db: getLocalOrSeed(), source: 'local' };
}

export async function saveDatabase(db: AppDatabase, onNumbers?: (numbers: Record<string, string>) => void): Promise<'api' | 'local'> {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  try {
    const res = await fetch(apiUrl('/api/state'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(db),
    });
    if (res.ok) {
      const result = await res.json();
      if (result.otNumbers) {
        const numbers = result.otNumbers;
        const forms = db.forms.map(f => f.code === 'PH-R-505' && numbers[f.id]
          ? { ...f, correlative: numbers[f.id] } : f);
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...db, forms }));
        onNumbers?.(numbers);
      }
      return 'api';
    }
  } catch {
    // Offline / local mode
  }
  return 'local';
}

function getLocalOrSeed(): AppDatabase {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.users)) return parsed as AppDatabase;
    }
  } catch {
    // ignore corrupted storage
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_DB));
  return INITIAL_DB;
}
