// ============================================================
// cache.js — طبقة الكاش الموحّدة (ld_system_cache) + طوابير العمل بدون إنترنت
// ============================================================
const DB_NAME = 'ld_system_cache';
const DB_VERSION = 1;
const STORE_CACHE = 'cache';
const DIRTY_PREFIX = 'ld_dirty_ts_';

export const CACHE_KEYS = {
  EMPLOYEES: 'employees',
  EMPLOYEE_BIRTHDAYS: 'employee_birthdays_final',
  TRAINEES: 'trainees',
  TRAINEE_BIRTHDAYS: 'trainee_birthdays',
  USERS: 'users',
  SECTIONS: 'sections',
  LINKS: 'links',
  MATERIALS: 'materials',
  SETTINGS: 'settings',
  SITE_CONFIG: 'settings__doc__site_config',
  TRAINING_SCHEDULE: 'training_schedule',
  STATS_MONTHLY: 'stats_monthly',
  ACTIVITY_LOGS: 'activity_logs',
  OFFJOB_COURSES: 'offjob_courses',
  OFFJOB_SESSIONS: 'offjob_sessions',
  OFFJOB_ENROLLMENTS: 'offjob_enrollments',
  OFFJOB_REQUIRED: 'offjob_required_attendance',
  ONJOB_COURSES: 'onjob_courses',
  ONJOB_SESSIONS: 'onjob_sessions',
  ONJOB_ENROLLMENTS: 'onjob_enrollments',
  ONJOB_OFFLINE_QUEUE: 'onjob_offline_queue',
  SPOTCHECK_OFFLINE_QUEUE: 'spotcheck_offline_queue',
  TRAINEE_OFFJOB_COURSES: 'trainee_offjob_courses',
  TRAINEE_OFFJOB_SESSIONS: 'trainee_offjob_sessions',
  TRAINEE_OFFJOB_ENROLLMENTS: 'trainee_offjob_enrollments',
  SPOT_CHECKS: 'spot_checks',
  SPOT_CHECK_RESULTS: 'spot_check_results',
  TASKS: 'tasks',
  CHECKLIST_CATALOG: 'checklist_catalog',
  CHECKLIST_RECORDS: 'checklist_records',
  CROSS_PLANS: 'cross_training_plans',
  CROSS_DAILY: 'cross_training_daily',
  CROSS_FOLLOWUPS: 'cross_training_followups',
  DAILY_TASK_PEOPLE: 'daily_task_people',
  DAILY_TASK_TEMPLATES: 'daily_task_templates',
  DAILY_TASK_RECORDS: 'daily_task_records'
};

let _dbPromise = null;
const _bc = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('ld_cache_sync_v6') : null;
const _listeners = new Set();

if (_bc) {
  _bc.onmessage = (ev) => {
    const msg = ev.data || {};
    _listeners.forEach(fn => { try { fn(msg); } catch {} });
  };
}

export function onCacheBroadcast(fn) {
  _listeners.add(fn);
  return () => _listeners.delete(fn);
}

export function cacheMarkDirty(key) {
  const ts = Date.now();
  try { localStorage.setItem(DIRTY_PREFIX + key, String(ts)); } catch {}
  try { _bc?.postMessage({ type: 'dirty', key, ts }); } catch {}
}

export function cacheGetDirtyTs(key) {
  try { return Number(localStorage.getItem(DIRTY_PREFIX + key) || 0); } catch { return 0; }
}

function openCacheDB() {
  if (_dbPromise) return _dbPromise;
  _dbPromise = new Promise((resolve, reject) => {
    if (!window.indexedDB) return resolve(null);
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(STORE_CACHE)) {
        const store = db.createObjectStore(STORE_CACHE, { keyPath: 'key' });
        store.createIndex('ts', 'ts', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return _dbPromise;
}

export async function cacheSet(key, data) {
  try {
    const db = await openCacheDB();
    if (!db) return false;
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_CACHE, 'readwrite');
      const req = tx.objectStore(STORE_CACHE).put({ key, data, ts: Date.now() });
      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error);
      tx.onerror = () => reject(tx.error);
    });
  } catch { return false; }
}

export async function cacheGet(key) {
  try {
    const db = await openCacheDB();
    if (!db) return null;
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_CACHE, 'readonly');
      const req = tx.objectStore(STORE_CACHE).get(key);
      req.onsuccess = () => resolve(req.result ? req.result.data : null);
      req.onerror = () => reject(req.error);
      tx.onerror = () => reject(tx.error);
    });
  } catch { return null; }
}

export async function cacheGetRecord(key) {
  try {
    const db = await openCacheDB();
    if (!db) return null;
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_CACHE, 'readonly');
      const req = tx.objectStore(STORE_CACHE).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  } catch { return null; }
}

export async function cacheGetFresh(key, ttlMs = 12 * 3600 * 1000) {
  const rec = await cacheGetRecord(key);
  if (!rec) return null;
  const dirtyTs = cacheGetDirtyTs(key);
  if (dirtyTs > (rec.ts || 0)) return null;
  if (ttlMs > 0 && Date.now() - (rec.ts || 0) > ttlMs) return null;
  return rec.data;
}

export async function cacheGetMeta(key) {
  const rec = await cacheGetRecord(key);
  return rec ? rec.ts : null;
}

export async function cacheRemove(key) {
  try {
    const db = await openCacheDB();
    if (!db) return false;
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_CACHE, 'readwrite');
      const req = tx.objectStore(STORE_CACHE).delete(key);
      req.onsuccess = () => resolve(true);
      req.onerror = () => resolve(false);
    });
  } catch { return false; }
}

export async function cacheClear() {
  try {
    const db = await openCacheDB();
    if (!db) return false;
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_CACHE, 'readwrite');
      const req = tx.objectStore(STORE_CACHE).clear();
      req.onsuccess = () => { try { _bc?.postMessage({ type: 'clear', ts: Date.now() }); } catch {} resolve(true); };
      req.onerror = () => resolve(false);
    });
  } catch { return false; }
}

export async function cacheKeys() {
  try {
    const db = await openCacheDB();
    if (!db) return [];
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_CACHE, 'readonly');
      const req = tx.objectStore(STORE_CACHE).getAllKeys();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => resolve([]);
    });
  } catch { return []; }
}

export async function cacheGetAll() {
  try {
    const db = await openCacheDB();
    if (!db) return [];
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_CACHE, 'readonly');
      const req = tx.objectStore(STORE_CACHE).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => resolve([]);
    });
  } catch { return []; }
}

export async function cacheStats() {
  const all = await cacheGetAll();
  const keys = all.map(rec => {
    let kb = 0;
    try { kb = Math.round((new Blob([JSON.stringify(rec.data)]).size / 1024) * 10) / 10; } catch {}
    return {
      key: rec.key,
      count: Array.isArray(rec.data) ? rec.data.length : (rec.data ? 1 : 0),
      sizeKB: kb,
      ts: rec.ts || 0,
      updatedAt: rec.ts ? new Date(rec.ts).toISOString() : null
    };
  }).sort((a, b) => b.sizeKB - a.sizeKB);
  const totalKB = Math.round(keys.reduce((s, k) => s + k.sizeKB, 0) * 10) / 10;
  return { count: keys.length, totalKB, keys };
}

export async function cacheDestroy() {
  _dbPromise = null;
  return new Promise((resolve) => {
    const req = indexedDB.deleteDatabase(DB_NAME);
    req.onsuccess = () => resolve(true);
    req.onerror = () => resolve(false);
  });
}

export async function cacheSelfTest() {
  try { const k = '__selftest__'; await cacheSet(k, { ok: true }); const v = await cacheGet(k); await cacheRemove(k); return Boolean(v && v.ok); } catch { return false; }
}
