// ============================================================
// database.js — الطبقة الموحدة (Firestore + IndexedDB + Audit Log + Monthly Rollups + Yearly Archive + App Check)
// ============================================================
import { initializeApp, getApps, deleteApp } from "https://www.gstatic.com/firebasejs/12.16.0/firebase-app.js";
import {
    initializeFirestore, getFirestore, persistentLocalCache, persistentMultipleTabManager,
    collection, doc, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc, writeBatch,
    query, where, orderBy, limit, increment
} from "https://www.gstatic.com/firebasejs/12.16.0/firebase-firestore.js";
import { getAuth, createUserWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/12.16.0/firebase-auth.js";

import {
    cacheSet, cacheGet, cacheGetMeta, cacheGetFresh, cacheRemove, cacheClear,
    cacheStats, cacheMarkDirty, onCacheBroadcast, CACHE_KEYS
} from './cache.js';

// ==================== إعدادات فيربيز المشروع الأساسي ====================
// ⚠️ ضع مفاتيح مشروع Firebase الأساسي هنا مرة واحدة
const firebaseConfig = {
    apiKey: "AIzaSyDOFd1M8IIxG7UyLdGHpu24TzC77kBa740",
    authDomain: "training-lb-1945b.firebaseapp.com",
    projectId: "training-lb-1945b",
    storageBucket: "training-lb-1945b.firebasestorage.app",
    messagingSenderId: "202134601199",
    appId: "1:202134601199:web:86d145ef5fe762f247ca1a",
    measurementId: "G-9KMSG3M4P1"
};


// اختياري: ضع مفتاح reCAPTCHA v3 Site Key هنا عند تفعيل Firebase App Check
export const APP_CHECK_RECAPTCHA_SITE_KEY = "";

export const app = getApps().find(a => a.name === '[DEFAULT]') || initializeApp(firebaseConfig);

let _db;
try {
    _db = initializeFirestore(app, {
        localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
    });
} catch {
    _db = getFirestore(app);
}
export const db = _db;
export const auth = getAuth(app);

// تفعيل Firebase App Check تلقائياً عند إضافة مفتاح reCAPTCHA v3
if (APP_CHECK_RECAPTCHA_SITE_KEY && !APP_CHECK_RECAPTCHA_SITE_KEY.includes('YOUR_')) {
    import("https://www.gstatic.com/firebasejs/12.16.0/firebase-app-check.js")
        .then(({ initializeAppCheck, ReCaptchaV3Provider }) => {
            initializeAppCheck(app, {
                provider: new ReCaptchaV3Provider(APP_CHECK_RECAPTCHA_SITE_KEY),
                isTokenAutoRefreshEnabled: true
            });
        }).catch(() => {});
}

const SITE_CONFIG_LS_KEY = 'ld_site_config_v1';
const DEFAULT_SITE_CONFIG = {
    id: 'site_config',
    siteTitle: 'نظام إدارة التعليم والتطوير',
    siteSubtitle: 'Long Beach Resort Hurghada — L&D',
    footerText: '© 2026 Mina Gamal L&D — جميع الحقوق محفوظة',
    logoUrl: 'logo.png',
    primaryColor: '#0B2A6B',
    primaryDark: '#071d4d',
    accentColor: '#D89A2B',
    fontSize: 15,
    compactMode: false,
    cacheTtlHours: 12,
    coverageTargetPct: 80,
    announcementEnabled: false,
    announcementText: '',
    announcementColor: '#0B2A6B'
};

function getCacheTtlMs() {
    try {
        const cfg = JSON.parse(localStorage.getItem(SITE_CONFIG_LS_KEY) || 'null');
        const hrs = Number(cfg?.cacheTtlHours || 12);
        return Math.max(1, Math.min(72, hrs)) * 60 * 60 * 1000;
    } catch { return 12 * 60 * 60 * 1000; }
}

const CACHE_VERSION = 6;
const memoryCache = new Map();
const pendingRequests = new Map();

onCacheBroadcast((msg) => {
    if (msg.type === 'clear') memoryCache.clear();
    else if (msg.type === 'dirty' && msg.key) {
        memoryCache.delete(msg.key);
        for (const key of Array.from(memoryCache.keys())) {
            if (key.startsWith(`${msg.key}__`)) memoryCache.delete(key);
        }
    }
});

function loadFromMemory(collectionName) { return memoryCache.has(collectionName) ? memoryCache.get(collectionName) : null; }
async function loadFromIndexedDB(collectionName) { try { return await cacheGetFresh(collectionName, getCacheTtlMs()); } catch { return null; } }
async function saveCache(collectionName, data, broadcast = false) {
    try { memoryCache.set(collectionName, data); await cacheSet(collectionName, data); if (broadcast) cacheMarkDirty(collectionName); } catch {}
}
async function updateCache(collectionName, id, newData) {
    let cached = loadFromMemory(collectionName) || await loadFromIndexedDB(collectionName);
    if (!Array.isArray(cached)) return false;
    const index = cached.findIndex(item => String(item.id) === String(id));
    if (index !== -1) { cached[index] = { ...cached[index], ...newData }; await saveCache(collectionName, cached); return true; }
    return false;
}
async function removeCacheItem(collectionName, id) {
    let cached = loadFromMemory(collectionName) || await loadFromIndexedDB(collectionName);
    if (!Array.isArray(cached)) return false;
    const filtered = cached.filter(item => String(item.id) !== String(id));
    if (filtered.length !== cached.length) { await saveCache(collectionName, filtered); return true; }
    return false;
}
async function removeCacheItems(collectionName, idsArray) {
    let cached = loadFromMemory(collectionName) || await loadFromIndexedDB(collectionName);
    if (!Array.isArray(cached)) return false;
    const idSet = new Set(idsArray.map(id => String(id)));
    const filtered = cached.filter(item => !idSet.has(String(item.id)));
    if (filtered.length !== cached.length) { await saveCache(collectionName, filtered); return true; }
    return false;
}
async function addToCache(collectionName, item) {
    let cached = loadFromMemory(collectionName) || await loadFromIndexedDB(collectionName);
    if (!Array.isArray(cached)) return false;
    const idx = cached.findIndex(c => String(c.id) === String(item.id));
    if (idx === -1) cached.push(item); else cached[idx] = { ...cached[idx], ...item };
    await saveCache(collectionName, cached);
    return true;
}
async function fetchFromFirestore(collectionName) {
    if (pendingRequests.has(collectionName)) return pendingRequests.get(collectionName);
    const promise = (async () => {
        try {
            const querySnapshot = await getDocs(collection(db, collectionName));
            const data = querySnapshot.docs.map(d => ({ id: d.id, ...d.data() }));
            await saveCache(collectionName, data);
            return data;
        } finally {
            pendingRequests.delete(collectionName);
        }
    })();
    pendingRequests.set(collectionName, promise);
    return promise;
}
async function loadData(collectionName) {
    let data = loadFromMemory(collectionName);
    if (data) return data;
    data = await loadFromIndexedDB(collectionName);
    if (data) { memoryCache.set(collectionName, data); return data; }
    return await fetchFromFirestore(collectionName);
}

// ==================== سجل المراجعة التلقائي (Audit Log) ====================
const SKIP_AUDIT_COLS = new Set(['activity_logs', 'stats_monthly', 'chat_messages']);
async function recordAudit(action, collectionName, targetId, details = '') {
    if (SKIP_AUDIT_COLS.has(collectionName)) return;
    try {
        const u = auth.currentUser;
        if (!u) return;
        const page = window.location.pathname.split('/').pop() || 'index.html';
        await addDoc(collection(db, 'activity_logs'), {
            action,
            collection: collectionName,
            targetId: String(targetId || '-'),
            details: String(details || '').slice(0, 240),
            page,
            userUid: u.uid,
            userEmail: u.email || 'unknown',
            userName: window.LD_USER?.displayName || u.displayName || (u.email ? u.email.split('@')[0] : 'مستخدم'),
            timestamp: new Date().toISOString(),
            tsMs: Date.now()
        });
    } catch {}
}

// تحديث إحصائيات الشهر تلقائياً عند إضافة جلسة Off-Job أو حضور
async function autoBumpMonthlyStats(storeName, data) {
    try {
        const dtStr = String(data?.session_date || data?.completion_date || data?.date || new Date().toISOString().slice(0,10)).slice(0, 7);
        if (!/^\d{4}-\d{2}$/.test(dtStr)) return;
        if (storeName === 'offjob_sessions') {
            await setDoc(doc(db, 'stats_monthly', dtStr), { id: dtStr, yearMonth: dtStr, offjobSessions: increment(1), updatedAt: new Date().toISOString() }, { merge: true });
        } else if (storeName === 'offjob_enrollments') {
            await setDoc(doc(db, 'stats_monthly', dtStr), { id: dtStr, yearMonth: dtStr, offjobAttendances: increment(1), updatedAt: new Date().toISOString() }, { merge: true });
        } else if (storeName === 'spot_checks') {
            await setDoc(doc(db, 'stats_monthly', dtStr), { id: dtStr, yearMonth: dtStr, spotChecksCount: increment(1), updatedAt: new Date().toISOString() }, { merge: true });
        }
    } catch {}
}

export const DB = {
    async init() { return Promise.resolve(); },

    async logActivity(action, collectionName, targetId = '-', details = '') {
        return recordAudit(action, collectionName, targetId, details);
    },

    async getAuditLogs(maxCount = 250) {
        try {
            const q = query(collection(db, 'activity_logs'), orderBy('tsMs', 'desc'), limit(maxCount));
            const snap = await getDocs(q);
            return snap.docs.map(d => ({ id: d.id, ...d.data() }));
        } catch {
            const snap = await getDocs(collection(db, 'activity_logs'));
            return snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.tsMs || 0) - (a.tsMs || 0)).slice(0, maxCount);
        }
    },

    async insert(storeName, data) {
        let id = data.id;
        if (id) {
            await setDoc(doc(db, storeName, String(id)), data, { merge: true });
        } else {
            const docRef = await addDoc(collection(db, storeName), data);
            id = docRef.id;
            await updateDoc(docRef, { id });
            data.id = id;
        }
        await addToCache(storeName, data);
        // ✅ مسح كاش التاريخ تلقائياً حتى تظهر البيانات الجديدة فوراً
        const recDate = data.date || data.task_date;
        if (recDate) await this.invalidateDate(storeName, recDate);
        cacheMarkDirty(storeName);
        recordAudit('CREATE', storeName, id, data.title || data.fullName || data.name || data.course_name || data.session_code || '');
        autoBumpMonthlyStats(storeName, data);
        return id;
    },

    async update(storeName, data) {
        if (!data.id) throw new Error("ID required for update");
        await setDoc(doc(db, storeName, String(data.id)), data, { merge: true });
        await updateCache(storeName, data.id, data);
        const singleKey = `${storeName}__doc__${data.id}`;
        memoryCache.set(singleKey, data);
        await cacheSet(singleKey, data);
        // ✅ مسح كاش التاريخ تلقائياً
        const recDate = data.date || data.task_date;
        if (recDate) await this.invalidateDate(storeName, recDate);
        cacheMarkDirty(storeName);
        recordAudit('UPDATE', storeName, data.id, data.title || data.fullName || data.name || data.email || '');
        return data.id;
    },

    async get(storeName, id, force = false) {
        try {
            if (!force) {
                const mem = loadFromMemory(storeName);
                if (Array.isArray(mem)) { const found = mem.find(item => String(item.id) === String(id)); if (found) return found; }
                const idb = await loadFromIndexedDB(storeName);
                if (Array.isArray(idb)) { memoryCache.set(storeName, idb); const found = idb.find(item => String(item.id) === String(id)); if (found) return found; }
                const singleKey = `${storeName}__doc__${id}`;
                if (memoryCache.has(singleKey)) return memoryCache.get(singleKey);
                const idbDoc = await cacheGetFresh(singleKey, getCacheTtlMs());
                if (idbDoc) { memoryCache.set(singleKey, idbDoc); return idbDoc; }
            }
            const docSnap = await getDoc(doc(db, storeName, String(id)));
            if (docSnap.exists()) {
                const data = { id: docSnap.id, ...docSnap.data() };
                const singleKey = `${storeName}__doc__${id}`;
                memoryCache.set(singleKey, data);
                await cacheSet(singleKey, data);
                await addToCache(storeName, data);
                return data;
            }
            return null;
        } catch (error) { throw error; }
    },

    async getAll(storeName) { return await loadData(storeName); },

    async getRangeCached(cacheKey, fetcherFn, ttlMs = 72 * 3600 * 1000, force = false) {
        if (!force) {
            if (memoryCache.has(cacheKey)) return { data: memoryCache.get(cacheKey), source: 'cache' };
            const cached = await cacheGetFresh(cacheKey, ttlMs);
            if (cached !== null) { memoryCache.set(cacheKey, cached); return { data: cached, source: 'cache' }; }
        }
        const fresh = await fetcherFn();
        memoryCache.set(cacheKey, fresh);
        await cacheSet(cacheKey, fresh);
        return { data: fresh, source: 'firebase' };
    },

    async getRecordsByDate(storeName, date, dateField = 'task_date') {
        try {
            if (!date) return [];
            // ✅ تضمين dateField في مفتاح الكاش لمنع تداخل البيانات
            const cacheKey = `${storeName}__date__${dateField}__${date}`;
            if (memoryCache.has(cacheKey)) return memoryCache.get(cacheKey);
            const idbCached = await cacheGetFresh(cacheKey, 2 * 3600 * 1000);
            if (Array.isArray(idbCached)) { memoryCache.set(cacheKey, idbCached); return idbCached; }
            const querySnapshot = await getDocs(query(collection(db, storeName), where(dateField, "==", date)));
            const data = querySnapshot.docs.map(d => ({ id: d.id, ...d.data() }));
            memoryCache.set(cacheKey, data);
            await cacheSet(cacheKey, data);
            return data;
        } catch {
            const all = await this.getAll(storeName);
            return (all || []).filter(r => String(r[dateField]) === String(date));
        }
    },

    async queryWhereIn(storeName, field, values) {
        if (!values || values.length === 0) return [];
        const CHUNK = 30;
        const promises = [];
        for (let i = 0; i < values.length; i += CHUNK) promises.push(getDocs(query(collection(db, storeName), where(field, "in", values.slice(i, i + CHUNK)))));
        const snaps = await Promise.all(promises);
        const results = [];
        snaps.forEach(s => s.docs.forEach(d => results.push({ id: d.id, ...d.data() })));
        return results;
    },

    async delete(storeName, id) {
        // ✅ معرفة تاريخ السجل قبل حذفه لمسح كاش اليوم
        let recDate = null;
        try {
            const existing = await this.get(storeName, id);
            recDate = existing?.date || existing?.task_date || null;
        } catch {}
        await deleteDoc(doc(db, storeName, String(id)));
        await removeCacheItem(storeName, id);
        await cacheRemove(`${storeName}__doc__${id}`);
        memoryCache.delete(`${storeName}__doc__${id}`);
        if (recDate) await this.invalidateDate(storeName, recDate);
        cacheMarkDirty(storeName);
        recordAudit('DELETE', storeName, id, 'تم حذف السجل');
    },

    async bulkDelete(storeName, idsArray) {
        if (!idsArray || idsArray.length === 0) return 0;
        const CHUNK_SIZE = 400;
        let deleted = 0;
        for (let i = 0; i < idsArray.length; i += CHUNK_SIZE) {
            const chunk = idsArray.slice(i, i + CHUNK_SIZE);
            const batch = writeBatch(db);
            chunk.forEach(id => batch.delete(doc(db, storeName, String(id))));
            await batch.commit();
            deleted += chunk.length;
        }
        await removeCacheItems(storeName, idsArray);
        // ✅ مسح كاش التواريخ في الذاكرة و IndexedDB
        await this.invalidate(storeName);
        recordAudit('BULK_DELETE', storeName, `${deleted} سجل`, `حذف جماعي لـ ${deleted} سجل`);
        return deleted;
    },

    async filter(storeName, predicate) { return (await loadData(storeName)).filter(predicate); },
    async find(storeName, predicate) { return (await loadData(storeName)).find(predicate) || null; },

    async bulkInsert(storeName, dataArray) {
        if (!dataArray || dataArray.length === 0) return [];
        const CHUNK_SIZE = 200;
        const results = [];
        for (let i = 0; i < dataArray.length; i += CHUNK_SIZE) {
            const chunk = dataArray.slice(i, i + CHUNK_SIZE);
            const batch = writeBatch(db);
            const chunkResults = [];
            chunk.forEach(item => {
                const docRef = item.id ? doc(db, storeName, String(item.id)) : doc(collection(db, storeName));
                const itemData = item.id ? item : { ...item, id: docRef.id };
                batch.set(docRef, itemData, { merge: true });
                chunkResults.push(itemData);
            });
            await batch.commit();
            results.push(...chunkResults);
        }
        try {
            const currentData = await loadFromIndexedDB(storeName) || loadFromMemory(storeName);
            if (Array.isArray(currentData)) {
                const map = new Map(currentData.map(it => [String(it.id), it]));
                results.forEach(it => map.set(String(it.id), it));
                await saveCache(storeName, Array.from(map.values()));
            }
        } catch {}
        // ✅ مسح كاش التواريخ المتأثرة
        const dates = new Set(results.map(it => it.date || it.task_date).filter(Boolean));
        for (const dt of dates) {
            await this.invalidateDate(storeName, dt);
        }
        cacheMarkDirty(storeName);
        recordAudit('BULK_IMPORT', storeName, `${results.length} سجل`, `استيراد/تحديث ${results.length} سجل`);
        return results;
    },

    async refresh(collectionName) {
        memoryCache.delete(collectionName);
        for (const key of Array.from(memoryCache.keys())) {
            if (key.startsWith(`${collectionName}__`)) {
                memoryCache.delete(key);
                try { await cacheRemove(key); } catch {}
            }
        }
        await cacheRemove(collectionName);
        cacheMarkDirty(collectionName);
        return await fetchFromFirestore(collectionName);
    },

    async refreshAll() {
        const cols = Array.from(memoryCache.keys()).filter(k => !k.includes('__'));
        const results = {};
        for (const c of cols) results[c] = await this.refresh(c);
        return results;
    },

    async clearCache() {
        memoryCache.clear();
        await cacheClear();
        try {
            Object.keys(localStorage).filter(k => k.startsWith('db_cache_') || k.startsWith('ld_dirty_ts_')).forEach(k => localStorage.removeItem(k));
        } catch {}
        return true;
    },

    async cacheInfo() {
        const stats = await cacheStats();
        return {
            version: CACHE_VERSION, ttlHours: getCacheTtlMs() / 3600000,
            memoryCount: memoryCache.size, totalKB: stats.totalKB,
            indexedDBCollections: stats.keys.map(k => ({
                name: k.key, count: k.count, sizeKB: k.sizeKB,
                timestamp: k.updatedAt, expired: k.ts ? (Date.now() - k.ts > getCacheTtlMs()) : true
            }))
        };
    },

    async invalidate(collectionName) {
        memoryCache.delete(collectionName);
        for (const key of Array.from(memoryCache.keys())) {
            if (key.startsWith(`${collectionName}__`)) {
                memoryCache.delete(key);
                try { await cacheRemove(key); } catch {}
            }
        }
        await cacheRemove(collectionName);
        cacheMarkDirty(collectionName);
        return true;
    },

    async invalidateDate(storeName, date) {
        if (!date) return true;
        const legacyKey = `${storeName}__date__${date}`;
        memoryCache.delete(legacyKey);
        try { await cacheRemove(legacyKey); } catch {}

        // مسح جميع مفاتيح التواريخ لهذا اليوم بغض النظر عن اسم dateField
        const suffix = `__${date}`;
        const prefix = `${storeName}__date__`;
        for (const key of Array.from(memoryCache.keys())) {
            if (key.startsWith(prefix) && key.endsWith(suffix)) {
                memoryCache.delete(key);
                try { await cacheRemove(key); } catch {}
            }
        }
        try { await cacheRemove(`${prefix}date__${date}`); } catch {}
        try { await cacheRemove(`${prefix}task_date__${date}`); } catch {}
        return true;
    },

    // ==================== مستندات التلخيص الشهري (stats_monthly/YYYY-MM — 12 قراءة سنوياً!) ====================
    async saveMonthlySummary(ym, partialSummary) {
        if (!/^\d{4}-\d{2}$/.test(String(ym || ''))) return;
        const payload = { id: ym, yearMonth: ym, ...partialSummary, updatedAt: new Date().toISOString() };
        await setDoc(doc(db, 'stats_monthly', ym), payload, { merge: true });
        cacheMarkDirty('stats_monthly');
        return payload;
    },

    async incrementMonthlyRollup(ym, deltas = {}) {
        if (!/^\d{4}-\d{2}$/.test(String(ym || ''))) return;
        const upd = { id: ym, yearMonth: ym, updatedAt: new Date().toISOString() };
        Object.entries(deltas).forEach(([k, v]) => { if (typeof v === 'number' && v !== 0) upd[k] = increment(v); });
        try { await setDoc(doc(db, 'stats_monthly', ym), upd, { merge: true }); } catch {}
    },

    async getMonthlySummaries(year = null) {
        const all = await this.getAll('stats_monthly');
        const list = Array.isArray(all) ? all : [];
        const filtered = year ? list.filter(x => String(x.id || x.yearMonth || '').startsWith(String(year))) : list;
        return filtered.sort((a, b) => String(a.id).localeCompare(String(b.id)));
    },

    // ==================== أرشفة السنوات المنتهية (yearly_archives/archive_YYYY) ====================
    async saveYearlyArchive(year, snapshotObj) {
        const docId = `archive_${year}`;
        const payload = {
            id: docId, year: Number(year),
            archivedAt: new Date().toISOString(),
            archivedBy: auth.currentUser?.email || 'admin',
            ...snapshotObj
        };
        await setDoc(doc(db, 'yearly_archives', docId), payload, { merge: true });
        recordAudit('ARCHIVE', 'yearly_archives', docId, `أرشفة بيانات عام ${year}`);
        return payload;
    },

    // ==================== طابور Spot Checks بدون إنترنت ====================
    async getOfflineSpotCheckQueue() {
        const q = await cacheGet(CACHE_KEYS.SPOTCHECK_OFFLINE_QUEUE);
        return Array.isArray(q) ? q : [];
    },

    async enqueueOfflineSpotCheck(payload) {
        const q = await this.getOfflineSpotCheckQueue();
        q.push({ ...payload, queuedAt: new Date().toISOString(), queueId: 'sc_' + Date.now() });
        await cacheSet(CACHE_KEYS.SPOTCHECK_OFFLINE_QUEUE, q);
        return q.length;
    },

    async flushOfflineSpotChecks() {
        const q = await this.getOfflineSpotCheckQueue();
        if (!q.length || !navigator.onLine) return { synced: 0, remaining: q.length };
        const remaining = [];
        let synced = 0;
        for (const item of q) {
            try {
                if (item.spotCheckDoc) await this.insert('spot_checks', item.spotCheckDoc);
                if (Array.isArray(item.resultsDocs) && item.resultsDocs.length) {
                    await this.bulkInsert('spot_check_results', item.resultsDocs);
                }
                synced++;
            } catch {
                remaining.push(item);
            }
        }
        await cacheSet(CACHE_KEYS.SPOTCHECK_OFFLINE_QUEUE, remaining);
        return { synced, remaining: remaining.length };
    },

    // ==================== إعدادات الموقع العامة ====================
    getSiteConfigSync() {
        try {
            const raw = localStorage.getItem(SITE_CONFIG_LS_KEY);
            return raw ? { ...DEFAULT_SITE_CONFIG, ...JSON.parse(raw) } : { ...DEFAULT_SITE_CONFIG };
        } catch { return { ...DEFAULT_SITE_CONFIG }; }
    },

    async getSiteConfig(force = false) {
        if (!force) {
            const mem = memoryCache.get('settings__doc__site_config');
            if (mem) return { ...DEFAULT_SITE_CONFIG, ...mem };
            const idb = await cacheGetFresh('settings__doc__site_config', getCacheTtlMs());
            if (idb) {
                const merged = { ...DEFAULT_SITE_CONFIG, ...idb };
                memoryCache.set('settings__doc__site_config', merged);
                try { localStorage.setItem(SITE_CONFIG_LS_KEY, JSON.stringify(merged)); } catch {}
                return merged;
            }
        }
        try {
            const snap = await getDoc(doc(db, 'settings', 'site_config'));
            const merged = { ...DEFAULT_SITE_CONFIG, ...(snap.exists() ? snap.data() : {}) };
            memoryCache.set('settings__doc__site_config', merged);
            await cacheSet('settings__doc__site_config', merged);
            try { localStorage.setItem(SITE_CONFIG_LS_KEY, JSON.stringify(merged)); } catch {}
            return merged;
        } catch { return this.getSiteConfigSync(); }
    },

    async saveSiteConfig(cfg) {
        const merged = { ...DEFAULT_SITE_CONFIG, ...cfg, id: 'site_config', updatedAt: new Date().toISOString() };
        await setDoc(doc(db, 'settings', 'site_config'), merged, { merge: true });
        memoryCache.set('settings__doc__site_config', merged);
        await cacheSet('settings__doc__site_config', merged);
        try { localStorage.setItem(SITE_CONFIG_LS_KEY, JSON.stringify(merged)); } catch {}
        cacheMarkDirty('settings__doc__site_config');
        cacheMarkDirty('settings');
        recordAudit('SETTINGS', 'settings', 'site_config', 'تحديث إعدادات وهوية الموقع');
        return merged;
    },

    async createAuthUser(email, password, profileData = {}) {
        const cleanEmail = String(email || '').trim().toLowerCase();
        if (!cleanEmail || !password || password.length < 6) throw new Error('يرجى إدخال بريد إلكتروني صحيح وكلمة مرور لا تقل عن 6 أحرف.');
        const secondaryApp = initializeApp(firebaseConfig, 'ldAdminUserCreator_' + Date.now());
        const secondaryAuth = getAuth(secondaryApp);
        try {
            const cred = await createUserWithEmailAndPassword(secondaryAuth, cleanEmail, password);
            const uid = cred.user.uid;
            await signOut(secondaryAuth);
            const userDoc = {
                id: uid, uid, email: cleanEmail, username: cleanEmail,
                displayName: (profileData.displayName || cleanEmail.split('@')[0]).trim(),
                department: (profileData.department || '').trim(),
                role: profileData.role === 'admin' ? 'admin' : 'user',
                active: profileData.active !== false,
                permissionsConfigured: true,
                permissions: Array.isArray(profileData.permissions) ? profileData.permissions : [],
                allowedPages: Array.isArray(profileData.allowedPages) ? profileData.allowedPages : [],
                deniedPages: Array.isArray(profileData.deniedPages) ? profileData.deniedPages : [],
                createdAt: new Date().toISOString(),
                createdBy: auth.currentUser?.email || 'admin'
            };
            await setDoc(doc(db, 'users', uid), userDoc, { merge: true });
            await addToCache('users', userDoc);
            cacheMarkDirty('users');
            recordAudit('CREATE_USER', 'users', uid, `إنشاء حساب ${cleanEmail} (${userDoc.role})`);
            return userDoc;
        } finally {
            try { await deleteApp(secondaryApp); } catch {}
        }
    }
};

window.DB = DB;

(() => {
    try {
        const vKey = 'db_cache_version';
        if (String(localStorage.getItem(vKey)) !== String(CACHE_VERSION)) {
            Object.keys(localStorage)
                .filter(k => k.startsWith('db_cache_') || k.startsWith('ojt_main_employees_') || k === 'PublicBirthdays_DataCache')
                .forEach(k => localStorage.removeItem(k));
            localStorage.setItem(vKey, String(CACHE_VERSION));
        }
    } catch {}
})();

/* ============================================================
   ✅ Checklist Module — Collections & Helpers
   ============================================================ */

export const CHECKLIST = {
    CATALOG: 'checklist_catalog',
    RECORDS: 'checklist_records'
};

/* ------------------------------------------------------------
   تحميل سجلات يوم محدد فقط (لتوفير القراءات)
- يستخدم getRecordsByDate الموجود (استعلام Firestore مباشر)
- يخزّن النتيجة في memory cache بمفتاح date
   ------------------------------------------------------------ */
DB.getChecklistRecordsByDate = async function (date) {
    return this.getRecordsByDate(CHECKLIST.RECORDS, date, 'date');
};

/* ------------------------------------------------------------
   تحميل الكتالوج (الإدارات + الأقسام)
- يُقرأ مرة واحدة فقط
- يخزَّن في memory + IndexedDB cache
   ------------------------------------------------------------ */
DB.getChecklistCatalog = async function () {
    return this.getAll(CHECKLIST.CATALOG);
};

/* ------------------------------------------------------------
   upsert سجل يومي (يمنع التكرار عبر id ثابت)
   id = "YYYY-MM-DD::Department::Section"
   ------------------------------------------------------------ */
DB.upsertChecklistRecord = async function (record) {
    const {
        date, department, section,
        existStatus, implementedStatus, updatedBy
    } = record;

    if (!date || !department || !section) {
        throw new Error('date, department, section are required');
    }

    const id = `${date}::${department}::${section}`;
    const now = Date.now();

    let existing = null;
    try {
        existing = await this.get(CHECKLIST.RECORDS, id);
    } catch (e) {
        console.warn('get existing record failed, assuming new:', e);
    }

    if (existing) {
        return this.update(CHECKLIST.RECORDS, {
            ...existing,
            existStatus,
            implementedStatus,
            updatedAt: now,
            updatedBy: updatedBy || 'unknown'
        });
    }

    return this.insert(CHECKLIST.RECORDS, {
        id,
        date,
        department,
        section,
        existStatus,
        implementedStatus,
        createdAt: now,
        updatedAt: now,
        updatedBy: updatedBy || 'unknown'
    });
};

/* ------------------------------------------------------------
   إضافة قسم جديد للكتالوج (يمنع التكرار)
   id = "cat::Department::Section"
   ------------------------------------------------------------ */
DB.addCatalogSection = async function (department, section, createdBy) {
    if (!department || !section) throw new Error('department and section are required');

    const id = `cat::${department}::${section}`;
    let existing = null;
    try { existing = await this.get(CHECKLIST.CATALOG, id); } catch (e) {}
    if (existing) {
        console.log(`⚠️ Section already exists: ${department} / ${section}`);
        return existing;
    }

    return this.insert(CHECKLIST.CATALOG, {
        id,
        department,
        section,
        createdAt: Date.now(),
        createdBy: createdBy || 'unknown'
    });
};

/* ------------------------------------------------------------
   إضافة إدارة جديدة (placeholder) — تظهر في القائمة حتى بدون أقسام
   ------------------------------------------------------------ */
DB.addCatalogDepartment = async function (department, createdBy) {
    if (!department) throw new Error('department is required');

    const id = `dept::${department}::__placeholder__`;
    let existing = null;
    try { existing = await this.get(CHECKLIST.CATALOG, id); } catch (e) {}
    if (existing) {
        console.log(`⚠️ Department already exists: ${department}`);
        return existing;
    }

    return this.insert(CHECKLIST.CATALOG, {
        id,
        department,
        section: '__placeholder__',
        createdAt: Date.now(),
        createdBy: createdBy || 'unknown'
    });
};

/* ------------------------------------------------------------
   حذف إدارة كاملة (كل أقسامها من الكتالوج فقط — السجلات التاريخية تُحفظ)
   ------------------------------------------------------------ */
DB.deleteCatalogDepartment = async function (department) {
    const all = await this.getAll(CHECKLIST.CATALOG);
    const targets = (all || []).filter(c => c.department === department);
    if (targets.length === 0) return 0;

    const ids = targets.map(t => t.id);
    return this.bulkDelete(CHECKLIST.CATALOG, ids);
};

/* ------------------------------------------------------------
   حذف كل سجلات يوم واحد (اختياري)
   ------------------------------------------------------------ */
DB.deleteChecklistRecordsForDate = async function (date) {
    const rows = await this.getChecklistRecordsByDate(date);
    if (!rows.length) return 0;

    const ids = rows.map(r => r.id);
    return this.bulkDelete(CHECKLIST.RECORDS, ids);
};

/* ------------------------------------------------------------
   إعادة تسمية إدارة (تُحدِّث الكتالوج فقط)
   ------------------------------------------------------------ */
DB.renameCatalogDepartment = async function (oldName, newName) {
    if (!oldName || !newName || oldName === newName) return 0;

    const all = await this.getAll(CHECKLIST.CATALOG);
    const targets = (all || []).filter(c => c.department === oldName);
    if (targets.length === 0) return 0;

    let count = 0;
    for (const t of targets) {
        const newId = t.section === '__placeholder__'
            ? `dept::${newName}::__placeholder__`
            : `cat::${newName}::${t.section}`;

        try {
            await this.delete(CHECKLIST.CATALOG, t.id);
            await this.insert(CHECKLIST.CATALOG, {
                ...t,
                id: newId,
                department: newName,
                updatedAt: Date.now()
            });
            count++;
        } catch (e) {
            console.error(`rename item failed: ${t.id}`, e);
        }
    }
    return count;
};

/* ------------------------------------------------------------
   Seed initial catalog (مرة واحدة عند أول استخدام)
   ------------------------------------------------------------ */
DB.seedCatalog = async function (seedData, createdBy) {
    if (!Array.isArray(seedData) || seedData.length === 0) {
        console.warn('⚠️ seedCatalog: no data');
        return 0;
    }

    const items = seedData.map(({ department, section }) => ({
        id: `cat::${department}::${section}`,
        department,
        section,
        createdAt: Date.now(),
        createdBy: createdBy || 'seed'
    }));

    console.log(`🌱 Seeding ${items.length} catalog items...`);
    const result = await this.bulkInsert(CHECKLIST.CATALOG, items);
    console.log(`✅ Seeded ${result.length} catalog items`);
    return result.length;
};

console.log('✅ Checklist module ready:', Object.keys(CHECKLIST).join(', '));
