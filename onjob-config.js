// =========================================================================
// onjob-config.js — الربط الموحد لموديول On-Job + App Check + Offline Queue
// =========================================================================
import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/12.16.0/firebase-app.js";
import { getAuth, signInAnonymously, signOut } from "https://www.gstatic.com/firebasejs/12.16.0/firebase-auth.js";
import {
  initializeFirestore, getFirestore, persistentLocalCache, persistentMultipleTabManager,
  doc, runTransaction, serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.16.0/firebase-firestore.js";

import { auth as mainAuth, DB as mainDB } from "./database.js";
import { cacheGet, cacheSet, cacheMarkDirty, CACHE_KEYS } from "./cache.js";
import { isUserAdmin, hasPermission } from "./permissions.js";

// ⚠️ ضع بيانات مشروع Firebase المستقل الخاص بتخزين On-Job هنا
export const ONJOB_FIREBASE_CONFIG = {
  apiKey: "AIzaSyAblCSxzSXYC5MtVZRteuFAO_dOdoyCTHc",
  authDomain: "on-job-ef84b.firebaseapp.com",
  projectId: "on-job-ef84b",
  storageBucket: "on-job-ef84b.firebasestorage.app",
  messagingSenderId: "1073655071927",
  appId: "1:1073655071927:web:82a6d294569ddb3c1df932",
  measurementId: "G-JHY2HZFE1B",
};
// 🛡️ تفعيل Firebase App Check (reCAPTCHA v3) لحماية مشروع On-Job المستقل وربطه بدومين الاستضافة فقط
// بعد إنشاء Site Key في Google reCAPTCHA v3 وربطه بـ Firebase Console -> App Check، الصقه هنا:
export const ONJOB_APP_CHECK_SITE_KEY = "";

export const onjobApp =
  getApps().find((a) => a.name === "onjobStorage") ||
  initializeApp(ONJOB_FIREBASE_CONFIG, "onjobStorage");

export const onjobAuth = getAuth(onjobApp);

let _onjobDb;
try {
  _onjobDb = initializeFirestore(onjobApp, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  });
} catch {
  _onjobDb = getFirestore(onjobApp);
}

// تفعيل App Check تلقائياً بمجرد إضافة المفتاح
if (ONJOB_APP_CHECK_SITE_KEY && !ONJOB_APP_CHECK_SITE_KEY.includes('YOUR_')) {
  import("https://www.gstatic.com/firebasejs/12.16.0/firebase-app-check.js")
    .then(({ initializeAppCheck, ReCaptchaV3Provider }) => {
      initializeAppCheck(onjobApp, {
        provider: new ReCaptchaV3Provider(ONJOB_APP_CHECK_SITE_KEY),
        isTokenAutoRefreshEnabled: true
      });
      console.log("🛡️ Firebase App Check enabled for On-Job storage.");
    }).catch((e) => console.warn("App Check init warning:", e));
}

export const db = _onjobDb;
export const auth = mainAuth;
export { mainDB };

let _onjobAuthPromise = null;
export async function ensureOnJobStorageSession() {
  if (onjobAuth.currentUser) return onjobAuth.currentUser;
  if (!_onjobAuthPromise) {
    _onjobAuthPromise = signInAnonymously(onjobAuth)
      .then((cred) => cred.user)
      .catch((err) => {
        _onjobAuthPromise = null;
        if (err?.code === "auth/admin-restricted-operation" || err?.code === "auth/operation-not-allowed") {
          throw new Error("يرجى تفعيل Anonymous Sign-in في Firebase Console لمشروع تخزين On-Job.");
        }
        throw err;
      });
  }
  return _onjobAuthPromise;
}

export async function getMainUserProfile(fbUser, force = false) {
  if (!fbUser) return null;
  const cacheKey = `ld_user_profile_${fbUser.uid}`;
  if (!force) {
    try { const cached = sessionStorage.getItem(cacheKey); if (cached) return JSON.parse(cached); } catch {}
  }
  let data = null;
  try { data = await mainDB.get("users", fbUser.uid, force); } catch {}

  const merged = {
    uid: fbUser.uid, id: fbUser.uid,
    email: fbUser.email || data?.email || "",
    displayName: data?.displayName || data?.name || fbUser.displayName || (fbUser.email ? fbUser.email.split("@")[0] : "مستخدم"),
    department: data?.department || "",
    role: data?.role || "user",
    active: data?.active !== false,
    permissionsConfigured: Boolean(data?.permissionsConfigured),
    permissions: Array.isArray(data?.permissions) ? data.permissions : [],
    allowedPages: Array.isArray(data?.allowedPages) ? data.allowedPages : [],
    deniedPages: Array.isArray(data?.deniedPages) ? data.deniedPages : []
  };
  merged.isAdmin = isUserAdmin(merged) || hasPermission(merged, 'onjob_admin');
  try { sessionStorage.setItem(cacheKey, JSON.stringify(merged)); } catch {}
  return merged;
}

function normalizeMainEmployee(raw) {
  if (!raw || typeof raw !== "object") return null;
  const id = String(raw.id ?? raw.employee_id ?? raw.Employee_ID ?? "").trim();
  const fullName = String(raw.fullName ?? raw.full_name ?? raw.FullName ?? raw.name ?? raw.Name ?? "").trim();
  if (!id || !fullName) return null;
  const statusStr = String(raw.status ?? raw.Status ?? "Active").trim();
  const isLeft = statusStr.toLowerCase() === "left" || statusStr === "مستقيل";
  return {
    id, name: fullName, fullName,
    department: String(raw.department ?? raw.Dep ?? raw.Department ?? "").trim(),
    position: String(raw.position ?? raw.Position ?? "").trim(),
    level: String(raw.level ?? raw.Level ?? "").trim(),
    phone: String(raw.phone ?? raw.Phone ?? "").trim(),
    hireDate: String(raw.hireDate ?? raw.hire_date ?? "").trim(),
    status: isLeft ? "Left" : "Active", isLeft,
  };
}

export async function getAllEmployeesIncludingLeft(force = false) {
  const rawList = force ? await mainDB.refresh("employees") : await mainDB.getAll("employees");
  const map = new Map();
  (rawList || []).forEach((item) => {
    const norm = normalizeMainEmployee(item);
    if (norm) map.set(norm.id, norm);
  });
  return Array.from(map.values()).sort((a, b) =>
    String(a.id).localeCompare(String(b.id), undefined, { numeric: true })
  );
}

// ==================== طابور العمل بدون إنترنت لجلسات On-Job ====================
export async function getOfflineOnJobQueue() {
  const q = await cacheGet(CACHE_KEYS.ONJOB_OFFLINE_QUEUE);
  return Array.isArray(q) ? q : [];
}

export async function enqueueOfflineOnJobSession(sessionPayload) {
  const queue = await getOfflineOnJobQueue();
  queue.push({ ...sessionPayload, queuedAt: new Date().toISOString(), queueId: 'ojt_q_' + Date.now() });
  await cacheSet(CACHE_KEYS.ONJOB_OFFLINE_QUEUE, queue);
  return queue.length;
}

export async function flushOfflineOnJobQueue(formatCodeFn, codeCfg) {
  const queue = await getOfflineOnJobQueue();
  if (!queue.length || !navigator.onLine) return { synced: 0, remaining: queue.length };

  await ensureOnJobStorageSession();
  const remaining = [];
  let synced = 0;

  for (const item of queue) {
    try {
      const dateStr = item.session_date;
      const deptCode = item.dept_code || 'GEN';
      const dateKey = String(dateStr).replace(/-/g, '');
      const counterRef = doc(db, 'counters', `${deptCode}_${dateKey}`);

      const finalCode = await runTransaction(db, async (tx) => {
        const cSnap = await tx.get(counterRef);
        let nextSeq = (cSnap.exists() ? Number(cSnap.data().lastSeq || 0) : 0) + 1;
        let codeOut = formatCodeFn(deptCode, dateStr, nextSeq, codeCfg);
        const sCheck = await tx.get(doc(db, 'sessions', codeOut));
        if (sCheck.exists()) { nextSeq += 1; codeOut = formatCodeFn(deptCode, dateStr, nextSeq, codeCfg); }
        tx.set(counterRef, { lastSeq: nextSeq, deptCode, dateKey, updatedAt: serverTimestamp() }, { merge: true });
        const { queuedAt, queueId, ...cleanDoc } = item;
        tx.set(doc(db, 'sessions', codeOut), { session_code: codeOut, ...cleanDoc, syncedFromOffline: true, createdAt: serverTimestamp() });
        return codeOut;
      });
      synced++;
      const ym = String(dateStr || '').slice(0, 7);
      const attCnt = item.attendee_count || (item.attendees || []).length;
      const hrs = Number(item.duration_hours || 0.25) * attCnt;
      mainDB.incrementMonthlyRollup(ym, { onjobSessions: 1, onjobAttendances: attCnt, onjobHours: Math.round(hrs * 100) / 100 });
      mainDB.logActivity('OFFLINE_SYNC', 'onjob_sessions', finalCode, `مزامنة جلسة أوفلاين (${attCnt} متدرب)`);
    } catch {
      remaining.push(item);
    }
  }

  await cacheSet(CACHE_KEYS.ONJOB_OFFLINE_QUEUE, remaining);
  if (synced > 0) {
    localStorage.setItem('ojt_sessions_dirty_ts', String(Date.now()));
    cacheMarkDirty('onjob_sessions');
  }
  return { synced, remaining: remaining.length };
}

export function getEmployeesSyncMeta() { return { syncedAtISO: new Date().toISOString() }; }

export async function logoutAll() {
  try { Object.keys(sessionStorage).forEach((k) => { if (k.startsWith("ojt_") || k.startsWith("ld_")) sessionStorage.removeItem(k); }); } catch {}
  await Promise.allSettled([signOut(mainAuth), signOut(onjobAuth)]);
}
