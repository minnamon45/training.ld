// ============================================================
// permissions.js — مصفوفة الصلاحيات الدقيقة وسجل جميع صفحات النظام
// مطابقة 100% مع دالة hasPerm() داخل firestore.rules
// ============================================================

export const SUPER_ADMIN_UIDS = [
  'Td73OQ65hPXSQXF00p7E8d94Kca2'
];

export const PERMISSION_MODULES = [
  { key: 'dashboard_access',     icon: '📊', label: 'لوحة القيادة والتقارير التنفيذية (GM)', desc: 'GM Snapshot, Dashboard, Top Performers, Compliance' },
  { key: 'employees_view',       icon: '👥', label: 'الموظفون وأعياد الميلاد والتعيينات الجديدة', desc: 'قائمة الموظفين، أعياد الميلاد الموحّدة، ومتابعة أول 90 يوم' },
  { key: 'employees_manager',    icon: '🪪', label: 'إدارة الموظفين (إضافة/تعديل/حذف/استيراد)', desc: 'صلاحية التعديل الكاملة على الموظفين والمتدربين' },
  { key: 'trainees_view',        icon: '🎓', label: 'المتدربون وتدريباتهم', desc: 'إدارة ومتابعة وتقارير المتدربين' },
  { key: 'offjob_record',        icon: '📝', label: 'تسجيل تدريبات Off-Job (+QR)', desc: 'تسجيل حضور وجلسات Off-Job بالكارنيه أو QR' },
  { key: 'offjob_reports',       icon: '📈', label: 'تقارير وسجلات Off-Job والمطلوبين', desc: 'تقارير Off-Job والحضور والمطلوبين وإرسال واتساب' },
  { key: 'offjob_manage',        icon: '⚙️', label: 'إدارة دورات وجلسات Off-Job', desc: 'تعديل وحذف الجلسات والدورات' },
  { key: 'onjob_record',         icon: '⚡', label: 'تسجيل تدريبات On-Job (+QR وأوفلاين)', desc: 'التسجيل السريع، مسح QR، التوقيع الإلكتروني، والدورات' },
  { key: 'onjob_reports',        icon: '📊', label: 'تقارير On-Job الشاملة والمتبقين (AR/EN)', desc: 'التقارير الموحّدة، مصفوفة الأساسي، والمتبقين' },
  { key: 'onjob_admin',          icon: '🛠️', label: 'إعدادات On-Job ورفع Excel', desc: 'إدارة المدربين والأقسام وإعدادات On-Job' },
  { key: 'lobsterink_access',    icon: '🦞', label: 'مركز Lobster Ink الموحّد', desc: 'الواجهة الموحّدة Top 5/10 (عربي/إنجليزي) وكل تقارير لوبستر' },
  { key: 'spotcheck_access',     icon: '🎯', label: 'Spot Check والمهام والـ Checklist', desc: 'الفحوصات اليومية (أونلاين وأوفلاين)، التليفون، والمهام' },
  { key: 'crosstraining_access', icon: '🔄', label: 'التدريب التبادلي (Cross-Training)', desc: 'خطط ومتابعة وتقارير Cross-Training' },
  { key: 'materials_view',       icon: '📚', label: 'المواد التدريبية والجدول والشهادات', desc: 'المكتبة والجدول القادم والمصطلحات والشهادات' },
  { key: 'tools_access',         icon: '🧰', label: 'الأدوات المساعدة والتقارير التشغيلية', desc: 'QR, VCF, المطاعم, التسكين, الفيديوهات' }
];

export const ALL_PERMISSION_KEYS = PERMISSION_MODULES.map(m => m.key);

export const ROLE_PRESETS = {
  admin: { label: '👑 مدير النظام (صلاحية كاملة)', role: 'admin', permissions: [...ALL_PERMISSION_KEYS], allowedPages: [] },
  coordinator: { label: '🎓 منسق تدريب (كل الموديلات عدا لوحة الأدمن)', role: 'user', permissions: [...ALL_PERMISSION_KEYS], allowedPages: [] },
  onjob_staff: { label: '⚡ موظف تسجيل On-Job فقط', role: 'user', permissions: ['onjob_record', 'onjob_reports', 'employees_view'], allowedPages: [] },
  offjob_staff: { label: '📝 موظف Off-Job والشهادات', role: 'user', permissions: ['offjob_record', 'offjob_reports', 'materials_view', 'employees_view'], allowedPages: [] },
  hr_employees: { label: '🪪 مسؤول الموظفين والمتدربين', role: 'user', permissions: ['employees_view', 'employees_manager', 'trainees_view'], allowedPages: [] },
  reports_viewer: { label: '📊 مشرف تقارير / المدير العام (عرض فقط)', role: 'user', permissions: ['dashboard_access', 'offjob_reports', 'onjob_reports', 'lobsterink_access', 'employees_view'], allowedPages: [] },
  custom: { label: '🎯 صلاحية مخصصة (اختر يدوياً)', role: 'user', permissions: [], allowedPages: [] }
};

export const PAGE_REGISTRY = {
  'index.html':                         { title: 'الرئيسية والتنبيهات الذكية', perm: null, group: 'عام' },
  'login.html':                         { title: 'تسجيل الدخول', perm: null, public: true, group: 'عام' },
  'admin.html':                         { title: 'لوحة تحكم الأدمن وسجل المراجعة', perm: 'admin_only', group: 'إدارة' },
  'private-notes.html':                 { title: 'ملاحظات الأدمن الخاصة', perm: 'admin_only', group: 'إدارة' },

  'gm-report.html':                     { title: '🏆 تقرير الإدارة التنفيذي الشهري (GM Snapshot)', perm: 'dashboard_access', group: 'التقارير التنفيذية' },
  'dashboard.html':                     { title: 'لوحة القيادة (Dashboard)', perm: 'dashboard_access', group: 'التقارير التنفيذية' },
  'top-performers.html':                { title: 'الأفضل أداءً (Top Performers)', perm: 'dashboard_access', group: 'التقارير التنفيذية' },
  'Top.html':                           { title: 'قائمة الأوائل (Top)', perm: 'dashboard_access', group: 'التقارير التنفيذية' },
  'Training-Compliance.html':           { title: 'الالتزام التدريبي (Compliance)', perm: 'dashboard_access', group: 'التقارير التنفيذية' },
  'Course-Report.html':                 { title: 'تقرير الدورات الشامل', perm: 'dashboard_access', group: 'التقارير التنفيذية' },

  'employees.html':                     { title: 'إدارة الموظفين', perm: 'employees_view', group: 'الموظفون والمتدربون' },
  'employee-training.html':             { title: 'سجل تدريبات الموظف', perm: 'employees_view', group: 'الموظفون والمتدربون' },
  'birthdays-unified.html':             { title: '🎂 أعياد الميلاد الموحّدة (جدول + بطاقات)', perm: 'employees_view', group: 'الموظفون والمتدربون' },
  'Employee-birthdays.html':            { title: 'أعياد ميلاد الموظفين (الجدول)', perm: 'employees_view', group: 'الموظفون والمتدربون' },
  'birthdays.html':                     { title: 'بطاقات أعياد الميلاد', perm: 'employees_view', group: 'الموظفون والمتدربون' },
  'onboarding-tracker.html':            { title: '🚀 متابعة التعيينات الجديدة (30-60-90 يوم)', perm: 'employees_view', group: 'الموظفون والمتدربون' },
  'trainees.html':                      { title: 'إدارة المتدربين', perm: 'trainees_view', group: 'الموظفون والمتدربون' },
  'trainees-offjob.html':               { title: 'تدريبات المتدربين Off-Job', perm: 'trainees_view', group: 'الموظفون والمتدربون' },
  'trainees-offjob-history.html':       { title: 'سجل المتدربين Off-Job', perm: 'trainees_view', group: 'الموظفون والمتدربون' },
  'trainees-offjob-reports.html':       { title: 'تقارير المتدربين Off-Job', perm: 'trainees_view', group: 'الموظفون والمتدربون' },
  'trainees-required-training.html':    { title: 'التدريبات المطلوبة للمتدربين', perm: 'trainees_view', group: 'الموظفون والمتدربون' },

  'offfjob_record.html':                { title: 'تسجيل جلسة Off-Job (+QR)', perm: 'offjob_record', group: 'تدريبات Off-Job' },
  'Off-Job-training.html':              { title: 'تدريبات Off-Job', perm: 'offjob_record', group: 'تدريبات Off-Job' },
  'training_data_offjob.html':          { title: 'بيانات تدريبات Off-Job', perm: 'offjob_reports', group: 'تدريبات Off-Job' },
  'reports-offjob.html':                { title: 'تقارير Off-Job', perm: 'offjob_reports', group: 'تدريبات Off-Job' },
  'attendance-summary.html':            { title: 'ملخص الحضور', perm: 'offjob_reports', group: 'تدريبات Off-Job' },
  'required-employees.html':            { title: 'الموظفون المطلوبون والمتبقون', perm: 'offjob_reports', group: 'تدريبات Off-Job' },
  'manage-offjob.html':                 { title: 'إدارة جلسات Off-Job', perm: 'offjob_manage', group: 'تدريبات Off-Job' },

  'onjob-record.html':                  { title: '⚡ تسجيل سريع On-Job (+QR وأوفلاين وتوقيع)', perm: 'onjob_record', group: 'تدريبات On-Job' },
  'onjob-records.html':                 { title: 'سجل جلسات On-Job', perm: 'onjob_record', group: 'تدريبات On-Job' },
  'onjob-courses.html':                 { title: 'قائمة دورات On-Job', perm: 'onjob_record', group: 'تدريبات On-Job' },
  'onjob-reports.html':                 { title: '📊 تقارير On-Job الموحّدة والمتبقين (AR/EN)', perm: 'onjob_reports', group: 'تدريبات On-Job' },
  'reports-onjob.html':                 { title: 'تقرير On-Job الكلاسيكي', perm: 'onjob_reports', group: 'تدريبات On-Job' },
  'onjob-settings.html':                { title: 'إعدادات On-Job', perm: 'onjob_admin', group: 'تدريبات On-Job' },

  'lobster-unified.html':               { title: '🦞 مركز Lobster Ink الموحّد (Top 5/10 AR/EN)', perm: 'lobsterink_access', group: 'Lobster Ink' },
  'lobasterink.html':                   { title: 'لوحة Lobster Ink', perm: 'lobsterink_access', group: 'Lobster Ink' },
  'Lobsterink-Department.html':         { title: 'Lobster Ink حسب القسم', perm: 'lobsterink_access', group: 'Lobster Ink' },
  'LobsterInkGroupStatus.html':         { title: 'حالة مجموعات Lobster Ink', perm: 'lobsterink_access', group: 'Lobster Ink' },
  'LobsterInkUsers.html':               { title: 'مستخدمو Lobster Ink', perm: 'lobsterink_access', group: 'Lobster Ink' },
  'Top-5-LobsterInk.html':              { title: 'Top 5 Lobster Ink', perm: 'lobsterink_access', group: 'Lobster Ink' },
  'Top10LobsterInk.html':               { title: 'Top 10 Lobster Ink (EN)', perm: 'lobsterink_access', group: 'Lobster Ink' },
  'Top-10-LobsterInk.html':             { title: 'Top 10 Lobster Ink (AR)', perm: 'lobsterink_access', group: 'Lobster Ink' },
  'unregistered.html':                  { title: 'غير المسجلين في Lobster Ink', perm: 'lobsterink_access', group: 'Lobster Ink' },

  'task.html':                          { title: 'Spot Check تنفيذ (+أوفلاين)', perm: 'spotcheck_access', group: 'الجودة والمهام' },
  'tasks-manager.html':                 { title: 'إدارة مهام Spot Check', perm: 'spotcheck_access', group: 'الجودة والمهام' },
  'spot-check-analytics.html':          { title: 'تحليلات Spot Check', perm: 'spotcheck_access', group: 'الجودة والمهام' },
  'daily_tasks.html':                   { title: 'المهام اليومية', perm: 'spotcheck_access', group: 'الجودة والمهام' },
  'daily_check_telephone_manners.html': { title: 'فحص آداب التليفون', perm: 'spotcheck_access', group: 'الجودة والمهام' },
  'Checklist-implementation.html':      { title: 'تطبيق قوائم الفحص (Checklist)', perm: 'spotcheck_access', group: 'الجودة والمهام' },

  'cross-training.html':                { title: 'التدريب التبادلي (Cross-Training)', perm: 'crosstraining_access', group: 'التدريب التبادلي' },
  'cross-training-followup.html':       { title: 'متابعة التدريب التبادلي', perm: 'crosstraining_access', group: 'التدريب التبادلي' },
  'cross-training-report.html':         { title: 'تقارير التدريب التبادلي', perm: 'crosstraining_access', group: 'التدريب التبادلي' },

  'training-materials.html':            { title: 'مكتبة المواد التدريبية', perm: 'materials_view', group: 'المواد والشهادات' },
  'Upcoming-Trainings.html':            { title: 'التدريبات القادمة', perm: 'materials_view', group: 'المواد والشهادات' },
  'certificate.html':                   { title: 'إصدار الشهادات', perm: 'materials_view', group: 'المواد والشهادات' },
  'task_of_the_day.html':               { title: 'مهمة اليوم (Task of the Day)', perm: 'materials_view', group: 'المواد والشهادات' },
  'terminology.html':                   { title: 'مصطلحات الفنادق', perm: 'materials_view', group: 'المواد والشهادات' },
  '1000-English-Chunks.html':           { title: '1000 English Chunks', perm: 'materials_view', group: 'المواد والشهادات' },

  'QR_Generator.html':                  { title: 'مولّد QR Code والكارنيهات', perm: 'tools_access', group: 'أدوات وتقارير إضافية' },
  'Excel_to_VCF.html':                  { title: 'تحويل Excel إلى جهات اتصال VCF', perm: 'tools_access', group: 'أدوات وتقارير إضافية' },
  'Creating_Task_Video.html':           { title: 'فيديوهات المهام التدريبية', perm: 'tools_access', group: 'أدوات وتقارير إضافية' },
  'RestaurantReport.html':              { title: 'تقرير المطاعم', perm: 'tools_access', group: 'أدوات وتقارير إضافية' },
  'Accommodations_Feedback.html':       { title: 'تقييمات السكن', perm: 'tools_access', group: 'أدوات وتقارير إضافية' }
};

export function isUserAdmin(profile) {
  if (!profile) return false;
  const r = String(profile.role || '').trim().toLowerCase();
  return r === 'admin' || SUPER_ADMIN_UIDS.includes(profile.uid || profile.id);
}

export function hasPermission(profile, permKey) {
  if (!permKey) return true;
  if (!profile) return false;
  if (isUserAdmin(profile)) return true;
  if (permKey === 'admin_only') return false;

  const perms = Array.isArray(profile.permissions) ? profile.permissions : null;
  const hasExplicitSetup = profile.permissionsConfigured === true || (perms !== null && perms.length > 0);
  if (!hasExplicitSetup) {
    return !['admin_only', 'employees_manager', 'onjob_admin'].includes(permKey);
  }
  return perms ? perms.includes(permKey) : false;
}

export function canAccessPage(profile, pageFile) {
  const cleanPage = String(pageFile || '').split('?')[0].split('#')[0].split('/').pop() || 'index.html';
  const meta = PAGE_REGISTRY[cleanPage];
  if (meta?.public) return true;
  if (!profile) return false;
  if (profile.active === false) return false;
  if (isUserAdmin(profile)) return true;

  if (cleanPage === 'index.html') return true;
  if (meta?.perm === 'admin_only') return false;

  const deniedPages = Array.isArray(profile.deniedPages) ? profile.deniedPages : [];
  if (deniedPages.includes(cleanPage)) return false;

  const allowedPages = Array.isArray(profile.allowedPages) ? profile.allowedPages : [];
  if (allowedPages.length > 0 && allowedPages.includes(cleanPage)) return true;

  if (meta?.perm) {
    const hasPerms = Array.isArray(profile.permissions) && profile.permissions.length > 0;
    if (profile.permissionsConfigured === true && !hasPerms && allowedPages.length > 0) return false;
    return hasPermission(profile, meta.perm);
  }
  return true;
}

export function extractPageFromUrl(url) {
  const s = String(url || '').trim();
  if (!s || /^https?:\/\//i.test(s) || s.startsWith('#')) return null;
  return s.split('?')[0].split('#')[0].split('/').pop();
}
