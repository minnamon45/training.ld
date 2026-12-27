// sw.js — Service Worker for L&D Management System (PWA + Offline Ready)
const SW_CACHE = 'ld-pro-v7-static';
const CORE_ASSETS = [
  './',
  './index.html',
  './login.html',
  './dashboard.html',
  './theme-unified.css',
  './layout-unified.js',
  './cache.js',
  './permissions.js',
  './database.js',
  './auth-guard.js',
  './onjob-config.js',
  './onjob-record.html',
  './onjob-records.html',
  './onjob-reports.html',
  './onjob-courses.html',
  './task.html',
  './gm-report.html',
  './lobster-unified.html',
  './birthdays-unified.html',
  './onboarding-tracker.html',
  './logo.png',
  './manifest.webmanifest'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SW_CACHE).then((cache) =>
      Promise.allSettled(CORE_ASSETS.map((url) => cache.add(url)))
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== SW_CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // استثناء كامل لطلبات Firebase / Firestore / App Check / Recaptcha
  if (
    url.hostname.includes('firestore.googleapis.com') ||
    (url.hostname.includes('googleapis.com') && !url.hostname.includes('fonts.googleapis.com')) ||
    url.hostname.includes('firebaseio.com') ||
    url.hostname.includes('firebaseapp.com') ||
    url.hostname.includes('identitytoolkit') ||
    url.hostname.includes('securetoken') ||
    url.hostname.includes('recaptcha')
  ) {
    return;
  }

  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(req).then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const clone = res.clone();
          caches.open(SW_CACHE).then((c) => c.put(req, clone)).catch(() => {});
        }
        return res;
      }).catch(() => caches.match(req))
    );
  }
});
