// ============================================================
// layout-unified.js — الغلاف الموحّد + PWA + Offline + Command Palette (Ctrl+K)
// ============================================================
import { auth, DB } from './database.js';
import { signOut } from "https://www.gstatic.com/firebasejs/12.16.0/firebase-auth.js";
import { canAccessPage, isUserAdmin, PAGE_REGISTRY } from './permissions.js';

const CURRENT_PAGE = window.location.pathname.split('/').pop() || 'index.html';
const NO_SHELL_PAGES = new Set(['login.html', 'certificate.html', 'task_of_the_day.html']);

const MODULE_SUBBARS = {
  executive: [
    { href: 'dashboard.html', label: '📊 Dashboard' },
    { href: 'top-performers.html', label: '🌟 الأفضل أداءً' },
    { href: 'Training-Compliance.html', label: '✅ الالتزام' },
    { href: 'Course-Report.html', label: '📚 تقرير الدورات' }
  ],
  onjob: [
    { href: 'onjob-record.html', label: '⚡ تسجيل سريع ' },
    { href: 'onjob-records.html', label: '📋 السجل والتصدير' },
    { href: 'onjob-reports.html', label: '📊 التقارير الموحّدة (AR/EN)' },
    { href: 'onjob-courses.html', label: '📚 قائمة الدورات' },
    { href: 'onjob-settings.html', label: '⚙️ إعدادات On-Job' }
  ],
  offjob: [
    { href: 'offfjob_record.html', label: '📝 تسجيل Off-Job ' },
    { href: 'Off-Job-training.html', label: '📘 سجل تدريب موظف' },
    { href: 'training_data_offjob.html', label: '📑 السجلات' },
    { href: 'reports-offjob.html', label: '📊 تقارير Off-Job' },
    { href: 'manage-offjob.html', label: '⚙️ إدارة الجلسات' },
    { href: 'required-employees.html', label: '🎯 المطلوبون والمتبقون' },
    { href: 'attendance-summary.html', label: '📋 ملخص الحضور' }
  ],
  people: [
    { href: 'employees.html', label: '👥 الموظفون' },
    { href: 'Employee-birthdays.html', label: '🎂 أعياد الميلاد ' },
    { href: 'onboarding-tracker.html', label: '🚀 التعيينات الجديدة ' },
    { href: 'employee-training.html', label: '🪪 سجل تدريب موظف' }
  ],
  trainees: [
    { href: 'trainees.html', label: '🎓 المتدربون' },
    { href: 'trainees-offjob.html', label: '📝 تسجيل تدريب' },
    { href: 'trainees-offjob-history.html', label: '📋 سجل التدريب' },
    { href: 'trainees-offjob-reports.html', label: '📊 التقارير' },
    { href: 'trainees-required-training.html', label: '🎯 التدريبات المطلوبة' }
  ],
  lobster: [
    { href: 'lobasterink.html', label: '📊 اللوحة الرئيسية' },
    { href: 'Lobsterink-Department.html', label: '🏢 حسب القسم' },
    { href: 'LobsterInkGroupStatus.html', label: '📋 حالة المجموعات' },
    { href: 'LobsterInkUsers.html', label: '👥 المستخدمون' },
    { href: 'unregistered.html', label: '⚠️ غير المسجلين' }
  ],
  cross: [
    { href: 'cross-training.html', label: '🔄 الخطط' },
    { href: 'cross-training-followup.html', label: '📋 المتابعة' },
    { href: 'cross-training-report.html', label: '📊 التقارير' }
  ]
};

function detectModuleGroup(page) {
  if (['gm-report.html','dashboard.html','top-performers.html','Training-Compliance.html','Course-Report.html'].includes(page)) return 'executive';
  if (page.startsWith('onjob-') || page === 'reports-onjob.html') return 'onjob';
  if (['offfjob_record.html','Off-Job-training.html','training_data_offjob.html','reports-offjob.html','manage-offjob.html','required-employees.html','attendance-summary.html'].includes(page)) return 'offjob';
  if (['employees.html','birthdays.html','Employee-birthdays.html','onboarding-tracker.html','employee-training.html'].includes(page)) return 'people';
  if (page.startsWith('trainees')) return 'trainees';
  if (page.toLowerCase().includes('lobster') || page === 'lobasterink.html' || page === 'unregistered.html') return 'lobster';
  if (page.startsWith('cross-training')) return 'cross';
  return null;
}

function esc(s) { return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }

function recordRecentPage() {
  if (NO_SHELL_PAGES.has(CURRENT_PAGE) || CURRENT_PAGE === 'index.html') return;
  try {
    const meta = PAGE_REGISTRY[CURRENT_PAGE];
    if (!meta) return;
    const raw = JSON.parse(localStorage.getItem('ld_recent_pages_v1') || '[]').filter(p => p.href !== CURRENT_PAGE);
    raw.unshift({ href: CURRENT_PAGE, title: meta.title, group: meta.group, at: Date.now() });
    localStorage.setItem('ld_recent_pages_v1', JSON.stringify(raw.slice(0, 6)));
  } catch {}
}

let _deferredPwaPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  _deferredPwaPrompt = e;
  const b = document.getElementById('ldInstallPwaBtn');
  if (b) b.style.display = 'inline-flex';
});

export function applySiteTheme(cfg) {
  if (!cfg) return;
  const r = document.documentElement;
  if (cfg.primaryColor) { r.style.setProperty('--ld-primary', cfg.primaryColor); r.style.setProperty('--primary', cfg.primaryColor); }
  if (cfg.primaryDark) { r.style.setProperty('--ld-primary-dark', cfg.primaryDark); r.style.setProperty('--primary-dark', cfg.primaryDark); }
  if (cfg.accentColor) { r.style.setProperty('--ld-accent', cfg.accentColor); r.style.setProperty('--accent', cfg.accentColor); }
  if (cfg.fontSize) { r.style.setProperty('--ld-font-size', `${cfg.fontSize}px`); r.style.setProperty('--font-size-base', `${cfg.fontSize}px`); }
  document.body.classList.toggle('ld-compact', Boolean(cfg.compactMode));
  const dark = localStorage.getItem('darkMode') === 'true';
  document.body.classList.toggle('ld-dark-mode', dark);
  document.body.classList.toggle('dark-mode', dark);
}

function mountCommandPalette(profile) {
  let root = document.getElementById('ldCmdPalette');
  if (!root) {
    root = document.createElement('div');
    root.id = 'ldCmdPalette';
    root.className = 'ld-cmd-backdrop';
    root.innerHTML = `<div class="ld-cmd-box">
      <div class="ld-cmd-input-wrap"><span>🔍</span><input type="search" id="ldCmdInput" class="ld-cmd-input" placeholder="انتقل سريعاً لأي صفحة أو تقرير... (Esc للإغلاق)" autocomplete="off" /></div>
      <div id="ldCmdList" class="ld-cmd-list"></div>
    </div>`;
    document.body.appendChild(root);
    root.addEventListener('click', (e) => { if (e.target === root) root.classList.remove('open'); });
  }
  const input = document.getElementById('ldCmdInput');
  const list = document.getElementById('ldCmdList');
  const accessible = Object.entries(PAGE_REGISTRY).filter(([f, m]) => !m.public && canAccessPage(profile, f)).map(([file, m]) => ({ file, ...m }));
  const render = (q = '') => {
    const t = q.trim().toLowerCase();
    const matched = t ? accessible.filter(p => p.title.toLowerCase().includes(t) || p.file.toLowerCase().includes(t) || p.group.toLowerCase().includes(t)) : accessible.slice(0, 14);
    list.innerHTML = matched.length
      ? matched.map(p => `<a class="ld-cmd-item" href="${p.file}"><span>${esc(p.title)}</span><span class="ld-cmd-group">${esc(p.group)}</span></a>`).join('')
      : `<div style="text-align:center; padding:18px; color:var(--ld-muted);">لا توجد صفحات مطابقة</div>`;
  };
  input.oninput = () => render(input.value);
  window._openLdCommandPalette = () => { render(''); input.value = ''; root.classList.add('open'); setTimeout(() => input.focus(), 40); };
}

function buildQuickNav(profile) {
  return [
    { href: 'index.html',            label: '🏠 الرئيسية' },
    { href: 'dashboard.html',        label: '🏆 Dashboard' },
    { href: 'employees.html',        label: '👥 الموظفون' },
    { href: 'reports-offjob.html',   label: '📘 Off-Job' },
    { href: 'reports-onjob.html',     label: '⚡ On-Job' },
    { href: 'LobsterInkGroupStatus.html',  label: '🦞 Lobster Ink' },
    { href: 'trainees.html',         label: '🎓 المتدربون' }
  ].filter(item => canAccessPage(profile, item.href));
}

function mountUnifiedShell(cfg, profile) {
  if (NO_SHELL_PAGES.has(CURRENT_PAGE)) { applySiteTheme(cfg); return; }
  document.body.classList.add('ld-has-shell');
  applySiteTheme(cfg);

  const isAdmin = isUserAdmin(profile);
  const dark = localStorage.getItem('darkMode') === 'true';
  const pageTitle = PAGE_REGISTRY[CURRENT_PAGE]?.title || document.title;
  const hasDiagnosticFn = typeof window.showDiagnostic === 'function' || document.getElementById('diagnosticBox');
  const mod = detectModuleGroup(CURRENT_PAGE);

  const logoSrc = (cfg.logoUrl || 'logo.png').trim();
  const logoHtml = logoSrc
    ? `<img src="${esc(logoSrc)}" alt="Logo" onerror="this.style.display='none';this.nextElementSibling.style.display='block';" /><span class="ld-brand-fallback" style="display:none;">L&amp;D</span>`
    : `<span class="ld-brand-fallback">L&amp;D</span>`;

  const quickLinks = buildQuickNav(profile).map(item => {
    const isAct = item.href === CURRENT_PAGE ||
      (item.href === 'reports-onjob.html' && mod === 'onjob') ||
      (item.href === 'reports-offjob.html' && mod === 'offjob') ||
      (item.href === 'employees.html' && mod === 'people') ||
      (item.href === 'trainees.html' && mod === 'trainees') ||
      (item.href === 'LobsterInkGroupStatus.html' && mod === 'lobster') ||
      (item.href === 'gm-report.html' && mod === 'executive');
    return `<a href="${item.href}" class="ld-nav-btn ${isAct ? 'active' : ''}">${item.label}</a>`;
  }).join('');

  let subbarHtml = '';
  if (mod && MODULE_SUBBARS[mod]) {
    const allowedSub = MODULE_SUBBARS[mod].filter(l => canAccessPage(profile, l.href));
    if (allowedSub.length > 1) {
      subbarHtml = `<div class="ld-subbar"><div class="ld-subbar-inner"><div class="ld-subbar-links">${
        allowedSub.map(l => `<a href="${l.href}" class="ld-sub-link ${l.href === CURRENT_PAGE ? 'active' : ''}">${l.label}</a>`).join('')
      }</div><div class="ld-page-crumb">📍 ${esc(pageTitle)}</div></div></div>`;
    }
  }

  const annHtml = cfg.announcementEnabled && cfg.announcementText
    ? `<div class="ld-announcement-bar" style="background:${esc(cfg.announcementColor || '#D89A2B')}; color:#fff;">📢 ${esc(cfg.announcementText)}</div>` : '';

  let headerRoot = document.getElementById('ldUnifiedHeader');
  if (!headerRoot) {
    headerRoot = document.createElement('div');
    headerRoot.id = 'ldUnifiedHeader';
    headerRoot.className = 'ld-header-root';
    document.body.prepend(headerRoot);
  }

  headerRoot.innerHTML = `${annHtml}
    <div class="ld-offline-bar">⚠️ أنت تعمل الآن بدون إنترنت (Offline) — الجلسات وفحوصات Spot Checks تُحفظ محلياً وتُزامَن فور عودة الشبكة.</div>
    <nav class="ld-navbar"><div class="ld-navbar-inner">
      <a href="index.html" class="ld-brand">
        <div class="ld-brand-logo">${logoHtml}</div>
        <div><div class="ld-brand-title">${esc(cfg.siteTitle)}</div><div class="ld-brand-sub">${esc(cfg.siteSubtitle)}</div></div>
      </a>
      <div class="ld-nav-links">
        ${quickLinks}
        ${hasDiagnosticFn ? `<button type="button" id="ldDiagBtn" class="ld-nav-btn warn-btn">🔍 فحص الأخطاء</button>` : ''}
        ${isAdmin ? `<a href="admin.html" class="ld-nav-btn admin-btn ${CURRENT_PAGE === 'admin.html' ? 'active' : ''}">👑 لوحة الأدمن</a>` : ''}
      </div>
      <div class="ld-user-area">
        <button type="button" id="ldInstallPwaBtn" class="ld-nav-btn" style="display:${_deferredPwaPrompt ? 'inline-flex' : 'none'};" title="تثبيت كتطبيق">📲 تثبيت</button>
        <button type="button" id="ldRefreshBtn" class="ld-nav-btn" title="تحديث البيانات ومسح الكاش">🔄</button>
        <button type="button" id="ldDarkBtn" class="ld-nav-btn" title="تبديل الوضع الليلي">${dark ? '☀️' : '🌙'}</button>
        <button type="button" id="ldLogoutBtn" class="ld-nav-btn danger-btn">خروج</button>
      </div>
    </div></nav>${subbarHtml}`;

  mountCommandPalette(profile);

  document.getElementById('ldCmdOpenBtn')?.addEventListener('click', () => window._openLdCommandPalette?.());
  document.getElementById('ldInstallPwaBtn')?.addEventListener('click', async () => {
    if (!_deferredPwaPrompt) return;
    _deferredPwaPrompt.prompt();
    await _deferredPwaPrompt.userChoice;
    _deferredPwaPrompt = null;
    const b = document.getElementById('ldInstallPwaBtn'); if (b) b.style.display = 'none';
  });
  document.getElementById('ldDiagBtn')?.addEventListener('click', () => {
    if (typeof window.showDiagnostic === 'function') window.showDiagnostic();
    else document.getElementById('diagnosticBox')?.classList.toggle('show');
  });
  document.getElementById('ldDarkBtn')?.addEventListener('click', () => {
    const next = !(localStorage.getItem('darkMode') === 'true');
    localStorage.setItem('darkMode', String(next));
    document.body.classList.toggle('ld-dark-mode', next);
    document.body.classList.toggle('dark-mode', next);
    document.getElementById('ldDarkBtn').textContent = next ? '☀️' : '🌙';
  });
  document.getElementById('ldRefreshBtn')?.addEventListener('click', async () => {
    const btn = document.getElementById('ldRefreshBtn');
    if (btn) { btn.textContent = '⏳'; btn.disabled = true; }
    try {
      await DB.clearCache();
      Object.keys(sessionStorage).forEach(k => { if (k.startsWith('ld_') || k.startsWith('ojt_')) sessionStorage.removeItem(k); });
      if (typeof window.refreshData === 'function') { await window.refreshData(); if (btn) { btn.textContent = '🔄'; btn.disabled = false; } }
      else window.location.reload();
    } catch { window.location.reload(); }
  });
  document.getElementById('ldLogoutBtn')?.addEventListener('click', async () => {
    try { Object.keys(sessionStorage).forEach(k => { if (k.startsWith('ld_') || k.startsWith('ojt_')) sessionStorage.removeItem(k); }); await signOut(auth); } catch {}
    window.location.href = 'login.html';
  });

  let footerRoot = document.getElementById('ldUnifiedFooter');
  if (!footerRoot) {
    footerRoot = document.createElement('footer');
    footerRoot.id = 'ldUnifiedFooter';
    footerRoot.className = 'ld-footer';
    document.body.appendChild(footerRoot);
  }
  footerRoot.innerHTML = `<span class="ld-footer-accent">${esc(cfg.footerText || '© 2026 Mina Gamal L&D — جميع الحقوق محفوظة')}</span>`;
}

document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    if (CURRENT_PAGE !== 'index.html' || !document.getElementById('searchInput')) {
      e.preventDefault();
      window._openLdCommandPalette?.();
    }
  }
  if (e.key === 'Escape') document.getElementById('ldCmdPalette')?.classList.remove('open');
});

const syncOnlineState = () => document.body.classList.toggle('ld-offline', !navigator.onLine);
window.addEventListener('online', syncOnlineState);
window.addEventListener('offline', syncOnlineState);

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}

const instantCfg = DB.getSiteConfigSync();
applySiteTheme(instantCfg);

let cachedProfile = window.LD_USER || null;
if (!cachedProfile) {
  try { const k = Object.keys(sessionStorage).find(x => x.startsWith('ld_user_profile_')); if (k) cachedProfile = JSON.parse(sessionStorage.getItem(k)); } catch {}
}

function initShellNow() {
  syncOnlineState();
  recordRecentPage();
  mountUnifiedShell(instantCfg, cachedProfile);
  DB.getSiteConfig(false).then(freshCfg => { if (freshCfg) mountUnifiedShell(freshCfg, window.LD_USER || cachedProfile); }).catch(() => {});
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initShellNow);
else initShellNow();

window.addEventListener('ld:user-ready', (e) => {
  cachedProfile = e.detail;
  mountUnifiedShell(DB.getSiteConfigSync(), cachedProfile);
});
