/* ENJAZ FORCE — single-page application (data-driven, API-backed). */
'use strict';

/* =============== i18n =============== */
const I18N = {
  en: {
    email: 'Email', password: 'Password', fullName: 'Full name', orgName: 'Organization name', signIn: 'Sign in', createAccount: 'Create account', signOut: 'Sign out', forgotPassword: 'Forgot password?', sendResetLink: 'Send reset link', backToSignIn: 'Back to sign in', newPassword: 'New password', resetPassword: 'Reset password', forgotHint: 'Enter your account email and we will send you a reset link (valid for one hour).', resetHint: 'Choose a new password (10+ characters including a digit). All previous sessions will be revoked.',
    trialHint: 'Includes a free 14-day Starter trial. No card required.',
    tagline: 'Your Business. Your Digital Workforce.',
    brandTag: 'Digital Workforce',
    nav_dashboard: 'Dashboard', nav_crm: 'Business CRM', nav_store: 'Agent Store', nav_studio: 'Agent Studio', nav_ai_agents: 'AI Agents', nav_workforce: 'Digital Employees', nav_automation: 'Automation', nav_connect: 'Integrations', nav_analytics: 'Analytics', nav_billing: 'Billing', nav_settings: 'Settings', nav_admin: 'Platform Admin',
    grp_overview: 'Overview', grp_products: 'Digital Workforce', grp_account: 'Account',
    add: 'Add', edit: 'Edit', delete: 'Delete', save: 'Save', cancel: 'Cancel', search: 'Search', refresh: 'Refresh', run: 'Run', activate: 'Activate', suspend: 'Suspend', test: 'Test', install: 'Install', approve: 'Approve', reject: 'Reject', pay: 'Mark paid', view: 'View', close: 'Close', send: 'Send',
    status: 'Status', actions: 'Actions', none: 'None', loading: 'Loading…', noData: 'No records yet.',
    confirmDelete: 'Delete this record permanently?',
    saved: 'Saved successfully', deleted: 'Deleted', error: 'Something went wrong',
    workspace: 'Workspace', chooseOrg: 'Select organization', newOrg: 'New organization',
    sub_dashboard: 'Your business at a glance', sub_crm: 'Enterprise business management', sub_store: 'Ready-to-work AI digital employees', sub_studio: 'Create and configure your own AI employees', sub_ai_agents: 'Internal agents that work inside your CRM data', sub_workforce: 'Independent specialists — CRM connection is optional', sub_automation: 'Event, schedule and lifecycle workflows', sub_connect: 'Channels and business integrations', sub_analytics: 'Performance insights', sub_billing: 'Plans, subscriptions, invoices and usage', sub_settings: 'Organization, team and preferences', sub_admin: 'Platform operations and governance',
  },
  ar: {
    email: 'البريد الإلكتروني', password: 'كلمة المرور', fullName: 'الاسم الكامل', orgName: 'اسم المؤسسة', signIn: 'تسجيل الدخول', createAccount: 'إنشاء حساب', signOut: 'تسجيل الخروج', forgotPassword: 'نسيت كلمة المرور؟', sendResetLink: 'إرسال رابط الاستعادة', backToSignIn: 'العودة لتسجيل الدخول', newPassword: 'كلمة المرور الجديدة', resetPassword: 'إعادة تعيين كلمة المرور', forgotHint: 'أدخل بريد حسابك وسنرسل لك رابط استعادة (صالح لساعة واحدة).', resetHint: 'اختر كلمة مرور جديدة (10 أحرف على الأقل تتضمن رقماً). سيتم إبطال كل الجلسات السابقة.',
    trialHint: 'يشمل تجربة مجانية لمدة 14 يوماً لخطة البداية. لا حاجة لبطاقة.',
    tagline: 'عملك. قوتك العاملة الرقمية.',
    brandTag: 'القوة العاملة الرقمية',
    nav_dashboard: 'لوحة المعلومات', nav_crm: 'إدارة الأعمال CRM', nav_store: 'متجر الوكلاء', nav_studio: 'استوديو الوكلاء', nav_ai_agents: 'وكلاء الذكاء الاصطناعي', nav_workforce: 'الموظفون الرقميون', nav_automation: 'الأتمتة', nav_connect: 'التكاملات', nav_analytics: 'التحليلات', nav_billing: 'الفوترة', nav_settings: 'الإعدادات', nav_admin: 'إدارة المنصة',
    grp_overview: 'نظرة عامة', grp_products: 'القوة العاملة الرقمية', grp_account: 'الحساب',
    add: 'إضافة', edit: 'تعديل', delete: 'حذف', save: 'حفظ', cancel: 'إلغاء', search: 'بحث', refresh: 'تحديث', run: 'تشغيل', activate: 'تفعيل', suspend: 'إيقاف', test: 'اختبار', install: 'تثبيت', approve: 'موافقة', reject: 'رفض', pay: 'تعليم كمدفوع', view: 'عرض', close: 'إغلاق', send: 'إرسال',
    status: 'الحالة', actions: 'إجراءات', none: '—', loading: 'جارٍ التحميل…', noData: 'لا توجد سجلات بعد.',
    confirmDelete: 'حذف هذا السجل نهائياً؟',
    saved: 'تم الحفظ بنجاح', deleted: 'تم الحذف', error: 'حدث خطأ',
    workspace: 'مساحة العمل', chooseOrg: 'اختر المؤسسة', newOrg: 'مؤسسة جديدة',
    sub_dashboard: 'أعمالك في لمحة', sub_crm: 'إدارة أعمال احترافية', sub_store: 'موظفون رقميون جاهزون للعمل', sub_studio: 'أنشئ واعدّ موظفيك الرقميين', sub_ai_agents: 'وكلاء داخليون يعملون داخل بيانات CRM', sub_workforce: 'متخصصون مستقلون — ربط CRM اختياري', sub_automation: 'سير عمل قائم على الأحداث والجدولة', sub_connect: 'القنوات وتكاملات الأعمال', sub_analytics: 'رؤى الأداء', sub_billing: 'الخطط والاشتراكات والفواتير والاستخدام', sub_settings: 'المؤسسة والفريق والتفضيلات', sub_admin: 'عمليات المنصة وحوكمتها',
  },
};

/* =============== state & helpers =============== */
const state = {
  user: null, org: null, orgs: [], membership: null,
  locale: localStorage.getItem('enf_locale') || 'en',
  theme: localStorage.getItem('enf_theme') || 'dark',
  route: 'dashboard', crmEntity: 'contacts', crmSort: 'created_at', crmDir: 'DESC',
  storeQuery: '', storeCategory: '', storeSector: '',
};
const $ = (s, el) => (el || document).querySelector(s);
const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
const t = (k) => (I18N[state.locale] && I18N[state.locale][k]) || I18N.en[k] || k;
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtDate = (ms) => { if (!ms) return '—'; const d = new Date(Number(ms)); return isNaN(d) ? '—' : d.toLocaleString(state.locale === 'ar' ? 'ar' : 'en', { dateStyle: 'medium', timeStyle: 'short' }); };
const fmtMoney = (n, cur) => `${cur || ''} ${Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`.trim();
const isAr = () => state.locale === 'ar';
const bi = (en, ar) => (isAr() && ar ? ar : en || ar || '');

function toast(msg, kind) {
  const el = document.createElement('div');
  el.className = 'toast ' + (kind || '');
  el.setAttribute('role', kind === 'err' ? 'alert' : 'status');
  el.setAttribute('aria-live', kind === 'err' ? 'assertive' : 'polite');
  el.textContent = msg;
  $('#toastRoot').appendChild(el);
  setTimeout(() => el.remove(), 4200);
}

async function api(path, opts = {}) {
  const res = await fetch(path, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    method: opts.method || 'GET',
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (data.error && data.error.message) || ('HTTP ' + res.status);
    const err = new Error(msg); err.status = res.status; err.data = data;
    throw err;
  }
  return data;
}

function badge(status) {
  const s = String(status || '').toLowerCase();
  let cls = '';
  if (['activated', 'active', 'connected', 'success', 'paid', 'published', 'resolved', 'closed_won', 'qualified', 'open'].includes(s)) cls = 'ok';
  else if (['pending', 'draft', 'pending_credentials', 'trialing', 'suspended', 'running', 'proposal'].includes(s)) cls = 'warn';
  else if (['failed', 'blocked_injection', 'budget_exceeded', 'rejected', 'error', 'closed_lost'].includes(s)) cls = 'bad';
  else if (s) cls = 'brand';
  return `<span class="badge ${cls}">${esc(status || '—')}</span>`;
}

let lastModalFocus = null;
function openModal(html) {
  lastModalFocus = document.activeElement;
  $('#modalRoot').innerHTML = `<div class="modal-back" id="modalBack"><div class="modal" role="dialog" aria-modal="true">${html}</div></div>`;
  $('#modalBack').addEventListener('mousedown', (e) => { if (e.target.id === 'modalBack') closeModal(); });
  const first = $('#modalRoot').querySelector('input, select, textarea, button:not(#mClose)');
  if (first) first.focus();
}
function closeModal() {
  $('#modalRoot').innerHTML = '';
  if (lastModalFocus && typeof lastModalFocus.focus === 'function') lastModalFocus.focus();
  lastModalFocus = null;
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && $('#modalRoot').innerHTML) closeModal();
});
window.addEventListener('unhandledrejection', (e) => {
  const msg = e.reason && e.reason.message ? e.reason.message : String(e.reason || '');
  if (msg) toast((isAr() ? 'حدث خطأ: ' : 'Something went wrong: ') + msg, 'err');
});
function formModal(title, fieldsHtml, onSubmit, submitLabel) {
  openModal(`<h3>${esc(title)}</h3><form id="modalForm">${fieldsHtml}<div class="modal-foot"><button type="button" class="btn ghost" id="mCancel">${esc(t('cancel'))}</button><button type="submit" class="btn primary">${esc(submitLabel || t('save'))}</button></div></form><p class="form-error" id="mError"></p>`);
  $('#mCancel').onclick = closeModal;
  $('#modalForm').onsubmit = async (e) => {
    e.preventDefault();
    try { await onSubmit(new FormData(e.target)); closeModal(); }
    catch (err) { $('#mError').textContent = err.message; }
  };
}
const fld = (label, inner) => `<label><span>${esc(label)}</span>${inner}</label>`;
const inp = (name, val, type) => `<input name="${name}" type="${type || 'text'}" value="${esc(val ?? '')}" />`;
const sel = (name, options, val) => `<select name="${name}">${options.map((o) => `<option value="${esc(o.v)}" ${String(o.v) === String(val ?? '') ? 'selected' : ''}>${esc(o.l)}</option>`).join('')}</select>`;

/* =============== theme & locale =============== */
function applyTheme() {
  document.documentElement.dataset.theme = state.theme;
  localStorage.setItem('enf_theme', state.theme);
}
function applyLocale() {
  document.documentElement.lang = state.locale;
  document.documentElement.dir = isAr() ? 'rtl' : 'ltr';
  localStorage.setItem('enf_locale', state.locale);
  document.title = isAr() ? 'إنجاز فورس — منصة القوة العاملة الرقمية' : 'ENJAZ FORCE — AI Digital Workforce Platform';
  $$('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  $('#authTagline').textContent = t('tagline');
  $('#brandTag').textContent = t('brandTag');
  $('#authLocaleBtn').textContent = isAr() ? 'English' : 'العربية';
  $('#localeBtn').textContent = isAr() ? 'English' : 'العربية';
  $('#tabLogin').textContent = t('signIn');
  $('#tabRegister').textContent = t('createAccount');
  $('#logoutBtn').textContent = t('signOut');
  $('#authPoints').innerHTML = (isAr()
    ? ['موظفون رقميون جاهزون للعمل عبر واتساب والويب والبريد', 'نظام CRM احترافي متكامل مع فريقك الرقمي', 'أتمتة سير العمل وموافقات بشرية آمنة', 'عزل كامل لبيانات كل مؤسسة']
    : ['Ready-to-work AI employees on WhatsApp, web and email', 'A serious enterprise CRM wired into your digital workforce', 'Workflow automation with safe human approvals', 'Complete per-organization data isolation']
  ).map((x) => `<li>${esc(x)}</li>`).join('');
  $('#authDemo').innerHTML = `<span class="badge brand">${esc(isAr() ? 'حساب تجريبي' : 'Demo accounts')}</span>
    <button class="btn sm" type="button" id="demoUserBtn">${esc(isAr() ? 'دخول كمؤسسة تجريبية' : 'Enter demo workspace')}</button>
    <button class="btn sm ghost" type="button" id="demoAdminBtn">${esc(isAr() ? 'دخول كمسؤول منصة' : 'Enter as platform admin')}</button>`;
  const du = $('#demoUserBtn'), da = $('#demoAdminBtn');
  if (du) du.onclick = () => demoLogin('demo@enjaz.force', 'DemoPass123!');
  if (da) da.onclick = () => demoLogin('admin@enjaz.force', 'AdminDemo123!');
  renderNav();
}
async function setLocale(loc) {
  state.locale = loc; applyLocale();
  if (state.user) { try { await api('/api/auth/locale', { method: 'POST', body: { locale: loc } }); } catch (e) { /* offline ok */ } }
  if (!$('#appView').classList.contains('hidden')) navigate(state.route, true);
}
async function demoLogin(email, password) {
  try {
    await api('/api/auth/login', { method: 'POST', body: { email, password } });
    await bootApp();
    toast(isAr() ? 'تم تسجيل الدخول بالحساب التجريبي' : 'Signed in with demo account', 'ok');
  } catch (err) {
    toast((isAr() ? 'الحساب التجريبي غير مُهيأ بعد. شغّل: ' : 'Demo account not seeded yet. Run: ') + 'npm run seed -- --demo', 'err');
  }
}

/* =============== navigation =============== */
const NAV = [
  { grp: 'grp_overview', items: [
    { id: 'dashboard', icon: '▦', label: 'nav_dashboard' },
    { id: 'analytics', icon: '📈', label: 'nav_analytics' },
  ]},
  { grp: 'grp_products', items: [
    { id: 'crm', icon: '🗂', label: 'nav_crm' },
    { id: 'store', icon: '🛒', label: 'nav_store' },
    { id: 'studio', icon: '🧑‍💻', label: 'nav_studio' },
    { id: 'ai-agents', icon: '🤖', label: 'nav_ai_agents' },
    { id: 'workforce', icon: '🎛', label: 'nav_workforce' },
    { id: 'automation', icon: '⚙', label: 'nav_automation' },
    { id: 'connect', icon: '🔌', label: 'nav_connect' },
  ]},
  { grp: 'grp_account', items: [
    { id: 'billing', icon: '💳', label: 'nav_billing' },
    { id: 'settings', icon: '👥', label: 'nav_settings' },
    { id: 'admin', icon: '🛡', label: 'nav_admin', adminOnly: true },
  ]},
];
function renderNav() {
  const nav = $('#mainNav'); if (!nav) return;
  nav.innerHTML = NAV.map((g) => {
    const items = g.items.filter((i) => !i.adminOnly || (state.user && state.user.isPlatformAdmin));
    if (!items.length) return '';
    return `<div class="grp">${esc(t(g.grp))}</div>` + items.map((i) =>
      `<button type="button" data-route="${i.id}" class="${state.route === i.id || (i.id === 'crm' && state.route === 'crm') || (i.id === 'store' && state.route === 'store-detail') ? 'active' : ''}"><span class="ico">${i.icon}</span>${esc(t(i.label))}</button>`).join('');
  }).join('');
  $$('#mainNav [data-route]').forEach((b) => b.onclick = () => { navigate(b.dataset.route); $('#sidebar').classList.remove('open'); });
}
const TITLES = {
  dashboard: ['nav_dashboard', 'sub_dashboard'], analytics: ['nav_analytics', 'sub_analytics'], crm: ['nav_crm', 'sub_crm'],
  store: ['nav_store', 'sub_store'], 'store-detail': ['nav_store', 'sub_store'], studio: ['nav_studio', 'sub_studio'], 'ai-agents': ['nav_ai_agents', 'sub_ai_agents'],
  workforce: ['nav_workforce', 'sub_workforce'], automation: ['nav_automation', 'sub_automation'],
  connect: ['nav_connect', 'sub_connect'], billing: ['nav_billing', 'sub_billing'], settings: ['nav_settings', 'sub_settings'], admin: ['nav_admin', 'sub_admin'],
};
function navigate(route, keep) {
  state.route = route;
  const title = TITLES[route] || TITLES.dashboard;
  $('#pageTitle').textContent = t(title[0]);
  $('#pageSub').textContent = t(title[1]);
  renderNav();
  const hash = '#' + route + (route === 'crm' ? '/' + state.crmEntity : '');
  if (!keep && location.hash !== hash) history.pushState(null, '', hash);
  render();
}
window.addEventListener('hashchange', () => {
  const h = location.hash.replace('#/', '').replace('#', '');
  const parts = h.split('/');
  if (parts[0] === 'crm' && parts[1]) { state.crmEntity = parts[1]; state.route = 'crm'; }
  else if (parts[0]) state.route = parts[0];
  if (state.user) { const title = TITLES[state.route] || TITLES.dashboard; $('#pageTitle').textContent = t(title[0]); $('#pageSub').textContent = t(title[1]); renderNav(); render(); }
});

/* =============== generic renderers =============== */
async function render() {
  const v = $('#view');
  v.innerHTML = `<div class="empty">${esc(t('loading'))}</div>`;
  try {
    if (state.route === 'dashboard') await viewDashboard(v);
    else if (state.route === 'crm') await viewCrm(v);
    else if (state.route === 'store') await viewStore(v);
    else if (state.route === 'store-detail') await viewStoreDetail(v);
    else if (state.route === 'studio') await viewStudio(v);
    else if (state.route === 'ai-agents') await viewAiAgents(v);
    else if (state.route === 'workforce') await viewWorkforce(v);
    else if (state.route === 'automation') await viewAutomation(v);
    else if (state.route === 'connect') await viewConnect(v);
    else if (state.route === 'analytics') await viewAnalytics(v);
    else if (state.route === 'billing') await viewBilling(v);
    else if (state.route === 'settings') await viewSettings(v);
    else if (state.route === 'admin') await viewAdmin(v);
    else await viewDashboard(v);
  } catch (err) {
    v.innerHTML = `<div class="card"><h3>${esc(t('error'))}</h3><p>${esc(err.message)}</p><button class="btn" id="reloadBtn">${esc(t('refresh'))}</button></div>`;
    const rb = document.getElementById('reloadBtn'); if (rb) rb.onclick = () => location.reload();
  }
}
function statCard(label, num, sub) {
  return `<div class="card"><div class="stat-label">${esc(label)}</div><div class="stat-num">${esc(num)}</div><div class="stat-label">${esc(sub || '')}</div></div>`;
}
function emptyRow(cols) { return `<tr><td colspan="${cols}"><div class="empty">${esc(t('noData'))}</div></td></tr>`; }

/* =============== dashboard =============== */
async function viewDashboard(v) {
  const [d, notif] = await Promise.all([
    api('/api/crm/dashboard'),
    api('/api/crm/notifications').catch(() => ({ counts: { total: 0 }, items: [] })),
  ]);
  const notifItems = (notif.items || []).slice(0, 8);
  const notifHtml = notifItems.length ? `<div class="card" style="margin-bottom:16px;border-inline-start:4px solid var(--warn)"><h3>🔔 ${esc(isAr() ? 'تنبيهات تحتاج انتباهك' : 'Needs attention')} (${esc(notif.counts.total)})</h3>${notifItems.map((n) => `<div>• <span class="badge warn">${esc(n.kind)}</span> ${esc(n.title)}</div>`).join('')}</div>` : '';
  const c = d.counts;
  const cards = [
    [isAr() ? 'جهات الاتصال' : 'Contacts', c.contacts], [isAr() ? 'الشركات' : 'Companies', c.companies],
    [isAr() ? 'عملاء محتملون' : 'Leads', c.leads], [isAr() ? 'صفقات' : 'Opportunities', c.opportunities],
    [isAr() ? 'حالات دعم مفتوحة' : 'Open service cases', c.openTickets], [isAr() ? 'مهام مفتوحة' : 'Open tasks', c.openTasks],
    [isAr() ? 'منتجات' : 'Products', c.products], [isAr() ? 'تنفيذات الوكلاء (24 ساعة)' : 'Agent executions (24h)', d.agentExecutions24h],
  ];
  const pipeline = (d.pipeline || []).map((p) => `<div class="bar-row"><span class="bar-lab">${esc(p.stage || '—')}</span><span class="bar-track"><span class="bar-fill" style="display:block;width:${Math.min(100, Number(p.c) * 18)}%"></span></span><strong>${esc(p.c)}</strong><span class="stat-label">${esc(fmtMoney(p.total))}</span></div>`).join('') || `<p>${esc(t('noData'))}</p>`;
  const activity = (d.recentActivity || []).map((a) => `<tr><td>${esc(fmtDate(a.created_at))}</td><td>${esc(a.action)}</td><td>${esc(a.entity)}</td><td class="mono">${esc(a.entity_id || '')}</td></tr>`).join('');
  v.innerHTML = `
    <div class="grid cols-4">${cards.map(([l, n]) => statCard(l, n)).join('')}</div>
    ${notifHtml}
    <h3 class="section-title">${esc(isAr() ? 'مسار المبيعات' : 'Sales pipeline')}</h3>
    <div class="card">${pipeline}</div>
    <h3 class="section-title">${esc(isAr() ? 'أحدث النشاطات' : 'Recent activity')}</h3>
    <div class="table-wrap"><table><thead><tr><th>${esc(isAr() ? 'الوقت' : 'Time')}</th><th>${esc(isAr() ? 'إجراء' : 'Action')}</th><th>${esc(isAr() ? 'الكيان' : 'Entity')}</th><th>ID</th></tr></thead><tbody>${activity || emptyRow(4)}</tbody></table></div>`;
}

/* =============== CRM =============== */
const CRM_ENTITIES = {
  contacts: { label_en: 'Contacts', label_ar: 'جهات الاتصال', icon: '👤', columns: [['name', 'Name'], ['email', 'Email'], ['phone', 'Phone'], ['company', 'Company'], ['lifecycle_stage', 'Stage']],
    fields: [
      { n: 'first_name', l: 'First name' }, { n: 'last_name', l: 'Last name' }, { n: 'email', l: 'Email', ty: 'email' }, { n: 'phone', l: 'Phone', ty: 'tel' },
      { n: 'company', l: 'Company' }, { n: 'job_title', l: 'Job title' },
      { n: 'lifecycle_stage', l: 'Lifecycle stage', ty: 'select', opts: ['lead', 'mql', 'sql', 'customer', 'evangelist'] },
    ],
    nameOf: (r) => `${r.first_name || ''} ${r.last_name || ''}`.trim() || r.email || '—' },
  companies: { label_en: 'Companies', label_ar: 'الشركات', icon: '🏢', columns: [['name', 'Name'], ['industry', 'Industry'], ['email', 'Email'], ['phone', 'Phone']],
    fields: [{ n: 'name', l: 'Name', req: 1 }, { n: 'industry', l: 'Industry' }, { n: 'website', l: 'Website' }, { n: 'phone', l: 'Phone', ty: 'tel' }, { n: 'email', l: 'Email', ty: 'email' }, { n: 'address', l: 'Address' }],
    nameOf: (r) => r.name },
  leads: { label_en: 'Leads', label_ar: 'عملاء محتملون', icon: '🎯', columns: [['status', 'Status'], ['score', 'Score'], ['grade', 'Grade'], ['source', 'Source'], ['contact_id', 'Contact']],
    fields: [
      { n: 'status', l: 'Status', ty: 'select', opts: ['new', 'working', 'qualified', 'converted', 'lost'] },
      { n: 'source', l: 'Source' }, { n: 'notes', l: 'Notes', ty: 'textarea' }, { n: 'contact_id', l: 'Contact ID' }, { n: 'company_id', l: 'Company ID' },
    ], nameOf: (r) => r.status + ' · ' + (r.score ?? 0) + ' · ' + (r.grade || 'D') },
  opportunities: { label_en: 'Deals', label_ar: 'الصفقات', icon: '🤝', columns: [['name', 'Name'], ['stage', 'Stage'], ['amount', 'Amount'], ['probability', 'Probability %'], ['forecast_category', 'Forecast']],
    fields: [
      { n: 'name', l: 'Name', req: 1 }, { n: 'stage', l: 'Stage', ty: 'select', opts: ['qualification', 'proposal', 'negotiation', 'closed_won', 'closed_lost'] },
      { n: 'forecast_category', l: 'Forecast category', ty: 'select', opts: ['pipeline', 'best', 'commit', 'closed'] },
      { n: 'amount', l: 'Amount', ty: 'number' }, { n: 'probability', l: 'Probability %', ty: 'number' }, { n: 'contact_id', l: 'Contact ID' }, { n: 'company_id', l: 'Company ID' },
    ], nameOf: (r) => r.name },
  tasks: { label_en: 'Tasks', label_ar: 'المهام', icon: '✅', columns: [['title', 'Title'], ['status', 'Status'], ['priority', 'Priority'], ['due_date', 'Due']],
    fields: [
      { n: 'title', l: 'Title', req: 1 }, { n: 'description', l: 'Description', ty: 'textarea' },
      { n: 'status', l: 'Status', ty: 'select', opts: ['open', 'in_progress', 'done'] }, { n: 'priority', l: 'Priority', ty: 'select', opts: ['low', 'normal', 'high'] },
      { n: 'due_date', l: 'Due date', ty: 'date' },
    ], nameOf: (r) => r.title },
  tickets: { label_en: 'Service Cases', label_ar: 'حالات الدعم', icon: '🎧', columns: [['number', 'Number'], ['subject', 'Subject'], ['status', 'Status'], ['priority', 'Priority'], ['channel', 'Channel']],
    fields: [
      { n: 'subject', l: 'Subject' }, { n: 'description', l: 'Description', ty: 'textarea' },
      { n: 'status', l: 'Status', ty: 'select', opts: ['open', 'in_progress', 'resolved', 'closed'] }, { n: 'priority', l: 'Priority', ty: 'select', opts: ['low', 'normal', 'high'] },
      { n: 'channel', l: 'Channel', ty: 'select', opts: ['other', 'web_chat', 'whatsapp', 'email', 'phone'] }, { n: 'contact_id', l: 'Contact ID' },
    ], nameOf: (r) => r.number || r.subject },
  products: { label_en: 'Products', label_ar: 'المنتجات', icon: '📦', columns: [['name', 'Name'], ['sku', 'SKU'], ['price', 'Price'], ['currency', 'Currency']],
    fields: [
      { n: 'name', l: 'Name', req: 1 }, { n: 'sku', l: 'SKU' }, { n: 'price', l: 'Price', ty: 'number' }, { n: 'currency', l: 'Currency' },
      { n: 'tax_rate', l: 'Tax rate', ty: 'number' }, { n: 'description', l: 'Description', ty: 'textarea' },
    ], nameOf: (r) => r.name },
  quotations: { label_en: 'Quotations', label_ar: 'عروض الأسعار', icon: '🧾', columns: [['number', 'Number'], ['status', 'Status'], ['total', 'Total']],
    fields: [
      { n: 'number', l: 'Number' }, { n: 'status', l: 'Status', ty: 'select', opts: ['draft', 'sent', 'accepted', 'rejected'] },
      { n: 'contact_id', l: 'Contact ID' }, { n: 'company_id', l: 'Company ID' }, { n: 'total', l: 'Total', ty: 'number' },
      { n: 'items', l: 'Items (JSON)', ty: 'textarea' }, { n: 'valid_until', l: 'Valid until', ty: 'date' },
    ], nameOf: (r) => r.number || ('Q-' + String(r.id || '').slice(4, 10)) },
  campaigns: { label_en: 'Campaigns', label_ar: 'الحملات', icon: '📣', columns: [['name', 'Name'], ['channel', 'Channel'], ['status', 'Status'], ['budget', 'Budget'], ['expected_revenue', 'Expected revenue']],
    fields: [
      { n: 'name', l: 'Name', req: 1 }, { n: 'channel', l: 'Channel' }, { n: 'status', l: 'Status', ty: 'select', opts: ['draft', 'scheduled', 'running', 'completed'] },
      { n: 'budget', l: 'Budget', ty: 'number' }, { n: 'expected_revenue', l: 'Expected revenue', ty: 'number' }, { n: 'actual_cost', l: 'Actual cost', ty: 'number' },
      { n: 'audience', l: 'Audience (JSON)', ty: 'textarea' }, { n: 'schedule', l: 'Schedule (JSON)', ty: 'textarea' },
    ], nameOf: (r) => r.name },
  pipelines: { label_en: 'Pipelines', label_ar: 'المسارات', icon: '🔀', columns: [['name', 'Name']],
    fields: [{ n: 'name', l: 'Name', req: 1 }, { n: 'stages', l: 'Stages (JSON)', ty: 'textarea' }], nameOf: (r) => r.name },
};
const STATUS_COLS = new Set(['status', 'stage', 'lifecycle_stage', 'priority']);

function fieldInput(f, val) {
  if (f.ty === 'select') return sel(f.n, f.opts.map((o) => ({ v: o, l: o })), val);
  if (f.ty === 'textarea') return `<textarea name="${f.n}">${esc(val ?? '')}</textarea>`;
  if (f.ty === 'date') return `<input name="${f.n}" type="date" value="${val ? new Date(Number(val)).toISOString().slice(0, 10) : ''}" />`;
  return inp(f.n, val, f.ty || 'text');
}
function collectForm(fd, cfg) {
  const out = {};
  for (const f of cfg.fields) {
    let val = fd.get(f.n);
    if (val === null || val === '') continue;
    if (f.ty === 'number') val = Number(val);
    else if (f.ty === 'date') val = new Date(val).getTime();
    else if (['items', 'audience', 'schedule', 'stages'].includes(f.n) && typeof val === 'string') {
      try { val = JSON.parse(val); } catch (e) { /* keep raw string */ }
    }
    out[f.n] = val;
  }
  return out;
}
function openCrmForm(entity, record) {
  const cfg = CRM_ENTITIES[entity];
  const isNew = !record;
  const html = cfg.fields.map((f) => fld(isAr() ? f.l : f.l, fieldInput(f, record ? record[f.n] : (f.n === 'items' ? '[]' : '')))).join('');
  formModal((isNew ? t('add') + ' ' : t('edit') + ' ') + cfg.label_en, html, async (fd) => {
    const body = collectForm(fd, cfg);
    if (isNew) await api(`/api/crm/${entity}`, { method: 'POST', body });
    else await api(`/api/crm/${entity}/${record.id}`, { method: 'PATCH', body });
    toast(t('saved'), 'ok');
    render();
  });
}

async function viewCrm(v) {
  const entity = state.crmEntity;
  const cfg = CRM_ENTITIES[entity];
  const tabs = Object.entries(CRM_ENTITIES).map(([k, c]) =>
    `<button class="btn sm ${k === entity ? 'primary' : ''}" data-ent="${k}">${c.icon} ${esc(isAr() ? c.label_ar : c.label_en)}</button>`).join('');
  v.innerHTML = `
    <div class="toolbar">${tabs}</div>
    <div class="toolbar">
      <input type="search" id="crmSearch" placeholder="${esc(t('search'))}…" />
      <button class="btn" id="crmSearchBtn" type="button">${esc(t('search'))}</button>
      <select id="crmSort" aria-label="Sort">${['created_at', 'updated_at', 'name', 'amount', 'score', 'price', 'total', 'due_date'].map((f) => `<option value="${f}" ${state.crmSort === f ? 'selected' : ''}>${f}</option>`).join('')}</select>
      <select id="crmDir" aria-label="Direction"><option value="DESC" ${state.crmDir === 'DESC' ? 'selected' : ''}>↓</option><option value="ASC" ${state.crmDir === 'ASC' ? 'selected' : ''}>↑</option></select>
      <span class="spacer"></span>
      <button class="btn ghost" id="crmExportBtn" type="button">${isAr() ? 'تصدير JSON' : 'Export JSON'}</button>
      <button class="btn ghost" id="crmImportBtn" type="button">${isAr() ? 'استيراد JSON' : 'Import JSON'}</button>
      <button class="btn primary" id="crmAddBtn" type="button">＋ ${esc(t('add'))}</button>
    </div>
    <div id="crmGlobalResults"></div>
    <div id="crmCustom" class="card" style="margin-bottom:14px"><h3 style="margin-top:0">🧩 ${esc(isAr() ? 'الكائنات المخصصة وقواعد التحقق' : 'Custom Objects & Validation Rules')}</h3><p class="hint">${esc(isAr() ? 'جارٍ التحميل…' : 'Loading…')}</p></div>
    <div class="table-wrap"><table><thead><tr>${cfg.columns.map((c) => `<th>${esc(c[1])}</th>`).join('')}<th>${esc(t('actions'))}</th></tr></thead><tbody id="crmBody"></tbody></table></div>
    <div id="crmMeta" class="hint" style="margin-top:8px"></div>
    <div id="crmBoard" style="margin-top:16px"></div>
    <div id="crmPanel" style="margin-top:16px"></div>`;
  $$('[data-ent]', v).forEach((b) => b.onclick = () => { state.crmEntity = b.dataset.ent; navigate('crm'); });
  loadCustomObjectsPanel();
  async function loadCustomObjectsPanel() {
    const host = $('#crmCustom'); if (!host) return;
    let objects = [];
    try { const d = await api('/api/crm/custom-objects'); objects = d.items || []; } catch (e) { /* panel stays quiet */ }
    const chips = objects.map((o) => `<span class="badge" style="margin:2px">${esc(isAr() && o.label_ar ? o.label_ar : o.label)} <span class="hint">(${esc(o.slug)})</span> <button class="btn sm ghost" data-co-records="${esc(o.slug)}" type="button">${esc(isAr() ? 'السجلات' : 'Records')}</button> <button class="btn sm danger" data-co-del="${esc(o.id)}" type="button">✕</button></span>`).join(' ');
    host.innerHTML = `<h3 style="margin-top:0">🧩 ${esc(isAr() ? 'الكائنات المخصصة وقواعد التحقق' : 'Custom Objects & Validation Rules')}</h3>
      <div style="margin-bottom:8px">${chips || `<span class="hint">${esc(isAr() ? 'لا توجد كائنات مخصصة بعد.' : 'No custom objects yet.')}</span>`}</div>
      <div class="row-actions">
        <button class="btn sm primary" id="coNew" type="button">＋ ${esc(isAr() ? 'كائن جديد' : 'New object')}</button>
        <button class="btn sm" id="coRules" type="button">${esc(isAr() ? 'قواعد التحقق' : 'Validation rules')}</button>
      </div>`;
    const coNew = $('#coNew'); if (coNew) coNew.onclick = () => openCustomObjectForm();
    const coRules = $('#coRules'); if (coRules) coRules.onclick = () => openValidationRules();
    $$('[data-co-records]', host).forEach((b) => b.onclick = () => openCustomRecords(b.dataset.coRecords));
    $$('[data-co-del]', host).forEach((b) => b.onclick = async () => {
      if (!confirm(t('confirmDelete'))) return;
      await api(`/api/crm/custom-objects/${b.dataset.coDel}`, { method: 'DELETE' });
      toast(t('deleted'), 'ok'); loadCustomObjectsPanel();
    });
  }
  function openCustomObjectForm() {
    formModal(isAr() ? 'كائن مخصص جديد' : 'New custom object', `
      ${fld(isAr() ? 'الاسم' : 'Label', inp('label', ''))}
      ${fld(isAr() ? 'الحقول (JSON)' : 'Fields (JSON)', `<textarea name="fields" rows="6">[{"name":"tracking_code","label":"Tracking code","type":"text","required":true},{"name":"weight_kg","label":"Weight","type":"number"},{"name":"primary_contact","label":"Customer","type":"reference","reference":"contacts"}]</textarea>`)}
      <p class="hint">${esc(isAr() ? 'الأنواع: text, number, email, phone, select, date, boolean, reference (slug كيان CRM أو كائن مخصص).' : 'Types: text, number, email, phone, select, date, boolean, reference (a CRM entity or custom-object slug).')}</p>`,
      async (fd) => {
        let fields; try { fields = JSON.parse(String(fd.get('fields') || '[]')); } catch (e) { throw new Error(isAr() ? 'حقول JSON غير صالحة' : 'Invalid fields JSON'); }
        await api('/api/crm/custom-objects', { method: 'POST', body: { label: String(fd.get('label') || ''), fields } });
        toast(t('saved'), 'ok'); loadCustomObjectsPanel();
      });
  }
  async function openCustomRecords(slug) {
    const d = await api(`/api/crm/custom-objects/${encodeURIComponent(slug)}/records`);
    const obj = d.object || {};
    const fields = obj.fields || [];
    const orderedFields = (obj.layout && Array.isArray(obj.layout.listFields) && obj.layout.listFields.length)
      ? obj.layout.listFields.map((n) => (obj.fields || []).find((f) => f.name === n)).filter(Boolean)
      : (obj.fields || []);
    const rows = (d.items || []).map((r) => `<div style="border-bottom:1px solid var(--border,#e5e7eb);padding:6px 0"><span class="mono hint">${esc(String(r.id).slice(0, 10))}…</span> ${(orderedFields.length ? orderedFields : []).map((f) => `<span class="hint">${esc(f.label || f.name)}:</span> <strong>${esc(String((r.data || {})[f.name] ?? '—'))}</strong>`).join(' · ') || esc(JSON.stringify(r.data || {}))}</div>`).join('') || `<p class="hint">${esc(isAr() ? 'لا سجلات بعد.' : 'No records yet.')}</p>`;
    const formFields = fields.map((f) => fld(f.label || f.name, `<input name="f_${esc(f.name)}" ${f.required ? 'required' : ''} ${f.type === 'number' ? 'type="number" step="any"' : f.type === 'email' ? 'type="email"' : f.type === 'phone' ? 'type="tel"' : f.type === 'date' ? 'type="date"' : f.type === 'boolean' ? 'type="checkbox"' : ''}>`)).join('');
    formFields && openModal(`<h3>${esc(obj.label || slug)} (${esc(String((d.items || []).length))})</h3>${rows}
      <div class="modal-foot"><button class="btn primary" id="coAddRec" type="button">${esc(isAr() ? 'إضافة سجل' : 'Add record')}</button><button class="btn" id="mClose">${esc(t('close'))}</button></div>`);
    if (!formFields) { openModal(`<h3>${esc(obj.label || slug)}</h3>${rows}<div class="modal-foot"><button class="btn" id="mClose">${esc(t('close'))}</button></div>`); }
    const mc = $('#mClose'); if (mc) mc.onclick = closeModal;
    const add = $('#coAddRec'); if (add) add.onclick = () => {
      formModal(isAr() ? 'سجل جديد' : 'New record', formFields, async (fd) => {
        const data = {};
        for (const f of fields) {
          let val = fd.get('f_' + f.name);
          if (val === null || val === '') continue;
          if (f.type === 'number') val = Number(val);
          if (f.type === 'boolean') val = val === 'on';
          data[f.name] = val;
        }
        await api(`/api/crm/custom-objects/${encodeURIComponent(slug)}/records`, { method: 'POST', body: { data } });
        toast(t('saved'), 'ok'); closeModal(); openCustomRecords(slug);
      });
    };
  }
  function openValidationRules() {
    const renderRules = async () => {
      const d = await api('/api/crm/validation-rules');
      const items = (d.items || []).map((r) => `<div style="border-bottom:1px solid var(--border,#e5e7eb);padding:6px 0"><span class="mono">${esc(r.entity)}.${esc(r.field)}</span> → <strong>${esc(r.rule)}</strong> ${r.param ? `<span class="hint">${esc(String(r.param))}</span>` : ''} <button class="btn sm danger" data-rule-del="${esc(r.id)}" type="button">✕</button></div>`).join('') || `<p class="hint">${esc(isAr() ? 'لا قواعد بعد.' : 'No rules yet.')}</p>`;
      openModal(`<h3>${esc(isAr() ? 'قواعد التحقق' : 'Validation rules')}</h3>${items}
        <div class="modal-foot"><button class="btn primary" id="vrAdd" type="button">${esc(isAr() ? 'قاعدة جديدة' : 'New rule')}</button><button class="btn" id="mClose">${esc(t('close'))}</button></div>`);
      $('#mClose').onclick = closeModal;
      $$('[data-rule-del]').forEach((b) => b.onclick = async () => { await api(`/api/crm/validation-rules/${b.dataset.ruleDel}`, { method: 'DELETE' }); renderRules(); });
      const add = $('#vrAdd'); if (add) add.onclick = () => {
        formModal(isAr() ? 'قاعدة تحقق جديدة' : 'New validation rule', `
          ${fld(isAr() ? 'الكيان' : 'Entity', sel('entity', ['contacts', 'leads', 'opportunities', 'tickets', 'companies', 'tasks'].map((x) => ({ v: x, l: x })), 'contacts'))}
          ${fld(isAr() ? 'الحقل' : 'Field', inp('field', 'email'))}
          ${fld(isAr() ? 'القاعدة' : 'Rule', sel('rule', ['required', 'email', 'phone', 'min_length', 'max_length', 'min', 'max', 'pattern', 'enum'].map((x) => ({ v: x, l: x })), 'email'))}
          ${fld(isAr() ? 'المعامل (اختياري)' : 'Param (optional)', inp('param', ''))}`,
          async (fd) => {
            await api('/api/crm/validation-rules', { method: 'POST', body: { entity: fd.get('entity'), field: fd.get('field'), rule: fd.get('rule'), param: fd.get('param') || undefined } });
            toast(t('saved'), 'ok'); renderRules();
          });
      };
    };
    renderRules();
  }
  let itemsCache = [];
  async function load(q) {
    const params = new URLSearchParams({ limit: '100', sort: state.crmSort, dir: state.crmDir });
    if (q) params.set('search', q);
    const path = `/api/crm/${entity}?${params.toString()}`;
    const d = await api(path);
    itemsCache = d.items || [];
    const body = $('#crmBody');
    body.innerHTML = itemsCache.length ? itemsCache.map((r) => {
      const cells = cfg.columns.map(([key]) => {
        if (key === 'name' && entity === 'contacts') return `<td><strong>${esc(cfg.nameOf(r))}</strong></td>`;
        let val = r[key];
        if (key === 'name' && entity !== 'contacts') val = cfg.nameOf(r);
        if (key === 'due_date' || key === 'valid_until') val = fmtDate(val);
        if (key === 'grade') {
          const g = String(val || 'D');
          const color = g === 'A' ? 'background:#15803d;color:#fff' : g === 'B' ? 'background:#65a30d;color:#fff' : g === 'C' ? 'background:#d97706;color:#fff' : 'background:#64748b;color:#fff';
          return `<td><span class="badge" style="${color}">${esc(g)} · ${esc(r.score ?? 0)}</span></td>`;
        }
        if (STATUS_COLS.has(key)) return `<td>${badge(val)}</td>`;
        return `<td>${esc(val ?? '—')}</td>`;
      }).join('');
      const extras = entity === 'campaigns'
        ? `<button class="btn sm" data-members="${r.id}">${esc(isAr() ? 'الأعضاء' : 'Members')}</button>`
        : ['contacts', 'leads', 'opportunities', 'companies', 'tickets'].includes(entity)
          ? `<button class="btn sm ghost" data-tl="${r.id}">${esc(isAr() ? 'الخط الزمني' : 'Timeline')}</button>` : '';
      return `<tr>${cells}<td><div class="row-actions">${extras}<button class="btn sm ghost" data-edit="${r.id}">${esc(t('edit'))}</button><button class="btn sm danger" data-del="${r.id}">${esc(t('delete'))}</button></div></td></tr>`;
    }).join('') : emptyRow(cfg.columns.length + 1);
    $('#crmMeta').textContent = `${(d.total ?? itemsCache.length)} ${isAr() ? 'سجل' : 'records'}`;
    $$('[data-edit]', body).forEach((b) => b.onclick = () => openCrmForm(entity, itemsCache.find((x) => x.id === b.dataset.edit)));
    $$('[data-del]', body).forEach((b) => b.onclick = async () => {
      if (!confirm(t('confirmDelete'))) return;
      await api(`/api/crm/${entity}/${b.dataset.del}`, { method: 'DELETE' });
      toast(t('deleted'), 'ok'); load($('#crmSearch').value);
    });
    $$('[data-tl]', body).forEach((b) => b.onclick = () => openTimeline(b.dataset.tl));
    $$('[data-members]', body).forEach((b) => b.onclick = () => openCampaignMembers(b.dataset.members));
  }
  const RELATED_TYPE = { contacts: 'contact', leads: 'lead', opportunities: 'opportunity', companies: 'company', tickets: 'ticket' };
  async function openTimeline(recordId) {
    const rType = RELATED_TYPE[entity] || 'contact';
    const renderTl = async () => {
      const d = await api(`/api/crm/activities/timeline?related_type=${rType}&related_id=${encodeURIComponent(recordId)}`);
      const items = (d.items || []).map((a) => `<div style="border-bottom:1px solid var(--border,#e5e7eb);padding:8px 0">
        <strong>${esc(a.type || 'activity')}</strong> — ${esc(a.subject || '')}
        ${a.body ? `<div class="hint">${esc(a.body)}</div>` : ''}
        <div class="hint">${esc(fmtDate(a.done_at || a.due_at || a.created_at))}${a.due_at && !a.done_at ? ' · ⏰ ' + esc(isAr() ? 'مفتوح' : 'open') : ''}</div>
        ${!a.done_at ? `<button class="btn sm primary" data-complete="${a.id}">${esc(isAr() ? 'إكمال' : 'Complete')}</button>` : `<span class="badge">✓ ${esc(isAr() ? 'مكتمل' : 'done')}</span>`}
      </div>`).join('') || `<p class="hint">${esc(isAr() ? 'لا أنشطة بعد — أضف أول نشاط بالأسفل.' : 'No activities yet — add the first one below.')}</p>`;
      $('#crmPanel').innerHTML = `<div class="card"><h3>🕒 ${esc(isAr() ? 'الخط الزمني' : 'Timeline')} — ${esc(rType)} <span class="mono hint">${esc(recordId)}</span></h3>${items}
        <form id="tlForm" style="margin-top:12px;display:grid;gap:8px">
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <select name="type"><option value="call">📞 ${esc(isAr() ? 'مكالمة' : 'Call')}</option><option value="email">✉️ ${esc(isAr() ? 'بريد' : 'Email')}</option><option value="meeting">🤝 ${esc(isAr() ? 'اجتماع' : 'Meeting')}</option><option value="note">📝 ${esc(isAr() ? 'ملاحظة' : 'Note')}</option><option value="task">✅ ${esc(isAr() ? 'مهمة' : 'Task')}</option></select>
            <input name="subject" required placeholder="${esc(isAr() ? 'العنوان' : 'Subject')}" style="flex:1;min-width:160px">
            <input name="due_at" type="date">
          </div>
          <textarea name="body" placeholder="${esc(isAr() ? 'التفاصيل (اختياري)' : 'Details (optional)')}"></textarea>
          <div><button class="btn primary sm" type="submit">${esc(isAr() ? 'إضافة نشاط' : 'Add activity')}</button></div>
        </form></div>`;
      $$('[data-complete]', $('#crmPanel')).forEach((b) => b.onclick = async () => {
        await api(`/api/crm/activities/${b.dataset.complete}/complete`, { method: 'POST', body: {} });
        toast(t('saved'), 'ok'); renderTl();
      });
      $('#tlForm').onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const due = fd.get('due_at') ? new Date(fd.get('due_at')).getTime() : null;
        await api('/api/crm/activities', { method: 'POST', body: { type: fd.get('type'), subject: fd.get('subject'), body: fd.get('body') || '', related_type: rType, related_id: recordId, due_at: due } });
        toast(t('saved'), 'ok'); renderTl();
      };
    };
    await renderTl();
    $('#crmPanel').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  async function openCampaignMembers(campaignId) {
    const renderMembers = async () => {
      const [memD, stats] = await Promise.all([
        api(`/api/crm/campaigns/${campaignId}/members`),
        api(`/api/crm/campaigns/${campaignId}/stats`).catch(() => null),
      ]);
      const rows = (memD.items || []).map((m) => `<tr><td>${esc(m.member_type)}</td><td class="mono">${esc(m.member_id)}</td>
        <td><select data-mstatus="${m.id}">${['sent', 'responded', 'converted', 'unsubscribed'].map((s) => `<option value="${s}" ${m.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></td>
        <td><button class="btn sm danger" data-mdel="${m.id}">${esc(t('delete'))}</button></td></tr>`).join('');
      $('#crmPanel').innerHTML = `<div class="card"><h3>📣 ${esc(isAr() ? 'أعضاء الحملة' : 'Campaign members')}${stats ? ` <span class="hint">· ${esc(stats.members)} ${esc(isAr() ? 'عضو' : 'members')} · ${esc(stats.converted)} ${esc(isAr() ? 'تحويل' : 'converted')} (${esc(stats.conversion_rate)}%)</span>` : ''}</h3>
        <div class="table-wrap"><table><thead><tr><th>${esc(isAr() ? 'النوع' : 'Type')}</th><th>${esc(isAr() ? 'المعرّف' : 'ID')}</th><th>${esc(t('status'))}</th><th></th></tr></thead><tbody>${rows || emptyRow(4)}</tbody></table></div>
        <form id="cmForm" style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap">
          <select name="member_type"><option value="contact">${esc(isAr() ? 'جهة اتصال' : 'Contact')}</option><option value="lead">${esc(isAr() ? 'عميل محتمل' : 'Lead')}</option></select>
          <input name="member_id" required placeholder="${esc(isAr() ? 'معرّف العضو' : 'Member ID')}" style="flex:1;min-width:180px">
          <button class="btn primary sm" type="submit">${esc(isAr() ? 'إضافة عضو' : 'Add member')}</button>
        </form></div>`;
      $$('[data-mstatus]', $('#crmPanel')).forEach((s) => s.onchange = async () => {
        await api(`/api/crm/campaigns/${campaignId}/members/${s.dataset.mstatus}`, { method: 'PATCH', body: { status: s.value } });
        toast(t('saved'), 'ok'); renderMembers();
      });
      $$('[data-mdel]', $('#crmPanel')).forEach((b) => b.onclick = async () => {
        await api(`/api/crm/campaigns/${campaignId}/members/${b.dataset.mdel}`, { method: 'DELETE' });
        toast(t('deleted'), 'ok'); renderMembers();
      });
      $('#cmForm').onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        await api(`/api/crm/campaigns/${campaignId}/members`, { method: 'POST', body: { member_type: fd.get('member_type'), member_id: fd.get('member_id'), status: 'sent' } });
        toast(t('saved'), 'ok'); renderMembers();
      };
    };
    await renderMembers();
    $('#crmPanel').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  async function loadBoard() {
    const board = $('#crmBoard');
    if (!board || entity !== 'opportunities') return;
    const d = await api('/api/crm/pipeline/board').catch(() => null);
    if (!d || !d.columns) { board.innerHTML = ''; return; }
    const ar = isAr();
    board.innerHTML = `<h3 class="section-title">🚀 ${esc(ar ? 'لوحة خط المبيعات — اسحب البطاقة لتغيير المرحلة' : 'Sales pipeline board — drag a card to change its stage')}</h3>
      <p class="hint">${esc(ar ? 'اسحب البطاقات بين الأعمدة لتغيير المرحلة فوراً؛ يُحفظ التغيير في قاعدة البيانات مباشرة. القائمة داخل كل بطاقة بديل متاح للوحة المفاتيح واللمس.' : 'Drag cards between columns to change stage instantly; the change is saved to the database immediately. The in-card select remains as a keyboard/touch alternative.')}</p>
      <div style="display:flex;gap:10px;overflow-x:auto;padding-bottom:8px">${d.columns.map((c) => `
        <div class="card pipe-col" data-stage="${esc(c.stage)}" style="min-width:230px;flex:0 0 230px">
          <h4 style="margin:0 0 4px">${esc(c.stage)}</h4>
          <div class="hint">${esc(c.count)} · ${esc(fmtMoney(c.total))} · ⚖ ${esc(fmtMoney(c.weighted))}</div>
          <div class="pipe-items" data-items-for="${esc(c.stage)}">
          ${c.items.map((o) => `<div class="pipe-card" draggable="true" data-opp="${o.id}" data-stage="${esc(o.stage || c.stage)}" style="border:1px solid var(--border,#e5e7eb);border-radius:8px;padding:8px;margin-top:8px;background:var(--card,#fff)">
            <strong>${esc(o.name)}</strong><div class="hint">${esc(fmtMoney(o.amount))} · ${esc(o.probability || 0)}%${o.forecast_category ? ' · ' + esc(o.forecast_category) : ''}</div>
            <select data-move="${o.id}" aria-label="${esc(ar ? 'نقل الصفقة إلى مرحلة أخرى' : 'Move deal to another stage')}" style="width:100%;margin-top:6px">${d.stages.map((s) => `<option value="${esc(s)}" ${String(o.stage || '') === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>
          </div>`).join('')}
          </div>
        </div>`).join('')}</div>`;
    // Keyboard/touch fallback: the in-card select drives the same PATCH.
    $$('[data-move]', board).forEach((s) => s.onchange = async () => {
      try {
        await api(`/api/crm/opportunities/${s.dataset.move}`, { method: 'PATCH', body: { stage: s.value } });
        toast(t('saved'), 'ok'); loadBoard(); load($('#crmSearch').value);
      } catch (e) {
        toast((ar ? 'تعذّر نقل الصفقة: ' : 'Could not move deal: ') + e.message, 'err');
        loadBoard();
      }
    });
    // Drag & drop: optimistic move, server PATCH, rollback + clear error on failure.
    let dragEl = null, dragFromCol = null, dragNextSibling = null;
    const clearMarks = () => $$('.pipe-col.drag-over', board).forEach((c) => c.classList.remove('drag-over'));
    $$('.pipe-card', board).forEach((card) => {
      card.addEventListener('dragstart', (e) => {
        dragEl = card;
        dragFromCol = card.closest('.pipe-col');
        dragNextSibling = card.nextElementSibling;
        card.classList.add('dragging');
        try { e.dataTransfer.setData('text/plain', card.dataset.opp); e.dataTransfer.effectAllowed = 'move'; } catch (err) {}
      });
      card.addEventListener('dragend', () => {
        card.classList.remove('dragging');
        clearMarks();
      });
    });
    $$('.pipe-col', board).forEach((col) => {
      col.addEventListener('dragover', (e) => { e.preventDefault(); col.classList.add('drag-over'); });
      col.addEventListener('dragleave', () => col.classList.remove('drag-over'));
      col.addEventListener('drop', async (e) => {
        e.preventDefault();
        col.classList.remove('drag-over');
        if (!dragEl) return;
        const targetStage = col.dataset.stage;
        const fromStage = dragEl.dataset.stage;
        const oppId = dragEl.dataset.opp;
        const movedEl = dragEl;
        dragEl = null;
        if (targetStage === fromStage) return;
        const itemsHost = col.querySelector('[data-items-for]');
        const originHost = dragFromCol ? dragFromCol.querySelector('[data-items-for]') : null;
        const sel = movedEl.querySelector('[data-move]');
        // Optimistic move for instant feedback; the PATCH below is the truth.
        itemsHost.appendChild(movedEl);
        movedEl.dataset.stage = targetStage;
        if (sel) sel.value = targetStage;
        try {
          await api('/api/crm/opportunities/' + oppId, { method: 'PATCH', body: { stage: targetStage } });
          movedEl.classList.remove('dragging');
          toast(t('saved'), 'ok');
          loadBoard(); load($('#crmSearch').value);
        } catch (err) {
          // Roll back to the exact original position and say why it failed.
          movedEl.dataset.stage = fromStage;
          if (originHost) {
            if (dragNextSibling && dragNextSibling.parentElement === originHost) originHost.insertBefore(movedEl, dragNextSibling);
            else originHost.appendChild(movedEl);
          }
          if (sel) sel.value = fromStage;
          movedEl.classList.remove('dragging');
          toast((ar ? 'تعذّر نقل الصفقة إلى «' : 'Could not move deal to "') + targetStage + (ar ? '»: ' : '": ') + err.message + (ar ? ' — أُعيدت البطاقة وأعد المحاولة.' : ' — card restored, please retry.'), 'err');
        }
        dragNextSibling = null;
        dragFromCol = null;
      });
    });
  }
  await load('');
  if (entity === 'opportunities') loadBoard();
  $('#crmSearchBtn').onclick = async () => {
    const q = $('#crmSearch').value.trim();
    if (q) {
      const d = await api(`/api/crm/search?q=${encodeURIComponent(q)}`);
      const groups = Object.entries(d.results || {}).filter(([, arr]) => arr && arr.length)
        .map(([k, arr]) => `<div class="card" style="margin-bottom:10px"><h3>${esc(k)} (${arr.length})</h3>${arr.map((r) => `<div>• ${esc((CRM_ENTITIES[k] || {}).nameOf ? CRM_ENTITIES[k].nameOf(r) : r.id)}</div>`).join('')}</div>`).join('');
      $('#crmGlobalResults').innerHTML = groups ? `<h3 class="section-title">${esc(isAr() ? 'نتائج البحث الشامل' : 'Global search results')}</h3>${groups}` : '';
    }
    load(q);
  };
  $('#crmSearch').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#crmSearchBtn').click(); });
  $('#crmSort').onchange = (e) => { state.crmSort = e.target.value; load($('#crmSearch').value); };
  $('#crmDir').onchange = (e) => { state.crmDir = e.target.value; load($('#crmSearch').value); };
  $('#crmAddBtn').onclick = () => openCrmForm(entity, null);
  $('#crmExportBtn').onclick = async () => {
    const d = await api(`/api/crm/export?entity=${entity}`);
    const blob = new Blob([JSON.stringify(d.rows, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${entity}.json`; a.click();
    toast(isAr() ? 'تم التصدير' : 'Exported', 'ok');
  };
  $('#crmImportBtn').onclick = () => {
    formModal(isAr() ? 'استيراد JSON' : 'Import JSON', fld(isAr() ? 'صفوف JSON (مصفوفة سجلات)' : 'Rows JSON array', '<textarea name="rowsJson" required>[{"first_name":"Imported","email":"imported@example.com"}]</textarea>'), async (fd) => {
      let rows; try { rows = JSON.parse(fd.get('rowsJson')); } catch (e) { throw new Error('Invalid JSON'); }
      const d = await api('/api/crm/import', { method: 'POST', body: { entity, rows } });
      toast(`${isAr() ? 'تم استيراد' : 'Imported'} ${d.created}`, 'ok');
      render();
    });
  };
}

/* =============== Agent Store =============== */
const EMP_ICONS = { support: '🎧', sales: '🤝', marketing: '📣', finance: '🧮', hr: '👥', operations: '⚙', analytics: '📊', scheduling: '📅', retail: '🛍', manufacturing: '🏭', healthcare: '🏥', hospitality: '🍽', 'real-estate': '🏠', education: '🎓', 'professional-services': '💼' };
function empIcon(tpl) { return EMP_ICONS[tpl.sector] && tpl.sector !== 'general' ? EMP_ICONS[tpl.sector] : (EMP_ICONS[tpl.category] || '🤖'); }
async function viewStore(v) {
  const params = new URLSearchParams();
  if (state.storeCategory) params.set('category', state.storeCategory);
  if (state.storeSector) params.set('sector', state.storeSector);
  if (state.storeQuery) params.set('search', state.storeQuery);
  const qs = params.toString();
  const d = await api('/api/store/templates' + (qs ? '?' + qs : ''));
  const cats = [...new Set((d.items || []).map((x) => x.category))];
  const sectors = [...new Set((d.items || []).map((x) => x.sector).filter((s) => s && s !== 'general'))];
  const cards = (d.items || []).map((tpl) => {
    const price = (tpl.pricing && tpl.pricing[0]) ? tpl.pricing[0] : null;
    return `<div class="card emp-card">
      <div class="emp-head"><div class="emp-ico">${empIcon(tpl)}</div><div><h3>${esc(isAr() ? tpl.name_ar || tpl.name : tpl.name)}</h3><span class="stars">★ ${esc(tpl.rating || 0)} (${esc(tpl.reviews_count || 0)})</span></div></div>
      <p>${esc(bi(tpl.summary, tpl.summary_ar))}</p>
      <div class="tag-row"><span class="badge brand">${esc(tpl.category)}</span>${tpl.sector !== 'general' ? `<span class="badge">${esc(tpl.sector)}</span>` : ''}<span class="badge">v${esc(tpl.version)}</span></div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:auto">
        <span class="price-from">${price ? fmtMoney(price.price_monthly, price.currency) + (isAr() ? '/شهر' : '/mo') : (isAr() ? 'مجاني' : 'Free')}</span>
        <button class="btn primary" data-open="${esc(tpl.slug)}">${isAr() ? 'عرض وتثبيت' : 'View & install'}</button>
      </div></div>`;
  }).join('');
  v.innerHTML = `
    <div class="toolbar">
      <input type="search" id="storeQ" placeholder="${esc(isAr() ? 'ابحث عن موظف رقمي…' : 'Search digital employees…')}" value="${esc(state.storeQuery)}" />
      <select id="storeCat"><option value="">${esc(isAr() ? 'كل الفئات' : 'All categories')}</option>${cats.map((c) => `<option ${c === state.storeCategory ? 'selected' : ''} value="${esc(c)}">${esc(c)}</option>`).join('')}</select>
      <select id="storeSec"><option value="">${esc(isAr() ? 'كل القطاعات' : 'All sectors')}</option>${sectors.map((s) => `<option ${s === state.storeSector ? 'selected' : ''} value="${esc(s)}">${esc(s)}</option>`).join('')}</select>
      <span class="spacer"></span><span class="badge brand">${d.total} ${isAr() ? 'موظفاً' : 'employees'}</span>
    </div>
    <div class="grid auto">${cards || `<div class="card empty">${esc(t('noData'))}</div>`}</div>`;
  $('#storeQ').addEventListener('change', (e) => { state.storeQuery = e.target.value; render(); });
  $('#storeCat').addEventListener('change', (e) => { state.storeCategory = e.target.value; render(); });
  $('#storeSec').addEventListener('change', (e) => { state.storeSector = e.target.value; render(); });
  $$('[data-open]', v).forEach((b) => b.onclick = () => { location.hash = '#/store-detail/' + b.dataset.open; state.route = 'store-detail'; state.detailSlug = b.dataset.open; render(); $('#pageTitle').textContent = t('nav_store'); renderNav(); });
}
async function viewStoreDetail(v) {
  const slug = state.detailSlug || location.hash.split('/')[2];
  const d = await api(`/api/store/templates/${encodeURIComponent(slug)}`);
  const tpl = d.template;
  const priceRows = (tpl.pricing || []).map((p) => `<tr><td>${esc(p.plan)}</td><td>${esc(fmtMoney(p.price_monthly, p.currency))}</td><td>${esc(p.executions_included)}/mo</td></tr>`).join('');
  const list = (arr) => (arr || []).map((x) => `<li>${esc(x)}</li>`).join('');
  v.innerHTML = `
    <button class="btn ghost sm" id="backStore" type="button">← ${esc(t('nav_store'))}</button>
    <div class="card" style="margin-top:12px">
      <div class="emp-head" style="display:flex;gap:14px;align-items:center"><div class="emp-ico" style="width:64px;height:64px;font-size:30px">${empIcon(tpl)}</div>
      <div><h2 style="margin:0">${esc(bi(tpl.name, tpl.name_ar))}</h2><div class="stars">★ ${esc(tpl.rating || 0)} · ${esc(tpl.reviews_count || 0)} ${isAr() ? 'تقييم' : 'reviews'} · v${esc(tpl.version)}</div>
      <div class="tag-row" style="margin-top:6px"><span class="badge brand">${esc(tpl.category)}</span><span class="badge">${esc(tpl.sector)}</span></div></div></div>
      <p style="margin-top:14px">${esc(bi(tpl.summary, tpl.summary_ar))}</p>
      <p>${esc(tpl.job_description || '')}</p>
      <div class="grid cols-2" style="margin-top:10px">
        <div><h3>${esc(isAr() ? 'المسؤوليات' : 'Responsibilities')}</h3><ul>${list(tpl.responsibilities)}</ul></div>
        <div><h3>${esc(isAr() ? 'السياسات والحدود' : 'Policies & boundaries')}</h3><ul>${list(tpl.policies)}</ul></div>
      </div>
      <dl class="kv">
        <dt>${esc(isAr() ? 'الأدوات' : 'Tools')}</dt><dd>${(tpl.tools || []).map((x) => `<span class="badge">${esc(x)}</span>`).join(' ')}</dd>
        <dt>${esc(isAr() ? 'التكاملات' : 'Integrations')}</dt><dd>${(tpl.integrations || []).map((x) => `<span class="badge brand">${esc(x)}</span>`).join(' ')}</dd>
        <dt>${esc(isAr() ? 'الصلاحيات' : 'Permissions')}</dt><dd>${(tpl.permissions || []).map((x) => `<span class="badge">${esc(x)}</span>`).join(' ')}</dd>
        <dt>${esc(isAr() ? 'مصادر المعرفة' : 'Knowledge')}</dt><dd>${(tpl.knowledge_sources || []).map((x) => `<span class="badge">${esc(x)}</span>`).join(' ')}</dd>
      </dl>
      <h3 class="section-title">${esc(isAr() ? 'الأسعار' : 'Pricing')}</h3>
      <div class="table-wrap"><table><thead><tr><th>${isAr() ? 'الخطة' : 'Plan'}</th><th>${isAr() ? 'السعر' : 'Price'}</th><th>${isAr() ? 'تنفيذات مضمنة' : 'Executions included'}</th></tr></thead><tbody>${priceRows}</tbody></table></div>
      <div style="display:flex;gap:10px;margin-top:18px;flex-wrap:wrap;align-items:end">
        <label style="margin:0;flex:1;min-width:200px"><span>${esc(isAr() ? 'اسم النسخة في مؤسستك' : 'Instance name in your workspace')}</span><input id="instName" value="${esc(bi(tpl.name, tpl.name_ar))}" /></label>
        <label style="margin:0"><span>${esc(isAr() ? 'الميزانية الشهرية' : 'Monthly budget ($)')}</span><input id="instBudget" type="number" min="0" value="0" style="width:140px" /></label>
        <label style="margin:0"><span>${esc(isAr() ? 'النوع' : 'Type')}</span><select id="instKind" style="width:200px"><option value="digital_employee">${esc(isAr() ? 'موظف رقمي' : 'Digital Employee')}</option><option value="ai_agent">${esc(isAr() ? 'وكيل ذكاء اصطناعي (CRM)' : 'AI Agent (CRM)')}</option></select></label>
        <label style="display:flex;gap:8px;align-items:center;margin:0"><input type="checkbox" id="instCrm" checked style="width:auto"><span style="margin:0">${esc(isAr() ? 'ربط بـ ENJAZ CRM' : 'Connect to ENJAZ CRM')}</span></label>
        <button class="btn primary" id="installBtn" type="button">＋ ${esc(t('install'))}</button>
      </div>
      <p class="hint">${esc(isAr() ? 'بعد التثبيت افتح «القوة العاملة» لضبط المعرفة وتفعيل الموظف.' : 'After installing, open Workforce to add knowledge and activate the employee.')}</p>
    </div>
    <h3 class="section-title">${esc(isAr() ? 'التقييمات' : 'Reviews')}</h3>
    <div class="grid cols-2">
      <div class="card">${(d.reviews || []).map((r) => `<p style="margin:0 0 4px"><strong>★ ${esc(r.rating)}</strong> ${esc(r.title || '')}</p><p>${esc(r.comment || '')}</p><hr style="border-color:var(--line)">`).join('') || `<p>${esc(t('noData'))}</p>`}</div>
      <div class="card"><h3>${esc(isAr() ? 'أضف تقييمك' : 'Add your review')}</h3>
        <label><span>${isAr() ? 'التقييم (1-5)' : 'Rating (1-5)'}</span><input id="revRating" type="number" min="1" max="5" value="5" /></label>
        <label><span>${isAr() ? 'تعليق' : 'Comment'}</span><textarea id="revComment"></textarea></label>
        <button class="btn" id="revBtn" type="button">${esc(isAr() ? 'نشر التقييم' : 'Publish review')}</button></div>
    </div>`;
  $('#backStore').onclick = () => navigate('store');
  $('#installBtn').onclick = async () => {
    try {
      const kind = $('#instKind') ? $('#instKind').value : 'digital_employee';
      const r = await api(`/api/store/templates/${encodeURIComponent(slug)}/install`, { method: 'POST', body: { name: $('#instName').value, monthly_budget: Number($('#instBudget').value || 0), kind, crm_connected: kind === 'ai_agent' ? 1 : ($('#instCrm') && $('#instCrm').checked ? 1 : 0) } });
      toast(isAr() ? 'تم تثبيت الموظف الرقمي بنجاح' : 'Digital employee installed', 'ok');
      const dest = r.agent && r.agent.kind === 'ai_agent' ? 'ai-agents' : 'workforce';
      state.route = dest; navigate(dest);
    } catch (e) { toast(e.message, 'err'); }
  };
  $('#revBtn').onclick = async () => {
    try {
      await api(`/api/store/templates/${encodeURIComponent(slug)}/reviews`, { method: 'POST', body: { rating: Number($('#revRating').value), comment: $('#revComment').value } });
      toast(t('saved'), 'ok'); render();
    } catch (e) { toast(e.message, 'err'); }
  };
}

/* =============== Agent helpers =============== */
async function loadAgents() {
  const d = await api('/api/workforce/agents');
  return d.items || [];
}
function agentOptions(agents, val) {
  return `<option value="">${esc(isAr() ? 'اختر موظفاً رقمياً…' : 'Select a digital employee…')}</option>` + agents.map((a) => `<option value="${esc(a.id)}" ${a.id === val ? 'selected' : ''}>${esc(a.name)} — ${esc(a.status)}</option>`).join('');
}
function testChatHtml(prefix, agents) {
  return `<div class="card">
    <h3>${esc(isAr() ? 'اختبار الموظف (محادثة تجريبية)' : 'Employee test chat')}</h3>
    <div class="grid cols-2">
      <label><span>${esc(isAr() ? 'الموظف' : 'Employee')}</span><select id="${prefix}Agent">${agentOptions(agents)}</select></label>
      <label><span>${esc(isAr() ? 'معرّف العميل (هاتف/بريد)' : 'Customer identifier (phone/email)')}</span><input id="${prefix}Cust" value="+967700000000" /></label>
    </div>
    <div class="chat-log" id="${prefix}Log" style="margin:10px 0"></div>
    <div style="display:flex;gap:8px"><input id="${prefix}Msg" placeholder="${esc(isAr() ? 'اكتب رسالة عميل… مثال: لدي مشكلة في طلبي' : 'Type a customer message… e.g. I have a problem with my order')}" /><button class="btn primary" id="${prefix}Send" type="button">${esc(t('send'))}</button></div>
    <p class="hint">${esc(isAr() ? 'ينفّذ الموظف أدوات حقيقية داخل CRM (تذاكر، عملاء محتملون، مواعيد…) مع فحوص صلاحيات وموافقات.' : 'The employee executes real CRM tools (tickets, leads, appointments…) with permission checks and approvals.')}</p>
  </div>`;
}
function wireTestChat(prefix, mode) {
  const sendBtn = $('#' + prefix + 'Send'), msg = $('#' + prefix + 'Msg'), log = $('#' + prefix + 'Log');
  async function doSend() {
    const agentId = $('#' + prefix + 'Agent').value;
    const text = msg.value.trim();
    if (!agentId) return toast(isAr() ? 'اختر موظفاً أولاً' : 'Select an employee first', 'err');
    if (!text) return;
    const cust = $('#' + prefix + 'Cust').value.trim() || 'web-visitor';
    log.innerHTML += `<div class="msg user">${esc(text)}</div>`;
    msg.value = '';
    log.scrollTop = log.scrollHeight;
    try {
      let r;
      if (mode === 'connect') r = await api('/api/connect/test-message', { method: 'POST', body: { agent_id: agentId, customer_identifier: cust, text, channel: 'test' } });
      else r = await api(`/api/workforce/agents/${agentId}/test`, { method: 'POST', body: { message: text, customer_identifier: cust } });
      const tools = (r.toolsUsed || []).map((x) => x.tool + (x.pendingApproval ? ' ⏳' : '') + (x.ok === false ? ' ✖' : '')).join(', ');
      log.innerHTML += `<div class="msg bot">${esc(r.reply)}<span class="meta">${esc(r.intent)} · ${esc(tools || '—')}${r.delivery ? ' · ' + esc(r.delivery.status) : ''}</span></div>`;
    } catch (e) {
      log.innerHTML += `<div class="msg bot">${esc(e.message)}</div>`;
    }
    log.scrollTop = log.scrollHeight;
  }
  sendBtn.onclick = doSend;
  msg.addEventListener('keydown', (e) => { if (e.key === 'Enter') doSend(); });
}

/* =============== Studio =============== */
async function viewStudio(v) {
  const [agents, toolsD] = await Promise.all([loadAgents(), api('/api/workforce/tools')]);
  const tools = toolsD.items || [];
  const rows = agents.map((a) => `<tr><td><strong>${esc(a.name)}</strong><div class="hint">${esc(a.template_slug || (isAr() ? 'مخصص' : 'Custom'))}</div></td><td>${badge(a.status)} <span class="badge">${esc(a.kind === 'ai_agent' ? (isAr() ? 'وكيل CRM' : 'AI Agent') : (isAr() ? 'موظف رقمي' : 'Digital Employee'))}</span> ${a.kind === 'ai_agent' || a.crm_connected === 0 ? '' : `<span class="badge">${esc(isAr() ? 'CRM متصل' : 'CRM connected')}</span>`} ${a.crm_connected === 0 ? `<span class="badge">${esc(isAr() ? 'مستقل — بدون CRM' : 'Independent — no CRM')}</span>` : ''}</td><td>${esc(((a.tool_overrides || []).length) || '—')}</td><td>${esc(a.used_budget || 0)}</td>
    <td><div class="row-actions"><button class="btn sm" data-cfg="${a.id}">${esc(isAr() ? 'إعداد' : 'Configure')}</button><button class="btn sm ghost" data-kb="${a.id}">${isAr() ? 'معرفة' : 'Knowledge'}</button></div></td></tr>`).join('');
  v.innerHTML = `
    <div class="grid cols-2">
      <div class="card"><h3>${esc(isAr() ? 'إنشاء موظف من الصفر' : 'Create employee from scratch')}</h3>
        <label><span>${esc(isAr() ? 'اسم الموظف' : 'Employee name')}</span><input id="stName" placeholder="${esc(isAr() ? 'مثال: مساعد حجوزات المطعم' : 'e.g. Restaurant Booking Assistant')}"></label>
        <label><span>${esc(isAr() ? 'تعليمات النظام' : 'System instruction')}</span><textarea id="stInstr"></textarea></label>
        <label><span>${esc(isAr() ? 'الميزانية الشهرية ($)' : 'Monthly budget ($)')}</span><input id="stBudget" type="number" min="0" value="0"></label>
        <div class="grid cols-2">
          <label><span>${esc(isAr() ? 'مزود الذكاء' : 'AI provider')}</span><select id="stProvider"><option value="rules">rules (built-in)</option><option value="openai">openai-compatible</option></select></label>
          <label><span>${esc(isAr() ? 'النموذج' : 'Model')}</span><input id="stModel" placeholder="gpt-4o-mini"></label>
        </div>
        <label><span>${esc(isAr() ? 'سياسة الموافقات' : 'Approval policy')}</span><select id="stPolicy"><option value="sensitive">${esc(isAr() ? 'موافقة بشرية للإجراءات الحساسة' : 'Human approval for sensitive actions')}</option><option value="auto">${esc(isAr() ? 'تنفيذ تلقائي (موثوق)' : 'Auto-execute (trusted)')}</option></select></label>
        <div class="grid cols-2">
          <label><span>${esc(isAr() ? 'نوع الموظف' : 'Employee type')}</span><select id="stKind"><option value="digital_employee">${esc(isAr() ? 'موظف رقمي (مستقل)' : 'Digital Employee (independent)')}</option><option value="ai_agent">${esc(isAr() ? 'وكيل ذكاء اصطناعي داخلي (CRM)' : 'AI Agent (inside CRM)')}</option></select></label>
          <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="stCrm" checked style="width:auto"><span style="margin:0">${esc(isAr() ? 'متصل بـ ENJAZ CRM' : 'Connected to ENJAZ CRM')}</span></label>
        </div>
        <p class="hint">${esc(isAr() ? 'الموظف الرقمي غير المتصل يعمل باستقلالية تامة دون أي وصول لـ CRM. الوكلاء الداخليون يعملون داخل بيانات CRM دائماً.' : 'An unconnected digital employee works fully independently with no CRM access. Internal AI agents always work inside CRM data.')}</p>
        <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="stMemory" checked style="width:auto"><span style="margin:0">${esc(isAr() ? 'تفعيل ذاكرة المحادثة' : 'Enable conversation memory')}</span></label>
        <p class="hint" style="margin-top:8px">${esc(isAr() ? 'الصلاحيات والأدوات المفعّلة' : 'Enabled permissions & tools')}</p>
        <div class="grid cols-2" style="max-height:190px;overflow:auto">
          ${tools.map((x) => `<label style="display:flex;gap:8px;align-items:center;margin:0"><input type="checkbox" class="stTool" value="${esc(x.name)}" style="width:auto" ${x.sensitive ? '' : 'checked'}><span>${esc(x.name)} <span class="hint">(${esc(x.permission)})</span></span></label>`).join('')}
        </div>
        <div style="margin-top:14px"><button class="btn primary" id="stCreate" type="button">＋ ${esc(isAr() ? 'إنشاء الموظف' : 'Create employee')}</button></div>
      </div>
      <div>${testChatHtml('st', agents)}</div>
    </div>
    <h3 class="section-title">${esc(isAr() ? 'موظفوك (استوديو)' : 'Your employees (Studio)')}</h3>
    <div class="table-wrap"><table><thead><tr><th>${esc(isAr() ? 'الموظف' : 'Employee')}</th><th>${esc(t('status'))}</th><th>${esc(isAr() ? 'أدوات' : 'Tools')}</th><th>${esc(isAr() ? 'مستخدم ($)' : 'Used ($)')}</th><th>${esc(t('actions'))}</th></tr></thead><tbody>${rows || emptyRow(5)}</tbody></table></div>`;
  wireTestChat('st', 'studio');
  $('#stCreate').onclick = async () => {
    const name = $('#stName').value.trim();
    if (!name) return toast(isAr() ? 'أدخل اسم الموظف' : 'Enter an employee name', 'err');
    const checkedNames = new Set($$('.stTool').filter((c) => c.checked).map((c) => c.value));
    const toolOverrides = [...checkedNames];
    const derivedPermissions = [...new Set(tools.filter((x) => checkedNames.has(x.name)).map((x) => x.permission))];
    const autoApproveTools = $('#stPolicy').value === 'auto' ? tools.filter((x) => x.sensitive && checkedNames.has(x.name)).map((x) => x.name) : [];
    try {
      await api('/api/workforce/agents', { method: 'POST', body: {
        name, kind: $('#stKind').value, crm_connected: $('#stKind').value === 'ai_agent' ? 1 : ($('#stCrm').checked ? 1 : 0),
        config: {
          instructions: $('#stInstr').value, channels: ['web_chat', 'test'], language: state.locale,
          ai_provider: $('#stProvider').value, ai_model: $('#stModel').value.trim() || undefined,
          approval_policy: $('#stPolicy').value, autoApproveTools,
          memory_enabled: $('#stMemory').checked,
        },
        permissions: derivedPermissions.length ? derivedPermissions : ['knowledge:read'],
        tool_overrides: toolOverrides, monthly_budget: Number($('#stBudget').value || 0),
      }});
      toast(isAr() ? 'تم إنشاء الموظف — فعّله من «القوة العاملة»' : 'Employee created — activate it from Workforce', 'ok');
      render();
    } catch (e) { toast(e.message, 'err'); }
  };
  $$('[data-cfg]', v).forEach((b) => b.onclick = () => openAgentConfig(agents.find((a) => a.id === b.dataset.cfg), tools));
  $$('[data-kb]', v).forEach((b) => b.onclick = () => openKnowledge(b.dataset.kb));
}
function openAgentConfig(agent, tools) {
  if (!agent) return;
  const all = tools && tools.length ? tools : [];
  const html = `
    ${fld(isAr() ? 'الاسم' : 'Name', inp('name', agent.name))}
    ${fld(isAr() ? 'الميزانية الشهرية ($)' : 'Monthly budget ($)', inp('monthly_budget', agent.monthly_budget, 'number'))}
    ${fld(isAr() ? 'تعليمات النظام' : 'System instructions', `<textarea name="instructions">${esc((agent.config || {}).instructions || '')}</textarea>`)}
    ${fld(isAr() ? 'مزود الذكاء' : 'AI provider', sel('ai_provider', [{ v: 'rules', l: 'rules (built-in)' }, { v: 'openai', l: 'openai-compatible' }], (agent.config || {}).ai_provider || 'rules'))}
    ${fld(isAr() ? 'النموذج' : 'Model', inp('ai_model', (agent.config || {}).ai_model || ''))}
    ${fld(isAr() ? 'سياسة الموافقات' : 'Approval policy', sel('approval_policy', [{ v: 'sensitive', l: isAr() ? 'موافقة بشرية للإجراءات الحساسة' : 'Human approval for sensitive actions' }, { v: 'auto', l: isAr() ? 'تنفيذ تلقائي' : 'Auto-execute' }], ((agent.config || {}).autoApproveTools || []).length ? 'auto' : 'sensitive'))}
    ${fld(isAr() ? 'الذاكرة' : 'Memory', `<label style="display:flex;gap:8px;align-items:center;margin:0"><input type="checkbox" name="memory_enabled" style="width:auto" ${(agent.config || {}).memory_enabled === false ? '' : 'checked'}><span>${esc(isAr() ? 'تفعيل ذاكرة المحادثة' : 'Enable conversation memory')}</span></label>`)}
    ${fld(isAr() ? 'الصلاحيات (كل سطر صلاحية، * = الكل)' : 'Permissions (one per line, * = all)', `<textarea name="permissions">${esc((agent.permissions || []).join('\n'))}</textarea>`)}
    <p class="hint">${esc(isAr() ? 'الأدوات المتاحة في القالب/الإعداد' : 'Tools available to this employee')}: ${(agent.tool_overrides || []).map((x) => `<span class="badge">${esc(x)}</span>`).join(' ')}</p>
    ${all.length ? `<p class="hint">${esc(isAr() ? 'كل الأدوات' : 'All tools')}: ${all.map((x) => `<span class="badge">${esc(x.name)}</span>`).join(' ')}</p>` : ''}`;
  formModal((isAr() ? 'إعداد: ' : 'Configure: ') + agent.name, html, async (fd) => {
    const body = {
      name: fd.get('name'),
      monthly_budget: Number(fd.get('monthly_budget') || 0),
      permissions: String(fd.get('permissions') || '').split('\n').map((s) => s.trim()).filter(Boolean),
      config: {
        ...(agent.config || {}),
        instructions: fd.get('instructions'),
        ai_provider: fd.get('ai_provider'),
        ai_model: fd.get('ai_model') || undefined,
        approval_policy: fd.get('approval_policy'),
        autoApproveTools: fd.get('approval_policy') === 'auto' ? all.filter((x) => x.sensitive).map((x) => x.name) : [],
        memory_enabled: !!fd.get('memory_enabled'),
      },
    };
    await api(`/api/workforce/agents/${agent.id}`, { method: 'PATCH', body });
    toast(t('saved'), 'ok'); render();
  });
}
function openKnowledge(agentId) {
  formModal(isAr() ? 'إضافة مصدر معرفة' : 'Add knowledge source', `
    ${fld(isAr() ? 'الاسم' : 'Name', inp('name', ''))}
    ${fld(isAr() ? 'النوع' : 'Type', sel('type', ['faq', 'policy', 'product', 'hours', 'document', 'custom'].map((x) => ({ v: x, l: x }))))}
    ${fld(isAr() ? 'ملف (txt/md/json/csv — حتى 512KB)' : 'File (txt/md/json/csv — up to 512KB)', '<input type="file" name="kbfile" accept=".txt,.md,.json,.csv,.log">')}
    ${fld(isAr() ? 'أو محتوى نصي' : 'Or text content', '<textarea name="content"></textarea>')}`,
    async (fd) => {
      const file = fd.get('kbfile');
      if (file && file.size > 0) {
        if (file.size > 512 * 1024) throw new Error(isAr() ? 'الملف يتجاوز 512KB' : 'File exceeds 512KB');
        const bytes = new Uint8Array(await file.arrayBuffer());
        let bin = '';
        for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        await api('/api/workforce/knowledge/upload', { method: 'POST', body: {
          agent_id: agentId, name: fd.get('name') || file.name, filename: file.name, mime: file.type, content_base64: btoa(bin),
        }});
      } else {
        const text = String(fd.get('content') || '').trim();
        if (!text) throw new Error(isAr() ? 'أضف نصاً أو اختر ملفاً' : 'Add text or choose a file');
        await api('/api/workforce/knowledge', { method: 'POST', body: { agent_id: agentId, name: fd.get('name'), type: fd.get('type'), content: text } });
      }
      toast(t('saved'), 'ok');
    });
}


/* =============== AI Agents (internal, CRM-operating) =============== */
async function viewAiAgents(v) {
  const [agentsD, templatesD] = await Promise.all([
    api('/api/workforce/agents?kind=ai_agent'),
    api('/api/store/templates').catch(() => ({ items: [] })),
  ]);
  const agents = agentsD.items || [];
  const templates = templatesD.items || [];
  const rows = agents.map((a) => `<tr><td><strong>${esc(a.name)}</strong><div class="hint">${esc(a.template_slug || '')}</div></td>
    <td>${badge(a.status)}</td><td class="mono">${esc(a.version || 'v1')}</td>
    <td><div class="row-actions">
      <button class="btn sm primary" data-task="${a.id}">${esc(isAr() ? 'تشغيل مهمة' : 'Run task')}</button>
      <button class="btn sm" data-eval="${a.id}">${esc(isAr() ? 'تقييم' : 'Evaluate')}</button>
      <button class="btn sm ghost" data-vers="${a.id}">${esc(isAr() ? 'الإصدارات' : 'Versions')}</button>
      ${a.status === 'activated'
        ? `<button class="btn sm ghost" data-pause="${a.id}">${esc(isAr() ? 'إيقاف مؤقت' : 'Pause')}</button>`
        : `<button class="btn sm ghost" data-act="${a.id}">${esc(isAr() ? 'تفعيل' : 'Activate')}</button>`}
    </div></td></tr>`).join('');
  v.innerHTML = `
    <div class="card" style="margin-bottom:16px"><h3>🤖 ${esc(isAr() ? 'وكلاء ذكاء اصطناعي داخليون' : 'Internal AI Agents')}</h3>
      <p class="hint">${esc(isAr()
        ? 'يعمل هؤلاء الوكلاء داخل بيانات CRM الخاصة بك: يحلّلون خط المبيعات، ينشئون مهام متابعة، ويحدّثون الفرص — بصلاحيات الأدوات وموافقات بشرية للإجراءات الحساسة، مع أثر تنفيذ كامل. لا يُبلَّغ عن اكتمال أي عملية إلا بعد نجاحها فعلياً.'
        : 'These agents operate inside your CRM data: they analyze the pipeline, create follow-up tasks and update opportunities — under tool permissions and human approvals for sensitive actions, with a full execution trace. No operation is reported complete unless it actually succeeded.')}</p>
    </div>
    <div class="grid cols-2">
      <div class="card"><h3>${esc(isAr() ? 'إنشاء وكيل داخلي' : 'Create internal agent')}</h3>
        <label><span>${esc(isAr() ? 'الاسم' : 'Name')}</span><input id="aaName" placeholder="${esc(isAr() ? 'محلّل خط المبيعات' : 'Pipeline Analyst')}"></label>
        <label><span>${esc(isAr() ? 'القالب (اختياري)' : 'Template (optional)')}</span><select id="aaTemplate"><option value="">${esc(isAr() ? 'بدون قالب' : 'No template')}</option>${templates.map((x) => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</select></label>
        <label><span>${esc(isAr() ? 'التعليمات' : 'Instructions')}</span><textarea id="aaInstr"></textarea></label>
        <label><span>${esc(isAr() ? 'الصلاحيات (كل سطر صلاحية)' : 'Permissions (one per line)')}</span><textarea id="aaPerms" rows="3">crm:read
report:generate
knowledge:read</textarea></label>
        <button class="btn primary" id="aaCreate" type="button">＋ ${esc(isAr() ? 'إنشاء الوكيل' : 'Create agent')}</button>
        <p class="hint" style="margin-top:8px">${esc(isAr() ? 'فعّله بعد الإنشاء لتشغيل المهام الداخلية.' : 'Activate it after creation to run internal tasks.')}</p>
      </div>
      <div>
        <h3 class="section-title" style="margin-top:0">${esc(isAr() ? 'الوكلاء الداخليون' : 'Internal agents')}</h3>
        <div class="table-wrap"><table><thead><tr><th>${esc(isAr() ? 'الوكيل' : 'Agent')}</th><th>${esc(t('status'))}</th><th>${esc(isAr() ? 'الإصدار' : 'Version')}</th><th>${esc(t('actions'))}</th></tr></thead><tbody>${rows || emptyRow(4)}</tbody></table></div>
      </div>
    </div>`;
  $('#aaCreate').onclick = async () => {
    const name = $('#aaName').value.trim();
    if (!name) return toast(isAr() ? 'أدخل اسم الوكيل' : 'Enter an agent name', 'err');
    try {
      const body = {
        name, kind: 'ai_agent', crm_connected: 1,
        config: { instructions: $('#aaInstr').value, channels: ['internal'], language: state.locale },
        permissions: $('#aaPerms').value.split('\n').map((x) => x.trim()).filter(Boolean),
      };
      const tpl = $('#aaTemplate').value;
      if (tpl) body.template_id = tpl;
      await api('/api/workforce/agents', { method: 'POST', body });
      toast(isAr() ? 'تم إنشاء الوكيل' : 'Agent created', 'ok'); render();
    } catch (e) { toast(e.message, 'err'); }
  };
  $$('[data-act]', v).forEach((b) => b.onclick = async () => { await api(`/api/workforce/agents/${b.dataset.act}/activate`, { method: 'POST', body: {} }); toast(t('saved'), 'ok'); render(); });
  $$('[data-pause]', v).forEach((b) => b.onclick = async () => { await api(`/api/workforce/agents/${b.dataset.pause}/pause`, { method: 'POST', body: {} }); toast(t('saved'), 'ok'); render(); });
  $$('[data-task]', v).forEach((b) => b.onclick = () => openAgentTask(b.dataset.task));
  $$('[data-eval]', v).forEach((b) => b.onclick = () => openAgentEval(b.dataset.eval));
  $$('[data-vers]', v).forEach((b) => b.onclick = async () => {
    const d = await api(`/api/workforce/agents/${b.dataset.vers}/versions`);
    const items = (d.items || []).map((x) => `<div style="border-bottom:1px solid var(--border,#e5e7eb);padding:6px 0"><strong>${esc(x.version)}</strong> <span class="hint">${esc(fmtDate(x.created_at))}</span></div>`).join('') || `<p class="hint">${esc(isAr() ? 'لا توجد إصدارات محفوظة بعد — بدّل إعدادات الوكيل لحفظ إصدار.' : 'No snapshots yet — change the agent config to save a version.')}</p>`;
    openModal(`<h3>${esc(isAr() ? 'إصدارات الوكيل' : 'Agent versions')} — ${esc(d.current_version || '')}</h3>${items}<div class="modal-foot"><button class="btn" id="mClose">${esc(t('close'))}</button></div>`);
    $('#mClose').onclick = closeModal;
  });
}
function openAgentTask(agentId) {
  formModal(isAr() ? 'تشغيل مهمة داخلية' : 'Run internal task', `
    ${fld(isAr() ? 'الهدف' : 'Objective', `<textarea name="objective">${esc(isAr() ? 'حلل خط المبيعات وأنشئ مهام متابعة للصفقات المعرّضة للخطر' : 'Analyze the sales pipeline and create follow-up tasks for at-risk deals')}</textarea>`)}
    <p class="hint">${esc(isAr() ? 'مثال مدعوم: تحليل خط المبيعات + مهام متابعة للصفقات المتعثرة. الإجراءات الحساسة قد تنتظر موافقتك.' : 'Supported example: pipeline analysis + follow-up tasks for at-risk deals. Sensitive actions may wait for your approval.')}</p>`,
    async (fd) => {
      const r = await api(`/api/workforce/agents/${agentId}/task`, { method: 'POST', body: { objective: String(fd.get('objective') || '') } }).catch((e) => ({ status: 'error', summary: e.message, steps: [] }));
      const steps = (r.steps || []).map((x) => `<div>${x.ok ? '✓' : '✗'} <span class="mono">${esc(x.tool)}</span> ${x.pendingApproval ? '<span class="badge">pending approval</span>' : ''} ${x.error ? `<span class="hint">${esc(x.error)}</span>` : ''}</div>`).join('');
      openModal(`<h3>${esc(isAr() ? 'نتيجة المهمة' : 'Task result')} — ${esc(r.status || '')}</h3><p>${esc(r.summary || '')}</p>${steps}<div class="modal-foot"><button class="btn" id="mClose">${esc(t('close'))}</button></div>`);
      $('#mClose').onclick = closeModal;
      render();
    });
}
function openAgentEval(agentId) {
  formModal(isAr() ? 'تقييم الوكيل' : 'Evaluate agent', `
    ${fld(isAr() ? 'حالات الاختبار (JSON)' : 'Test cases (JSON)', `<textarea name="cases" rows="6">[{"input": "The service is broken and I need help", "expect_intent": "support_issue"}]</textarea>`)}
    <p class="hint">${esc(isAr() ? 'كل حالة: نص + نية متوقعة و/أو أداة متوقعة. التشغيل لا يرسل أي شيء للعملاء.' : 'Each case: text + expected intent and/or tool. Runs send nothing to customers.')}</p>`,
    async (fd) => {
      let cases; try { cases = JSON.parse(String(fd.get('cases') || '[]')); } catch (e) { throw new Error(isAr() ? 'JSON غير صالح' : 'Invalid JSON'); }
      const r = await api(`/api/workforce/agents/${agentId}/evaluate`, { method: 'POST', body: { cases } });
      const rows = (r.results || []).map((x) => `<div>${x.pass ? '✓' : '✗'} <strong>${esc(x.intent)}</strong> <span class="hint">${esc(x.detail || '')}</span></div>`).join('');
      openModal(`<h3>${esc(isAr() ? 'نتائج التقييم' : 'Evaluation results')} — ${esc(String(r.passed))}/${esc(String(r.total))}</h3>${rows}<div class="modal-foot"><button class="btn" id="mClose">${esc(t('close'))}</button></div>`);
      $('#mClose').onclick = closeModal;
    });
}

/* =============== Workforce =============== */
async function viewWorkforce(v) {
  const [agents, execs, approvals, threads, stats, membersD] = await Promise.all([
    loadAgents(), api('/api/workforce/executions?limit=30'), api('/api/workforce/approvals'), api('/api/workforce/threads'),
    api('/api/workforce/stats').catch(() => ({ items: [] })),
    api('/api/orgs/current/members').catch(() => ({ items: [] })),
  ]);
  const orgMembers = membersD.items || [];
  const memberName = (id) => { const m = orgMembers.find((x) => x.user_id === id || x.id === id); return m ? (m.name || m.email || id) : (id || '—'); };
  const agentRows = agents.map((a) => `<tr><td><strong>${esc(a.name)}</strong><div class="hint">${esc(a.template_name || a.template_slug || '')}</div></td><td>${badge(a.status)}</td><td>${esc(a.used_budget || 0)} / ${esc(a.monthly_budget || 0)}</td>
    <td><div class="row-actions">
      ${a.status !== 'activated' && a.status !== 'paused' ? `<button class="btn sm primary" data-act="${a.id}">${esc(t('activate'))}</button>` : ''}
      ${a.status === 'activated' ? `<button class="btn sm" data-pause="${a.id}">${esc(isAr() ? 'إيقاف مؤقت' : 'Pause')}</button>` : ''}
      ${a.status === 'paused' ? `<button class="btn sm primary" data-resume="${a.id}">${esc(isAr() ? 'استئناف' : 'Resume')}</button>` : ''}
      ${a.status === 'activated' || a.status === 'paused' ? `<button class="btn sm danger" data-sus="${a.id}">${esc(t('suspend'))}</button>` : ''}
      <button class="btn sm ghost" data-view="${a.id}">${esc(t('view'))}</button>
    </div></td></tr>`).join('');
  const execRows = (execs.items || []).map((e) => `<tr><td>${esc(fmtDate(e.created_at))}</td><td>${esc(e.intent || '—')}</td><td>${esc(e.status)}</td><td>${esc((JSON.parse(e.tools_used || '[]'))).map((x) => x.tool).join(', ') || '—'}</td><td>${esc(e.cost || 0)}</td></tr>`).join('');
  const apprRows = (approvals.items || []).filter((a) => a.status === 'pending').map((a) => {
    let payload = {}; try { payload = JSON.parse(a.payload || '{}'); } catch (e) {}
    return `<tr><td>${esc(fmtDate(a.created_at))}</td><td>${esc(a.type)}</td><td class="mono">${esc(payload.tool || payload.reason || '')}</td><td><div class="row-actions"><button class="btn sm primary" data-approve="${a.id}">${esc(t('approve'))}</button><button class="btn sm danger" data-reject="${a.id}">${esc(t('reject'))}</button></div></td></tr>`;
  }).join('');
  const threadRows = (threads.items || []).map((th) => `<tr><td class="mono">${esc(th.customer_identifier || '')}</td><td>${esc(th.channel || '')}</td><td>${badge(th.status)} ${th.priority && th.priority !== 'normal' ? badge(th.priority) : ''}</td><td>${esc(memberName(th.assigned_member_id))}</td><td>${esc(fmtDate(th.last_message_at))}</td><td><button class="btn sm" data-thread="${th.id}">${esc(t('view'))}</button></td></tr>`).join('');
  v.innerHTML = `
    <h3 class="section-title">🎛 ${esc(isAr() ? 'دليل الموظفين الرقميين' : 'Digital employee directory')}</h3>
    <div class="table-wrap"><table><thead><tr><th>${esc(isAr() ? 'الموظف' : 'Employee')}</th><th>${esc(t('status'))}</th><th>${esc(isAr() ? 'الميزانية (مستخدم/الحد)' : 'Budget (used/limit)')}</th><th>${esc(t('actions'))}</th></tr></thead><tbody>${agentRows || emptyRow(4)}</tbody></table></div>
    <h3 class="section-title">✔ ${esc(isAr() ? 'طلبات الموافقة المعلّقة' : 'Pending approvals')}</h3>
    <div class="table-wrap"><table><thead><tr><th>${esc(isAr() ? 'الوقت' : 'Time')}</th><th>${esc(isAr() ? 'النوع' : 'Type')}</th><th>${esc(isAr() ? 'التفاصيل' : 'Detail')}</th><th>${esc(t('actions'))}</th></tr></thead><tbody>${apprRows || emptyRow(4)}</tbody></table></div>
    <h3 class="section-title">📊 ${esc(isAr() ? 'أداء الموظفين (من سجلات التنفيذ الحقيقية)' : 'Employee performance (from real execution records)')}</h3>
    <div class="table-wrap"><table><thead><tr><th>${esc(isAr() ? 'الموظف' : 'Employee')}</th><th>${esc(isAr() ? 'تنفيذات' : 'Executions')}</th><th>${esc(isAr() ? 'نسبة النجاح' : 'Success rate')}</th><th>${esc(isAr() ? 'متوسط المدة' : 'Avg duration')}</th><th>${esc(isAr() ? 'التكلفة الكلية' : 'Total cost')}</th><th>${esc(isAr() ? 'آخر تنفيذ' : 'Last run')}</th></tr></thead><tbody>${(stats.items || []).map((x) => `<tr><td>${esc(x.agent_name)}</td><td>${esc(x.executions)}</td><td>${x.success_rate === null ? '—' : esc(x.success_rate) + '%'}</td><td>${esc(Math.round(Number(x.avg_duration_ms || 0)))}ms</td><td>${esc(x.total_cost || 0)}</td><td>${esc(fmtDate(x.last_execution_at))}</td></tr>`).join('') || emptyRow(6)}</tbody></table></div>
    <div class="grid cols-2" style="margin-top:22px">
      <div><h3 class="section-title">🧾 ${esc(isAr() ? 'سجل التنفيذ' : 'Execution history')}</h3>
        <div class="table-wrap"><table><thead><tr><th>${esc(isAr() ? 'الوقت' : 'Time')}</th><th>${esc(isAr() ? 'النية' : 'Intent')}</th><th>${esc(t('status'))}</th><th>${esc(isAr() ? 'الأدوات' : 'Tools')}</th><th>${esc(isAr() ? 'التكلفة' : 'Cost')}</th></tr></thead><tbody>${execRows || emptyRow(5)}</tbody></table></div></div>
      <div><h3 class="section-title">💬 ${esc(isAr() ? 'المحادثات' : 'Conversations')}</h3>
        <div class="table-wrap"><table><thead><tr><th>${esc(isAr() ? 'العميل' : 'Customer')}</th><th>${esc(isAr() ? 'القناة' : 'Channel')}</th><th>${esc(t('status'))}</th><th>${esc(isAr() ? 'المُسندة إلى' : 'Assigned to')}</th><th>${esc(isAr() ? 'آخر رسالة' : 'Last message')}</th><th></th></tr></thead><tbody>${threadRows || emptyRow(6)}</tbody></table></div></div>
    </div>`;
  $$('[data-act]', v).forEach((b) => b.onclick = async () => { await api(`/api/workforce/agents/${b.dataset.act}/activate`, { method: 'POST', body: {} }); toast(t('saved'), 'ok'); render(); });
  $$('[data-sus]', v).forEach((b) => b.onclick = async () => { await api(`/api/workforce/agents/${b.dataset.sus}/suspend`, { method: 'POST', body: {} }); toast(t('saved'), 'ok'); render(); });
  $$('[data-pause]', v).forEach((b) => b.onclick = async () => { await api(`/api/workforce/agents/${b.dataset.pause}/pause`, { method: 'POST', body: {} }); toast(t('saved'), 'ok'); render(); });
  $$('[data-resume]', v).forEach((b) => b.onclick = async () => { await api(`/api/workforce/agents/${b.dataset.resume}/resume`, { method: 'POST', body: {} }); toast(t('saved'), 'ok'); render(); });
  $$('[data-view]', v).forEach((b) => b.onclick = async () => {
    const a = agents.find((x) => x.id === b.dataset.view);
    if (!a) return;
    openModal(`<h3>${esc(a.name)}</h3><dl class="kv">
      <dt>${esc(t('status'))}</dt><dd>${badge(a.status)}</dd>
      <dt>${esc(isAr() ? 'القالب' : 'Template')}</dt><dd>${esc(a.template_name || a.template_slug || '—')}</dd>
      <dt>${esc(isAr() ? 'الإصدار' : 'Version')}</dt><dd>${esc(a.version || '—')}</dd>
      <dt>${esc(isAr() ? 'الصلاحيات' : 'Permissions')}</dt><dd>${(a.permissions || []).map((x) => `<span class="badge">${esc(x)}</span>`).join(' ')}</dd>
      <dt>${esc(isAr() ? 'الأدوات' : 'Tools')}</dt><dd>${(a.tool_overrides || []).map((x) => `<span class="badge brand">${esc(x)}</span>`).join(' ')}</dd>
      <dt>${esc(isAr() ? 'الميزانية' : 'Budget')}</dt><dd>${esc(a.used_budget || 0)} / ${esc(a.monthly_budget || 0)}</dd>
      <dt>${esc(isAr() ? 'أُنشئ' : 'Created')}</dt><dd>${esc(fmtDate(a.created_at))}</dd></dl>
      <div class="modal-foot"><button class="btn" id="mClose">${esc(t('close'))}</button></div>`);
    $('#mClose').onclick = closeModal;
  });
  const resolve = async (id, decision) => {
    try {
      const r = await api(`/api/workforce/approvals/${id}/resolve`, { method: 'POST', body: { decision } });
      toast(decision === 'approve' ? (isAr() ? 'تمت الموافقة والتنفيذ' : 'Approved & executed') : (isAr() ? 'تم الرفض' : 'Rejected'), 'ok');
      render();
    } catch (e) { toast(e.message, 'err'); }
  };
  $$('[data-approve]', v).forEach((b) => b.onclick = () => resolve(b.dataset.approve, 'approve'));
  $$('[data-reject]', v).forEach((b) => b.onclick = () => resolve(b.dataset.reject, 'reject'));
  $$('[data-thread]', v).forEach((b) => b.onclick = async () => {
    const tid = b.dataset.thread;
    const d = await api(`/api/workforce/threads/${tid}/messages`);
    const th = d.thread || {};
    const memberOpts = [`<option value="">— ${esc(isAr() ? 'غير مُسندة' : 'Unassigned')} —</option>`]
      .concat(orgMembers.map((m) => `<option value="${esc(m.user_id || m.id)}" ${(th.assigned_member_id === m.user_id || th.assigned_member_id === m.id) ? 'selected' : ''}>${esc(m.name || m.email || '')}</option>`)).join('');
    const notesD = await api(`/api/workforce/threads/${tid}/notes`).catch(() => ({ items: [] }));
    openModal(`<h3>${esc(isAr() ? 'محادثة' : 'Conversation')} — ${esc(th.customer_identifier || '')}</h3>
      <div class="grid cols-3" style="margin-bottom:12px">
        <label><span>${esc(t('status'))}</span><select id="thStatus">${['open', 'pending', 'resolved', 'closed'].map((s) => `<option value="${s}" ${th.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
        <label><span>${esc(isAr() ? 'الأولوية' : 'Priority')}</span><select id="thPriority">${['low', 'normal', 'high', 'urgent'].map((s) => `<option value="${s}" ${(th.priority || 'normal') === s ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
        <label><span>${esc(isAr() ? 'المُسندة إلى' : 'Assigned to')}</span><select id="thAssignee">${memberOpts}</select></label>
      </div>
      <div style="margin-bottom:12px"><button class="btn primary sm" id="thSave" type="button">${esc(isAr() ? 'حفظ الإدارة' : 'Save inbox fields')}</button></div>
      <div class="chat-log">${(d.messages || []).map((m) => `<div class="msg ${m.role === 'user' ? 'user' : 'bot'}">${esc(m.content)}<span class="meta">${esc(m.role)} · ${esc(fmtDate(m.created_at))}</span></div>`).join('') || `<p>${esc(t('noData'))}</p>`}</div>
      <h4 style="margin:16px 0 6px">📝 ${esc(isAr() ? 'ملاحظات داخلية' : 'Internal notes')}</h4>
      <div id="thNotes">${(notesD.items || []).map((n) => `<div class="hint" style="margin-bottom:6px">• ${esc(n.body)} <span class="mono">— ${esc(fmtDate(n.created_at))}</span></div>`).join('') || `<p class="hint">${esc(isAr() ? 'لا ملاحظات بعد.' : 'No notes yet.')}</p>`}</div>
      <form id="thNoteForm" style="display:flex;gap:8px;margin-top:8px">
        <input name="body" required placeholder="${esc(isAr() ? 'أضف ملاحظة داخلية للفريق…' : 'Add an internal note for the team…')}" style="flex:1">
        <button class="btn sm" type="submit">${esc(isAr() ? 'إضافة' : 'Add')}</button>
      </form>
      <div class="modal-foot"><button class="btn" id="mClose">${esc(t('close'))}</button></div>`);
    $('#mClose').onclick = closeModal;
    $('#thSave').onclick = async () => {
      await api(`/api/workforce/threads/${tid}`, { method: 'PATCH', body: { status: $('#thStatus').value, priority: $('#thPriority').value, assigned_member_id: $('#thAssignee').value || null } });
      toast(t('saved'), 'ok'); render();
    };
    $('#thNoteForm').onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      await api(`/api/workforce/threads/${tid}/notes`, { method: 'POST', body: { body: fd.get('body') } });
      toast(t('saved'), 'ok'); closeModal(); render();
    };
  });
}

/* =============== Automation =============== */
const WF_PRESETS = {
  lead: { name_en: 'New lead follow-up', name_ar: 'متابعة عميل محتمل جديد', trigger: { type: 'event', event: 'lead.created' },
    steps: [
      { type: 'create_task', title: 'Call new lead within 1 hour', message: 'A new lead was created. Review and call promptly.' },
      { type: 'notify', title: 'New lead captured', message: 'A new lead entered the CRM.' },
    ] },
  ticket: { name_en: 'Support case triage', name_ar: 'فرز حالات الدعم', trigger: { type: 'event', event: 'ticket.created' },
    steps: [
      { type: 'create_task', title: 'Triage new support case', message: 'Review the new ticket, assign an owner and reply to the customer.' },
    ] },
  approval: { name_en: 'Lead with human approval', name_ar: 'عميل محتمل بموافقة بشرية', trigger: { type: 'manual' },
    steps: [
      { type: 'create_lead', title: 'Capture lead', source: 'approval-flow' },
      { type: 'request_approval', title: 'Approve follow-up', message: 'Approve creating the follow-up task?' },
      { type: 'create_task', title: 'Follow up the approved lead', priority: 'high' },
    ] },
  message: { name_en: 'Customer message follow-up', name_ar: 'متابعة رسالة عميل', trigger: { type: 'event', event: 'message.received' },
    steps: [
      { type: 'create_task', title: 'Review customer conversation', priority: 'normal' },
      { type: 'notify', title: 'New customer message handled', message: 'A digital employee handled a customer message.' },
    ] },
  delegate: { name_en: 'AI-assisted welcome', name_ar: 'ترحيب بمساعدة الذكاء الاصطناعي', trigger: { type: 'event', event: 'lead.created' },
    steps: [
      { type: 'delegate_agent', agent_id: '', message: 'A new customer inquiry arrived. Greet them, understand their need and help or book a follow-up.' },
    ] },
};
async function viewAutomation(v) {
  const [wfs, runs, agents] = await Promise.all([api('/api/automation/workflows'), api('/api/automation/runs?limit=20'), loadAgents()]);
  const rows = (wfs.items || []).map((w) => `<tr><td><strong>${esc(w.name)}</strong><div class="hint">${esc(w.description || '')}</div></td><td class="mono">${esc(JSON.stringify(w.trigger))}</td><td>${badge(w.status)}</td>
    <td><div class="row-actions"><button class="btn sm ghost" data-wfview="${w.id}">${esc(t('view'))}</button><button class="btn sm ghost" data-wfedit="${w.id}">${esc(isAr() ? 'تحرير مرئي' : 'Edit')}</button><button class="btn sm primary" data-wfrun="${w.id}">▶ ${esc(t('run'))}</button><button class="btn sm danger" data-wfdel="${w.id}">${esc(t('delete'))}</button></div></td></tr>`).join('');
  const runRows = (runs.items || []).map((r) => `<tr><td>${esc(fmtDate(r.started_at))}</td><td class="mono">${esc(String(r.workflow_id).slice(0, 14))}…</td><td>${badge(r.status)}</td><td>${r.status === 'running' ? `<button class="btn sm danger" data-runcancel="${r.id}">${esc(isAr() ? 'إلغاء' : 'Cancel')}</button>` : ''}</td></tr>`).join('');
  v.innerHTML = `
    <div class="grid cols-2">
      <div class="card"><h3>${esc(isAr() ? 'منشئ سير العمل' : 'Workflow builder')}</h3>
        <label><span>${esc(isAr() ? 'الاسم' : 'Name')}</span><input id="wfName"></label>
        <label><span>${esc(isAr() ? 'الوصف' : 'Description')}</span><input id="wfDesc"></label>
        <label><span>${esc(isAr() ? 'المحفّز' : 'Trigger')}</span><select id="wfTriggerType">
          <option value="event">${esc(isAr() ? 'حدث CRM (lead.created / ticket.created…)' : 'CRM event (lead.created / ticket.created…)')}</option>
          <option value="manual">${esc(isAr() ? 'يدوي (زر التشغيل)' : 'Manual (Run button)')}</option>
          <option value="schedule">${esc(isAr() ? 'مجدول' : 'Scheduled')}</option>
          <option value="webhook">${esc(isAr() ? 'Webhook خارجي (موقّع HMAC)' : 'External webhook (HMAC-signed)')}</option></select></label>
        <label><span>${esc(isAr() ? 'اسم الحدث / الدقائق للجدولة / سر الـ Webhook' : 'Event name / schedule minutes / webhook secret')}</span><input id="wfEvent" value="lead.created"></label>
        <p class="hint">${esc(isAr() ? 'للمحفّز الخارجي استخدم: POST /api/automation/webhook/{workflowId} مع ترويسات x-enjaz-signature (HMAC-SHA256 للسر أعلاه) و x-enjaz-timestamp و x-enjaz-delivery-id (اختياري، لمنع التكرار).' : 'For the webhook trigger use POST /api/automation/webhook/{workflowId} with headers x-enjaz-signature (HMAC-SHA256 of the secret above), x-enjaz-timestamp and x-enjaz-delivery-id (optional, prevents duplicates).')}</p>
        <label><span>${esc(isAr() ? 'لوحة العقد — انقر لإضافة عقدة، ثم اسحبها واربطها بالعقد الأخرى' : 'Node palette — click to add a node, then drag and link it')}</span>
          <div class="tag-row">
            <button class="btn sm" data-node="create_task" type="button">${esc(isAr() ? 'مهمة' : 'Create task')}</button>
            <button class="btn sm" data-node="create_lead" type="button">${esc(isAr() ? 'عميل محتمل' : 'Create lead')}</button>
            <button class="btn sm" data-node="delegate_agent" type="button">${esc(isAr() ? 'تفويض لموظف' : 'Delegate')}</button>
            <button class="btn sm" data-node="condition" type="button">${esc(isAr() ? 'شرط' : 'Condition')}</button>
            <button class="btn sm" data-node="request_approval" type="button">${esc(isAr() ? 'موافقة بشرية' : 'Human approval')}</button>
            <button class="btn sm" data-node="notify" type="button">${esc(isAr() ? 'إشعار' : 'Notify')}</button>
            <button class="btn sm" data-node="update_record" type="button">${esc(isAr() ? 'تحديث سجل' : 'Update record')}</button>
            <button class="btn sm" data-node="send_webhook" type="button">${esc(isAr() ? 'إرسال لقناة' : 'Send via channel')}</button>
            <button class="btn sm" data-node="call_api" type="button">${esc(isAr() ? 'استدعاء API' : 'Call API')}</button>
            <button class="btn sm" data-node="delay" type="button">${esc(isAr() ? 'تأخير' : 'Delay')}</button>
            <button class="btn sm" data-node="loop" type="button">${esc(isAr() ? 'حلقة (تكرار)' : 'Loop (repeat)')}</button>
          </div></label>
        <div class="wf-toolbar" role="toolbar" aria-label="${esc(isAr() ? 'أدوات اللوحة' : 'Canvas tools')}">
          <button class="btn sm" id="wfZoomOut" type="button" aria-label="${esc(isAr() ? 'تصغير' : 'Zoom out')}">−</button>
          <span id="wfZoomLabel" class="mono" aria-live="polite">100%</span>
          <button class="btn sm" id="wfZoomIn" type="button" aria-label="${esc(isAr() ? 'تكبير' : 'Zoom in')}">＋</button>
          <button class="btn sm" id="wfZoomFit" type="button">${esc(isAr() ? 'ملاءمة الشاشة' : 'Fit')}</button>
          <button class="btn sm" id="wfAutoLayout" type="button">${esc(isAr() ? 'ترتيب تلقائي' : 'Auto-layout')}</button>
          <button class="btn sm" id="wfValidate" type="button">${esc(isAr() ? 'تحقق من المخطط' : 'Validate graph')}</button>
        </div>
        <div id="wfCanvas" class="wf-canvas" tabindex="0" role="application" aria-label="${esc(isAr() ? 'لوحة سير العمل — اسحب العقد لترتيبها، واسحب من منفذ الخروج إلى منفذ الدخول للربط، واستخدم الأسهم لتحريك العقدة المحددة' : 'Workflow canvas — drag nodes to arrange, drag from an output port to an input port to link, arrow keys nudge the selected node')}">
          <div id="wfSizer" class="wf-sizer"><div id="wfWorld" class="wf-world"><svg id="wfEdges" class="wf-edges" aria-hidden="true"></svg><div id="wfNodes" class="wf-nodes"></div></div></div>
        </div>
        <div id="wfValidateResult" class="hint" role="status" style="margin-top:6px"></div>
        <div id="wfNodeConfig"></div>
        <p class="hint" style="margin-top:8px">${esc(isAr() ? 'اسحب العقد لتحريكها، واسحب من منفذ الخروج (أخضر/أحمر للشرط) إلى منفذ الدخول لربطها، وانقر على أي رابط لحذفه. الحلقة تنفّذ خطواتها الفرعية بعدد مرات محدد (بحد أقصى 25). تُحفظ المواضع والروابط مع سير العمل وتنفّذها الخادمية فعلياً.' : 'Drag nodes to move them, drag from an output port (green/red for conditions) to an input port to link, click any link to delete it. A loop repeats its child steps a bounded number of times (max 25). Positions and links are saved with the workflow and executed by the server for real.')}</p>
        <details style="margin-top:8px"><summary>${esc(isAr() ? 'الخطوات كـ JSON متقدم' : 'Steps as advanced JSON')}</summary>
          <label><span>${esc(isAr() ? 'الخطوات (JSON)' : 'Steps (JSON)')}</span><textarea id="wfSteps" rows="7">[]</textarea></label>
          <p class="hint" id="wfJsonError" role="alert" style="color:#b91c1c"></p>
        </details>
        <div class="tag-row" style="margin-bottom:12px">
          <button class="btn sm" data-preset="lead" type="button">${esc(isAr() ? 'قالب: متابعة عميل' : 'Preset: lead follow-up')}</button>
          <button class="btn sm" data-preset="ticket" type="button">${esc(isAr() ? 'قالب: فرز دعم' : 'Preset: ticket triage')}</button>
          <button class="btn sm" data-preset="delegate" type="button">${esc(isAr() ? 'قالب: إسناد لموظف رقمي' : 'Preset: delegate to AI employee')}</button>
          <button class="btn sm" data-preset="approval" type="button">${esc(isAr() ? 'قالب: موافقة بشرية' : 'Preset: human approval')}</button>
          <button class="btn sm" data-preset="message" type="button">${esc(isAr() ? 'قالب: رسالة عميل' : 'Preset: customer message')}</button>
        </div>
        <p class="hint">${esc(isAr() ? 'الموظفون الرقميون المتاحون للإسناد: ' : 'AI employees available for delegation: ')}${agents.map((a) => `<span class="mono">${esc(a.id)}</span> (${esc(a.name)})`).join('، ') || '—'}</p>
        <button class="btn primary" id="wfCreate" type="button">＋ ${esc(isAr() ? 'إنشاء سير العمل' : 'Create workflow')}</button>
      </div>
      <div>
        <h3 class="section-title" style="margin-top:0">${esc(isAr() ? 'سير العمل' : 'Workflows')}</h3>
        <div class="table-wrap"><table><thead><tr><th>${esc(isAr() ? 'الاسم' : 'Name')}</th><th>${esc(isAr() ? 'المحفّز' : 'Trigger')}</th><th>${esc(t('status'))}</th><th>${esc(t('actions'))}</th></tr></thead><tbody>${rows || emptyRow(4)}</tbody></table></div>
        <h3 class="section-title">${esc(isAr() ? 'أحدث التشغيلات' : 'Recent runs')}</h3>
        <div class="table-wrap"><table><thead><tr><th>${esc(isAr() ? 'الوقت' : 'Time')}</th><th>Workflow</th><th>${esc(t('status'))}</th><th></th></tr></thead><tbody>${runRows || emptyRow(4)}</tbody></table></div>
      </div>
    </div>`;
  $$('[data-preset]', v).forEach((b) => b.onclick = () => {
    const p = WF_PRESETS[b.dataset.preset];
    $('#wfName').value = isAr() ? p.name_ar : p.name_en;
    $('#wfTriggerType').value = p.trigger.type === 'event' ? 'event' : p.trigger.type;
    $('#wfEvent').value = p.trigger.event || p.trigger.webhook_secret || '';
    syncStepsArr(p.steps);
  });
  /* ============ Visual workflow builder (canvas) ============
   * The steps array (mirrored in the JSON textarea) is the source of truth.
   * Nodes carry ids + explicit links (next / next_true / next_false) which
   * the server executes for real; x/y are canvas positions saved with the
   * workflow. Legacy step lists (no links) are materialized into a linked
   * chain when loaded here, preserving their sequential/branch semantics. */
  const NODE_TEMPLATES = {
    create_task: { type: 'create_task', title: 'Follow up', priority: 'normal' },
    create_lead: { type: 'create_lead', title: 'New lead', source: 'automation' },
    delegate_agent: { type: 'delegate_agent', agent_id: '', message: 'Handle this inquiry.' },
    condition: { type: 'condition', title: 'Intent is support', check: { field: 'intent', op: 'eq', value: 'support_issue' } },
    request_approval: { type: 'request_approval', title: 'Approval needed', message: 'A human decision is required to continue.' },
    notify: { type: 'notify', title: 'Notification', message: 'Workflow event occurred.' },
    update_record: { type: 'update_record', title: 'Update lead', entity: 'leads', fields: { status: 'working' } },
    send_webhook: { type: 'send_webhook', title: 'Send to channel', integration_id: '', text: 'Hello from ENJAZ Automation' },
    call_api: { type: 'call_api', title: 'Call external API', url: 'https://example.com/hook', method: 'POST', body: { hello: 'world' } },
    delay: { type: 'delay', title: 'Wait 1 second', ms: 1000 },
    loop: { type: 'loop', title: 'Repeat follow-up', times: 3, steps: [{ type: 'create_task', title: 'Repeated follow-up', priority: 'normal' }] },
  };
  const WF_TYPE_EN = { create_task: 'Task', create_lead: 'Lead', delegate_agent: 'Delegate', condition: 'Condition', request_approval: 'Approval', notify: 'Notify', update_record: 'Update record', send_webhook: 'Send via channel', call_api: 'Call API', delay: 'Delay', loop: 'Loop', action: 'Action' };
  const WF_TYPE_AR = { create_task: 'مهمة', create_lead: 'عميل محتمل', delegate_agent: 'تفويض', condition: 'شرط', request_approval: 'موافقة', notify: 'إشعار', update_record: 'تحديث سجل', send_webhook: 'إرسال لقناة', call_api: 'استدعاء API', delay: 'تأخير', loop: 'حلقة', action: 'إجراء' };
  const WF_TYPE_COLORS = { condition: '#16a34a', loop: '#7c3aed', request_approval: '#d97706', create_task: '#2563eb', create_lead: '#0891b2', delegate_agent: '#db2777', notify: '#64748b', update_record: '#0d9488', send_webhook: '#ea580c', call_api: '#9333ea', delay: '#475569', action: '#6b7280' };
  const NODE_W = 200, NODE_H = 72;
  let wfScale = 1, wfSelectedId = null, editingWorkflowId = null, wfUid = 0;
  let linkDrag = null, dragNode = null, panDrag = null;

  function wfNewId() { return 'n' + Date.now().toString(36) + (++wfUid).toString(36); }
  function wfSteps() { try { const a = JSON.parse($('#wfSteps').value || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function wfWriteSteps(arr) { $('#wfSteps').value = JSON.stringify(arr, null, 2); const je = $('#wfJsonError'); if (je) je.textContent = ''; }
  function wfById(arr, id) { return arr.find((s) => s.id === id); }
  function wfLinks(s) { const out = []; if (s.next) out.push({ k: 'next', to: s.next }); if (s.next_true) out.push({ k: 'next_true', to: s.next_true }); if (s.next_false) out.push({ k: 'next_false', to: s.next_false }); return out; }
  function wfCoerceVal(v) { if (v === 'true') return true; if (v === 'false') return false; if (v.trim() !== '' && !Number.isNaN(Number(v))) return Number(v); return v; }

  function wfMaterialize(arr) {
    arr.forEach((s) => { if (!s.id) s.id = wfNewId(); });
    if (arr.some((s) => s.next || s.next_true || s.next_false)) return arr;
    let tail = null, cond = null, bTrue = null, bFalse = null;
    const closeBranches = (resumeId) => {
      if (!cond) return;
      if (!cond.next_true) cond.next_true = resumeId; else if (bTrue) bTrue.next = resumeId;
      if (!cond.next_false) cond.next_false = resumeId; else if (bFalse) bFalse.next = resumeId;
      cond = null; bTrue = null; bFalse = null;
    };
    for (const s of arr) {
      if (s.type === 'condition') {
        if (cond) closeBranches(s.id);
        else if (tail) tail.next = s.id;
        tail = s; cond = s; bTrue = null; bFalse = null;
      } else if (cond && (s.ifCondition === 'true' || s.ifCondition === 'false')) {
        const key = s.ifCondition === 'true' ? 'next_true' : 'next_false';
        if (!cond[key]) cond[key] = s.id;
        else { const t = key === 'next_true' ? bTrue : bFalse; if (t) t.next = s.id; }
        if (key === 'next_true') bTrue = s; else bFalse = s;
        delete s.ifCondition;
      } else if (cond) {
        closeBranches(s.id);
        tail = s;
      } else {
        if (tail) tail.next = s.id;
        tail = s;
      }
    }
    return arr;
  }

  function wfAutoLayout(arr) {
    const byIdMap = new Map(arr.map((s) => [s.id, s]));
    const entry = arr.find((s) => s.entry) || arr[0];
    const depth = new Map(), slotByDepth = new Map(), seen = new Set();
    const queue = [];
    if (entry && entry.id) { depth.set(entry.id, 0); seen.add(entry.id); queue.push(entry.id); }
    while (queue.length) {
      const id = queue.shift(); const s = byIdMap.get(id); if (!s) continue;
      const d = depth.get(id) || 0;
      for (const l of wfLinks(s)) {
        if (byIdMap.has(l.to) && !seen.has(l.to)) { seen.add(l.to); depth.set(l.to, d + 1); queue.push(l.to); }
      }
    }
    let maxD = 0; depth.forEach((v) => { if (v > maxD) maxD = v; });
    for (const s of arr) { if (!seen.has(s.id)) { maxD++; depth.set(s.id, maxD); seen.add(s.id); } }
    for (const s of arr) {
      const d = depth.get(s.id) || 0;
      const slot = slotByDepth.get(d) || 0;
      slotByDepth.set(d, slot + 1);
      s.x = 40 + d * 260; s.y = 40 + slot * 150;
    }
    return arr;
  }
  function wfEnsureLayout(arr) {
    if (arr.length && arr.every((s) => Number.isFinite(s.x) && Number.isFinite(s.y))) return arr;
    return wfAutoLayout(arr);
  }
  function syncStepsArr(arr) {
    const steps = wfEnsureLayout(wfMaterialize(JSON.parse(JSON.stringify(arr || []))));
    wfWriteSteps(steps);
    renderCanvas();
  }

  function wfEdgePoint(sx, sy, kind) {
    if (kind === 'next_true') return { x: sx + NODE_W, y: sy + 22 };
    if (kind === 'next_false') return { x: sx + NODE_W, y: sy + 50 };
    return { x: sx + NODE_W, y: sy + 36 };
  }
  function wfEdgePath(a, b) {
    const dx = Math.max(50, Math.abs(b.x - a.x) / 2);
    return 'M ' + a.x + ' ' + a.y + ' C ' + (a.x + dx) + ' ' + a.y + ', ' + (b.x - dx) + ' ' + b.y + ', ' + b.x + ' ' + b.y;
  }
  function drawEdges(arr) {
    const edges = $('#wfEdges'); if (!edges) return;
    const byIdMap = new Map(arr.map((s) => [s.id, s]));
    let h = '';
    for (const s of arr) {
      for (const l of wfLinks(s)) {
        const t = byIdMap.get(l.to); if (!t) continue;
        const a = wfEdgePoint(s.x || 0, s.y || 0, l.k);
        const b = { x: t.x || 0, y: (t.y || 0) + 36 };
        const d = wfEdgePath(a, b);
        const cls = l.k === 'next_true' ? 'wf-edge true' : l.k === 'next_false' ? 'wf-edge false' : 'wf-edge';
        h += '<path class="' + cls + '" d="' + d + '"/>';
        h += '<path class="wf-edge-hit" data-link-from="' + s.id + '" data-link-kind="' + l.k + '" d="' + d + '"/>';
      }
    }
    if (linkDrag) {
      const src = byIdMap.get(linkDrag.fromId);
      const a = src ? wfEdgePoint(src.x || 0, src.y || 0, linkDrag.kind) : { x: linkDrag.x, y: linkDrag.y };
      h += '<path class="wf-edge" stroke-dasharray="5 4" d="' + wfEdgePath(a, { x: linkDrag.x, y: linkDrag.y }) + '"/>';
    }
    edges.innerHTML = h;
  }

  function renderCanvas() {
    const canvas = $('#wfCanvas'); if (!canvas) return;
    const arr = wfSteps();
    const world = $('#wfWorld'), sizer = $('#wfSizer'), nodesHost = $('#wfNodes'), edges = $('#wfEdges');
    let maxX = 880, maxY = 440;
    arr.forEach((s) => {
      if (Number.isFinite(s.x)) maxX = Math.max(maxX, s.x + NODE_W + 70);
      if (Number.isFinite(s.y)) maxY = Math.max(maxY, s.y + NODE_H + 70);
    });
    sizer.style.width = (maxX * wfScale) + 'px';
    sizer.style.height = (maxY * wfScale) + 'px';
    world.style.width = maxX + 'px';
    world.style.height = maxY + 'px';
    world.style.transform = 'scale(' + wfScale + ')';
    edges.setAttribute('viewBox', '0 0 ' + maxX + ' ' + maxY);
    edges.setAttribute('width', maxX);
    edges.setAttribute('height', maxY);
    drawEdges(arr);
    const ar = isAr();
    nodesHost.innerHTML = arr.map((s) => {
      const x = Number.isFinite(s.x) ? s.x : 40, y = Number.isFinite(s.y) ? s.y : 40;
      const typeLabel = (ar ? WF_TYPE_AR[s.type] : WF_TYPE_EN[s.type]) || s.type || '?';
      const color = WF_TYPE_COLORS[s.type] || '#64748b';
      const title = s.title || s.type || '';
      const ports = ['<span class="wf-port in" data-port="in" data-node="' + s.id + '" title="' + esc(ar ? 'منفذ دخول' : 'input') + '"></span>'];
      if (s.type === 'condition') {
        ports.push('<span class="wf-port out true" data-port="out_true" data-node="' + s.id + '" title="✓ true"></span>');
        ports.push('<span class="wf-port out false" data-port="out_false" data-node="' + s.id + '" title="✗ false"></span>');
      } else {
        ports.push('<span class="wf-port out" data-port="out" data-node="' + s.id + '" title="' + esc(ar ? 'منفذ خروج (اسحب للربط)' : 'output (drag to link)') + '"></span>');
      }
      const entryBadge = s.entry ? '<span class="wf-entry-badge" title="' + esc(ar ? 'نقطة الدخول' : 'entry') + '">▶</span>' : '';
      const loopBadge = s.type === 'loop' ? '<span class="hint">×' + esc(String(s.times == null ? 1 : s.times)) + '</span>' : '';
      return '<div class="wf-node' + (s.id === wfSelectedId ? ' selected' : '') + '" data-nodeid="' + s.id + '" tabindex="0" role="button" aria-label="' + esc(typeLabel) + ': ' + esc(title) + '" style="left:' + x + 'px;top:' + y + 'px;border-top:3px solid ' + color + '">'
        + ports.join('')
        + '<div class="wf-node-head"><span class="wf-node-type" style="color:' + color + '">' + esc(typeLabel) + '</span>' + entryBadge + '</div>'
        + '<div class="wf-node-title">' + esc(title) + '</div>'
        + '<div class="wf-node-meta">' + loopBadge + '<span class="mono hint">' + esc(s.id) + '</span></div>'
        + '</div>';
    }).join('') || '<p class="hint" style="position:absolute;left:16px;top:16px;margin:0">' + esc(ar ? 'لا عقد بعد — أضف عقداً من اللوحة أعلاه.' : 'No nodes yet — add nodes from the palette above.') + '</p>';
    const zl = $('#wfZoomLabel'); if (zl) zl.textContent = Math.round(wfScale * 100) + '%';
    renderNodeConfig();
  }

  function deleteWfNode(id) {
    let arr = wfSteps();
    const victim = wfById(arr, id); if (!victim) return;
    arr = arr.filter((s) => s.id !== id);
    for (const s of arr) {
      if (s.next === id) { if (victim.next) s.next = victim.next; else delete s.next; }
      if (s.next_true === id) delete s.next_true;
      if (s.next_false === id) delete s.next_false;
    }
    if (wfSelectedId === id) wfSelectedId = null;
    wfWriteSteps(arr);
    renderCanvas();
    toast(isAr() ? 'حُذفت العقدة' : 'Node deleted', 'ok');
  }

  function renderNodeConfig() {
    const host = $('#wfNodeConfig'); if (!host) return;
    const arr = wfSteps();
    const s = wfById(arr, wfSelectedId);
    const ar = isAr();
    if (!s) { host.innerHTML = ''; return; }
    const others = arr.filter((o) => o.id !== s.id);
    const linkOpts = (cur) => '<option value="">' + esc(ar ? '— نهاية —' : '— end —') + '</option>' + others.map((o) => '<option value="' + esc(o.id) + '"' + (cur === o.id ? ' selected' : '') + '>' + esc(o.title || o.type || o.id) + ' (' + esc(o.id) + ')</option>').join('');
    const chk = (s.check && typeof s.check === 'object') ? s.check : {};
    const txt = (id, label, val) => '<label><span>' + esc(label) + '</span><input id="' + id + '" value="' + esc(val == null ? '' : String(val)) + '"></label>';
    const area = (id, label, val, rows) => '<label><span>' + esc(label) + '</span><textarea id="' + id + '" rows="' + (rows || 3) + '">' + esc(val == null ? '' : String(val)) + '</textarea></label>';
    let specific = '';
    if (s.type === 'condition') {
      specific = '<div class="grid cols-3">'
        + txt('ncField', ar ? 'حقل البيانات' : 'Data field', chk.field || '')
        + '<label><span>' + esc(ar ? 'المقارنة' : 'Operator') + '</span><select id="ncOp">' + ['eq', 'neq', 'gt', 'lt', 'gte', 'lte', 'contains', 'exists'].map((o) => '<option value="' + o + '"' + (chk.op === o ? ' selected' : '') + '>' + o + '</option>').join('') + '</select></label>'
        + txt('ncVal', ar ? 'القيمة' : 'Value', chk.value === undefined ? '' : String(chk.value))
        + '</div><p class="hint">' + esc(ar ? 'تُقرأ القيمة من بيانات مشغّل سير العمل (مثل حقل من حدث أو webhook).' : 'The value is read from the workflow trigger data (e.g. a field from the event/webhook).') + '</p>';
    } else if (s.type === 'loop') {
      specific = txt('ncTimes', ar ? 'عدد التكرارات (1-25)' : 'Iterations (1-25)', s.times == null ? 3 : s.times)
        + area('ncLoopSteps', ar ? 'خطوات الحلقة الفرعية (JSON)' : 'Loop child steps (JSON)', JSON.stringify(s.steps || [], null, 1), 4);
    } else if (s.type === 'delay') {
      specific = txt('ncMs', ar ? 'التأخير بالمللي ثانية (الحد الأقصى 5000)' : 'Delay in ms (max 5000)', s.ms == null ? 1000 : s.ms);
    } else if (s.type === 'create_task') {
      specific = '<label><span>' + esc(ar ? 'الأولوية' : 'Priority') + '</span><select id="ncPrio">' + ['low', 'normal', 'high', 'urgent'].map((p) => '<option value="' + p + '"' + (s.priority === p ? ' selected' : '') + '>' + p + '</option>').join('') + '</select></label>'
        + area('ncMsg', ar ? 'الوصف' : 'Description', s.message || '');
    } else if (s.type === 'create_lead') {
      specific = txt('ncSource', ar ? 'المصدر' : 'Source', s.source || '') + area('ncMsg', ar ? 'ملاحظات' : 'Notes', s.message || '');
    } else if (s.type === 'delegate_agent') {
      specific = txt('ncAgent', ar ? 'معرّف الموظف الرقمي' : 'Digital employee id', s.agent_id || '') + area('ncMsg', ar ? 'الرسالة' : 'Message', s.message || '', 4);
    } else if (s.type === 'update_record') {
      specific = '<div class="grid cols-2"><label><span>' + esc(ar ? 'الكيان' : 'Entity') + '</span><select id="ncEntity">' + ['leads', 'contacts', 'opportunities', 'tickets', 'tasks', 'companies'].map((e) => '<option value="' + e + '"' + (s.entity === e ? ' selected' : '') + '>' + e + '</option>').join('') + '</select></label>'
        + txt('ncRecordId', ar ? 'معرّف السجل (فارغ = سجل المشغّل)' : 'Record id (empty = trigger record)', s.record_id || '') + '</div>'
        + area('ncFields', ar ? 'الحقول المراد تحديثها (JSON)' : 'Fields to update (JSON)', JSON.stringify(s.fields || {}, null, 1), 3);
    } else if (s.type === 'send_webhook') {
      specific = txt('ncInteg', ar ? 'معرّف التكامل' : 'Integration id', s.integration_id || '')
        + txt('ncTo', ar ? 'إلى' : 'To', s.to || '')
        + area('ncText', ar ? 'النص' : 'Text', s.text || s.message || '');
    } else if (s.type === 'call_api') {
      specific = txt('ncUrl', ar ? 'الرابط' : 'URL', s.url || '')
        + '<label><span>' + esc(ar ? 'الطريقة' : 'Method') + '</span><select id="ncMethod">' + ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((m) => '<option value="' + m + '"' + (String(s.method || 'POST').toUpperCase() === m ? ' selected' : '') + '>' + m + '</option>').join('') + '</select></label>'
        + area('ncBody', ar ? 'الجسم (JSON)' : 'Body (JSON)', s.body === undefined ? '' : JSON.stringify(s.body), 3);
    } else if (s.type === 'action') {
      specific = area('ncInput', ar ? 'المدخلات (JSON) — تُسجّل كنشاط فقط، لا تنفّذ عملية خارجية' : 'Input (JSON) — recorded as activity only, no external operation', JSON.stringify(s.input || {}, null, 1), 3);
    } else if (s.type === 'notify' || s.type === 'request_approval') {
      specific = area('ncMsg', ar ? 'الرسالة' : 'Message', s.message || '');
    }
    const linksHtml = s.type === 'condition'
      ? '<div class="grid cols-2"><label><span>✓ ' + esc(ar ? 'إذا تحقق الشرط' : 'When true') + '</span><select id="ncNextTrue">' + linkOpts(s.next_true) + '</select></label><label><span>✗ ' + esc(ar ? 'إذا لم يتحقق' : 'When false') + '</span><select id="ncNextFalse">' + linkOpts(s.next_false) + '</select></label></div>'
      : '<label><span>' + esc(ar ? 'العقدة التالية' : 'Next node') + '</span><select id="ncNext">' + linkOpts(s.next) + '</select></label>';
    host.innerHTML = '<div class="card" style="margin-top:10px">'
      + '<h4 style="margin:0 0 8px">' + esc(ar ? 'إعدادات العقدة' : 'Node settings') + ' — <span class="mono">' + esc(s.id) + '</span></h4>'
      + '<label><span>' + esc(ar ? 'العنوان' : 'Title') + '</span><input id="ncTitle" value="' + esc(s.title || '') + '"></label>'
      + specific
      + linksHtml
      + '<div class="tag-row" style="margin-top:8px"><button class="btn sm" id="ncDup" type="button">' + esc(ar ? 'تكرار العقدة' : 'Duplicate') + '</button><button class="btn sm danger" id="ncDel" type="button">' + esc(ar ? 'حذف العقدة' : 'Delete node') + '</button></div>'
      + '<p class="hint">' + esc(ar ? 'اسحب من منفذ الخروج إلى منفذ الدخول لربط العقد، أو استخدم القوائم أعلاه. انقر على رابط قائم لحذفه. الأسهم بعد تحديد العقدة تحركها.' : 'Drag from an output port to an input port to link nodes, or use the menus above. Click a link to delete it. Arrow keys nudge the selected node.') + '</p>'
      + '</div>';
    const save = () => wfWriteSteps(arr);
    const onEl = (id, fn) => { const el = document.getElementById(id); if (el) el.addEventListener('change', () => fn(el.value)); };
    const onJson = (id, apply) => onEl(id, (v) => {
      try { apply(JSON.parse(v || '[]')); save(); }
      catch (e) { toast(ar ? 'JSON غير صالح' : 'Invalid JSON', 'err'); renderCanvas(); }
    });
    onEl('ncTitle', (v) => { s.title = v; save(); renderCanvas(); });
    onEl('ncField', (v) => { s.check = { ...(s.check || {}), field: v }; save(); });
    onEl('ncOp', (v) => { s.check = { ...(s.check || {}), op: v }; save(); });
    onEl('ncVal', (v) => { s.check = { ...(s.check || {}), value: wfCoerceVal(v) }; save(); });
    onEl('ncTimes', (v) => { s.times = Math.min(25, Math.max(1, parseInt(v, 10) || 1)); save(); renderCanvas(); });
    onJson('ncLoopSteps', (v) => { if (!Array.isArray(v)) throw new Error('array'); s.steps = v; renderCanvas(); });
    onEl('ncMs', (v) => { s.ms = Math.min(5000, Math.max(0, parseInt(v, 10) || 0)); save(); });
    onEl('ncPrio', (v) => { s.priority = v; save(); });
    onEl('ncMsg', (v) => { s.message = v; save(); });
    onEl('ncSource', (v) => { s.source = v; save(); });
    onEl('ncAgent', (v) => { s.agent_id = v; save(); });
    onEl('ncEntity', (v) => { s.entity = v; save(); });
    onEl('ncRecordId', (v) => { s.record_id = v || undefined; save(); });
    onJson('ncFields', (v) => { s.fields = (v && typeof v === 'object' && !Array.isArray(v)) ? v : {}; });
    onEl('ncInteg', (v) => { s.integration_id = v; save(); });
    onEl('ncTo', (v) => { s.to = v; save(); });
    onEl('ncText', (v) => { s.text = v; delete s.message; save(); });
    onEl('ncUrl', (v) => { s.url = v; save(); });
    onEl('ncMethod', (v) => { s.method = v; save(); });
    onJson('ncBody', (v) => { s.body = v; });
    onJson('ncInput', (v) => { s.input = v; });
    onEl('ncNext', (v) => { if (v) s.next = v; else delete s.next; save(); renderCanvas(); });
    onEl('ncNextTrue', (v) => { if (v) s.next_true = v; else delete s.next_true; save(); renderCanvas(); });
    onEl('ncNextFalse', (v) => { if (v) s.next_false = v; else delete s.next_false; save(); renderCanvas(); });
    const dup = $('#ncDup');
    if (dup) dup.onclick = () => {
      const a2 = wfSteps();
      const src = wfById(a2, s.id); if (!src) return;
      const copy = JSON.parse(JSON.stringify(src));
      copy.id = wfNewId();
      copy.x = (copy.x || 0) + 30; copy.y = (copy.y || 0) + 30;
      delete copy.next; delete copy.next_true; delete copy.next_false; delete copy.entry;
      a2.push(copy);
      wfSelectedId = copy.id;
      wfWriteSteps(a2);
      renderCanvas();
    };
    const del = $('#ncDel');
    if (del) del.onclick = () => deleteWfNode(s.id);
  }

  function wfValidateGraph(arr) {
    const errs = [];
    const byIdMap = new Map();
    arr.forEach((s, i) => {
      if (!s.id) errs.push('step ' + (i + 1) + ' (' + (s.type || '?') + ') missing id');
      else if (byIdMap.has(s.id)) errs.push('duplicate id ' + s.id);
      else byIdMap.set(s.id, s);
    });
    for (const s of arr) {
      for (const l of wfLinks(s)) {
        if (l.to === s.id) errs.push(s.id + ' links to itself');
        else if (!byIdMap.has(l.to)) errs.push(s.id + ' links to unknown ' + l.to);
      }
      if (s.type === 'condition' && (!s.next_true || !s.next_false)) errs.push('condition ' + (s.id || '?') + ' must link both branches');
      if (s.type === 'loop' && (!Array.isArray(s.steps) || !s.steps.length)) errs.push('loop ' + (s.id || '?') + ' has no child steps');
    }
    const state = new Map(); let cyc = null;
    const dfs = (id, path) => {
      if (cyc) return;
      state.set(id, 1);
      const st = byIdMap.get(id);
      for (const l of st ? wfLinks(st) : []) {
        if (!byIdMap.has(l.to)) continue;
        const cst = state.get(l.to) || 0;
        if (cst === 1) { cyc = [...path, id, l.to]; return; }
        if (cst === 0) { dfs(l.to, [...path, id]); if (cyc) return; }
      }
      state.set(id, 2);
    };
    for (const id of byIdMap.keys()) { if (!(state.get(id) || 0)) dfs(id, []); if (cyc) break; }
    if (cyc) errs.push('cycle detected: ' + cyc.join(' → ') + ' (use a loop step for repetition)');
    const entry = arr.find((s) => s.entry) || arr[0];
    if (entry && entry.id) {
      const seen = new Set(); const stack = [entry.id];
      while (stack.length) {
        const id = stack.pop();
        if (seen.has(id)) continue;
        seen.add(id);
        const st = byIdMap.get(id);
        if (st) for (const l of wfLinks(st)) if (byIdMap.has(l.to)) stack.push(l.to);
      }
      for (const s of arr) if (s.id && !seen.has(s.id)) errs.push('unreachable node ' + s.id);
    }
    return errs;
  }

  function loadWorkflowIntoBuilder(w) {
    $('#wfName').value = w.name || '';
    $('#wfDesc').value = w.description || '';
    const tr = (w.trigger && typeof w.trigger === 'object') ? w.trigger : {};
    $('#wfTriggerType').value = tr.type || 'manual';
    $('#wfEvent').value = tr.event || (tr.everyMinutes ? String(tr.everyMinutes) : '') || tr.webhook_secret || '';
    editingWorkflowId = w.id;
    const btn = $('#wfCreate');
    if (btn && !btn.dataset.origLabel) btn.dataset.origLabel = btn.innerHTML;
    if (btn) btn.innerHTML = '💾 ' + esc(isAr() ? 'حفظ التغييرات' : 'Save changes');
    wfSelectedId = null;
    syncStepsArr(Array.isArray(w.steps) ? w.steps : []);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    toast(isAr() ? 'حُمّل سير العمل في المنشئ المرئي' : 'Workflow loaded into the visual builder', 'ok');
  }

  function setZoom(z) {
    wfScale = Math.min(1.8, Math.max(0.35, Math.round(z * 100) / 100));
    renderCanvas();
  }

  /* ---- canvas interactions ---- */
  const wfCanvasEl = $('#wfCanvas');
  function canvasPoint(e) {
    const c = wfCanvasEl; const r = c.getBoundingClientRect();
    return { x: (e.clientX - r.left + c.scrollLeft) / wfScale, y: (e.clientY - r.top + c.scrollTop) / wfScale };
  }
  if (wfCanvasEl) {
    wfCanvasEl.addEventListener('pointerdown', (e) => {
      const portEl = e.target.closest ? e.target.closest('[data-port]') : null;
      const nodeEl = e.target.closest ? e.target.closest('[data-nodeid]') : null;
      const p = canvasPoint(e);
      if (portEl && portEl.dataset.port !== 'in') {
        linkDrag = {
          fromId: portEl.dataset.node,
          kind: portEl.dataset.port === 'out_true' ? 'next_true' : portEl.dataset.port === 'out_false' ? 'next_false' : 'next',
          x: p.x, y: p.y,
        };
        try { wfCanvasEl.setPointerCapture(e.pointerId); } catch (err) {}
        e.preventDefault();
        return;
      }
      if (nodeEl) {
        const arr = wfSteps();
        const s = wfById(arr, nodeEl.dataset.nodeid);
        if (!s) return;
        wfSelectedId = s.id;
        dragNode = { id: s.id, dx: p.x - (s.x || 0), dy: p.y - (s.y || 0), x: s.x || 0, y: s.y || 0, moved: false };
        try { wfCanvasEl.setPointerCapture(e.pointerId); } catch (err) {}
        renderCanvas();
        e.preventDefault();
        return;
      }
      panDrag = { x: e.clientX, y: e.clientY, sl: wfCanvasEl.scrollLeft, st: wfCanvasEl.scrollTop, moved: false };
      try { wfCanvasEl.setPointerCapture(e.pointerId); } catch (err) {}
    });
    wfCanvasEl.addEventListener('pointermove', (e) => {
      if (linkDrag) {
        const p = canvasPoint(e);
        linkDrag.x = p.x; linkDrag.y = p.y;
        drawEdges(wfSteps());
        return;
      }
      if (dragNode) {
        const p = canvasPoint(e);
        const nx = Math.max(0, Math.round(p.x - dragNode.dx));
        const ny = Math.max(0, Math.round(p.y - dragNode.dy));
        dragNode.x = nx; dragNode.y = ny; dragNode.moved = true;
        const el = wfCanvasEl.querySelector('[data-nodeid="' + dragNode.id + '"]');
        if (el) { el.style.left = nx + 'px'; el.style.top = ny + 'px'; }
        const a2 = wfSteps();
        const ds = wfById(a2, dragNode.id);
        if (ds) { ds.x = nx; ds.y = ny; }
        drawEdges(a2);
        return;
      }
      if (panDrag) {
        const dx = e.clientX - panDrag.x, dy = e.clientY - panDrag.y;
        if (Math.abs(dx) + Math.abs(dy) > 3) panDrag.moved = true;
        wfCanvasEl.scrollLeft = panDrag.sl - dx;
        wfCanvasEl.scrollTop = panDrag.st - dy;
      }
    });
    wfCanvasEl.addEventListener('pointerup', (e) => {
      if (linkDrag) {
        const el = document.elementFromPoint(e.clientX, e.clientY);
        const inPort = el && el.closest ? el.closest('[data-port="in"]') : null;
        if (inPort) {
          const toId = inPort.dataset.node;
          if (toId !== linkDrag.fromId) {
            const arr = wfSteps();
            const src = wfById(arr, linkDrag.fromId);
            if (src) { src[linkDrag.kind] = toId; wfWriteSteps(arr); }
            toast(isAr() ? 'أُنشئ الرابط' : 'Link created', 'ok');
          } else {
            toast(isAr() ? 'لا يمكن ربط العقدة بنفسها' : 'A node cannot link to itself', 'err');
          }
        }
        linkDrag = null;
        renderCanvas();
        return;
      }
      if (dragNode) {
        if (dragNode.moved) {
          const arr = wfSteps();
          const s = wfById(arr, dragNode.id);
          if (s) { s.x = dragNode.x; s.y = dragNode.y; wfWriteSteps(arr); }
        }
        dragNode = null;
        renderCanvas();
        return;
      }
      if (panDrag) {
        if (!panDrag.moved) { wfSelectedId = null; renderCanvas(); }
        panDrag = null;
      }
    });
    wfCanvasEl.addEventListener('click', (e) => {
      const hit = e.target.closest ? e.target.closest('.wf-edge-hit') : null;
      if (!hit) return;
      const arr = wfSteps();
      const src = wfById(arr, hit.dataset.linkFrom);
      if (src) {
        delete src[hit.dataset.linkKind];
        wfWriteSteps(arr);
        renderCanvas();
        toast(isAr() ? 'حُذف الرابط' : 'Link deleted', 'ok');
      }
    });
    wfCanvasEl.addEventListener('wheel', (e) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        setZoom(wfScale * (e.deltaY < 0 ? 1.1 : 0.9));
      }
    }, { passive: false });
    wfCanvasEl.addEventListener('keydown', (e) => {
      if (!wfSelectedId) return;
      const arr = wfSteps();
      const s = wfById(arr, wfSelectedId);
      if (!s) return;
      const stepN = e.shiftKey ? 1 : 10;
      let used = true;
      if (e.key === 'ArrowLeft') s.x = Math.max(0, (s.x || 0) - stepN);
      else if (e.key === 'ArrowRight') s.x = (s.x || 0) + stepN;
      else if (e.key === 'ArrowUp') s.y = Math.max(0, (s.y || 0) - stepN);
      else if (e.key === 'ArrowDown') s.y = (s.y || 0) + stepN;
      else if (e.key === 'Delete') { deleteWfNode(wfSelectedId); return; }
      else used = false;
      if (used) { e.preventDefault(); wfWriteSteps(arr); renderCanvas(); }
    });
  }

  /* ---- toolbar ---- */
  const zoIn = $('#wfZoomIn'), zoOut = $('#wfZoomOut'), zoFit = $('#wfZoomFit'), zoLayout = $('#wfAutoLayout'), zoValidate = $('#wfValidate');
  if (zoIn) zoIn.onclick = () => setZoom(wfScale + 0.15);
  if (zoOut) zoOut.onclick = () => setZoom(wfScale - 0.15);
  if (zoFit) zoFit.onclick = () => {
    const arr = wfSteps(); const c = wfCanvasEl; if (!c) return;
    let maxX = 880, maxY = 440;
    arr.forEach((s) => { maxX = Math.max(maxX, (s.x || 0) + NODE_W + 70); maxY = Math.max(maxY, (s.y || 0) + NODE_H + 70); });
    wfScale = Math.min(1.2, Math.max(0.35, Math.min(c.clientWidth / maxX, c.clientHeight / maxY) || 1));
    renderCanvas();
    c.scrollLeft = 0; c.scrollTop = 0;
  };
  if (zoLayout) zoLayout.onclick = () => { const arr = wfAutoLayout(wfSteps()); wfWriteSteps(arr); renderCanvas(); toast(isAr() ? 'رُتّبت العقد تلقائياً' : 'Nodes auto-arranged', 'ok'); };
  if (zoValidate) zoValidate.onclick = () => {
    const errs = wfValidateGraph(wfSteps());
    const host = $('#wfValidateResult');
    if (errs.length) {
      if (host) host.innerHTML = '<span style="color:#b91c1c;font-weight:600">' + esc(isAr() ? 'مشكلات في المخطط: ' : 'Graph issues: ') + esc(errs.join(' • ')) + '</span>';
      toast(isAr() ? 'المخطط غير صالح بعد' : 'Graph not valid yet', 'err');
    } else {
      if (host) host.textContent = '';
      toast(isAr() ? 'المخطط صالح ✓' : 'Graph is valid ✓', 'ok');
    }
  };

  /* ---- palette add-node ---- */
  $$('[data-node]', v).forEach((b) => b.onclick = () => {
    const arr = wfMaterialize(wfSteps());
    const node = JSON.parse(JSON.stringify(NODE_TEMPLATES[b.dataset.node]));
    node.id = wfNewId();
    let tail = null;
    for (const s of arr) {
      if (s.type !== 'condition' && !s.next) {
        if (!tail || (s.x || 0) > (tail.x || 0)) tail = s;
      }
    }
    if (tail) {
      tail.next = node.id;
      node.x = (tail.x || 0) + 260;
      node.y = tail.y || 40;
    } else {
      const n = arr.length;
      node.x = 40 + (n % 4) * 260;
      node.y = 40 + Math.floor(n / 4) * 150;
    }
    if (!arr.length) node.entry = true;
    arr.push(node);
    wfSelectedId = node.id;
    wfWriteSteps(arr);
    renderCanvas();
  });

  /* ---- JSON textarea sync ---- */
  const wfStepsEl = $('#wfSteps');
  if (wfStepsEl) wfStepsEl.addEventListener('change', () => {
    try {
      const parsed = JSON.parse(wfStepsEl.value || '[]');
      if (!Array.isArray(parsed)) throw new Error('not an array');
      const steps = wfEnsureLayout(wfMaterialize(parsed));
      wfWriteSteps(steps);
    } catch (e) {
      const je = $('#wfJsonError');
      if (je) je.textContent = isAr() ? 'JSON غير صالح — لم يُطبّق على اللوحة.' : 'Invalid JSON — not applied to the canvas.';
      return;
    }
    if (!wfById(wfSteps(), wfSelectedId)) wfSelectedId = null;
    renderCanvas();
  });

  /* ---- create / save ---- */
  const wfCreateBtn = $('#wfCreate');
  if (wfCreateBtn && !wfCreateBtn.dataset.origLabel) wfCreateBtn.dataset.origLabel = wfCreateBtn.innerHTML;
  $('#wfCreate').onclick = async () => {
    const name = $('#wfName').value.trim();
    if (!name) return toast(isAr() ? 'أدخل اسم سير العمل' : 'Enter a workflow name', 'err');
    let steps;
    try { steps = JSON.parse($('#wfSteps').value || '[]'); } catch (e) { return toast(isAr() ? 'خطوات JSON غير صالحة' : 'Invalid steps JSON', 'err'); }
    if (!Array.isArray(steps)) return toast(isAr() ? 'الخطوات يجب أن تكون مصفوفة' : 'Steps must be an array', 'err');
    const errs = wfValidateGraph(steps);
    if (errs.length) {
      const host = $('#wfValidateResult');
      if (host) host.innerHTML = '<span style="color:#b91c1c;font-weight:600">' + esc(isAr() ? 'مشكلات في المخطط: ' : 'Graph issues: ') + esc(errs.join(' • ')) + '</span>';
      return toast(isAr() ? 'المخطط غير صالح — صلح المشكلات أولاً' : 'Invalid graph — fix the issues first', 'err');
    }
    const tt = $('#wfTriggerType').value;
    const ev = $('#wfEvent').value.trim();
    const trigger = tt === 'schedule' ? { type: 'schedule', everyMinutes: Math.max(parseInt(ev, 10) || 60, 1) } : tt === 'manual' ? { type: 'manual' } : tt === 'webhook' ? { type: 'webhook', webhook_secret: ev || 'change-me' } : { type: 'event', event: ev || 'lead.created' };
    const body = { name, description: $('#wfDesc').value, trigger, steps, status: 'active' };
    try {
      if (editingWorkflowId) {
        await api('/api/automation/workflows/' + editingWorkflowId, { method: 'PATCH', body });
        toast(t('saved'), 'ok');
        editingWorkflowId = null;
        const btn = $('#wfCreate');
        if (btn && btn.dataset.origLabel) btn.innerHTML = btn.dataset.origLabel;
      } else {
        await api('/api/automation/workflows', { method: 'POST', body });
        toast(t('saved'), 'ok');
      }
      render();
    } catch (e) { toast(e.message, 'err'); }
  };
  $$('[data-wfedit]', v).forEach((b) => b.onclick = async () => {
    try {
      const d = await api('/api/automation/workflows/' + b.dataset.wfedit);
      loadWorkflowIntoBuilder(d.workflow);
    } catch (e) { toast(e.message, 'err'); }
  });

  renderCanvas();

  $$('[data-wfrun]', v).forEach((b) => b.onclick = async () => {
    try {
      const r = await api(`/api/automation/workflows/${b.dataset.wfrun}/run`, { method: 'POST', body: { trigger_data: { event: 'manual.run', customer: 'workflow-ui' } } });
      openModal(`<h3>${esc(isAr() ? 'نتيجة التشغيل' : 'Run result')} — ${esc(r.status)}</h3><pre class="log">${esc(JSON.stringify(r.log, null, 2))}</pre><div class="modal-foot"><button class="btn" id="mClose">${esc(t('close'))}</button></div>`);
      $('#mClose').onclick = closeModal;
      render();
    } catch (e) { toast(e.message, 'err'); }
  });
  $$('[data-runcancel]', v).forEach((b) => b.onclick = async () => {
    try { await api(`/api/automation/runs/${b.dataset.runcancel}/cancel`, { method: 'POST', body: {} }); toast(isAr() ? 'جارٍ إلغاء التشغيل' : 'Cancellation requested', 'ok'); render(); }
    catch (e) { toast(e.message, 'err'); }
  });
  $$('[data-wfview]', v).forEach((b) => b.onclick = async () => {
    const d = await api(`/api/automation/workflows/${b.dataset.wfview}`);
    openModal(`<h3>${esc(d.workflow.name)}</h3><pre class="log">${esc(JSON.stringify(d.workflow, null, 2))}</pre><div class="modal-foot"><button class="btn primary" id="wfEditFromView" type="button">${esc(isAr() ? 'تحرير في المنشئ المرئي' : 'Edit in visual builder')}</button><button class="btn" id="mClose">${esc(t('close'))}</button></div>`);
    $('#mClose').onclick = closeModal;
    $('#wfEditFromView').onclick = () => { closeModal(); loadWorkflowIntoBuilder(d.workflow); };
  });
  $$('[data-wfdel]', v).forEach((b) => b.onclick = async () => {
    if (!confirm(t('confirmDelete'))) return;
    await api(`/api/automation/workflows/${b.dataset.wfdel}`, { method: 'DELETE' });
    toast(t('deleted'), 'ok'); render();
  });
}

/* =============== Connect =============== */
async function viewConnect(v) {
  const [ints, agents] = await Promise.all([api('/api/connect/integrations'), loadAgents()]);
  const rows = (ints.items || []).map((i) => `<tr><td><strong>${esc(i.name)}</strong><div class="hint">${esc(i.type)}</div></td><td>${badge(i.status)}</td><td>${i.config && i.config.phone_number_id ? esc(i.config.phone_number_id) : '—'}<div class="hint">${i.credentials_configured ? (isAr() ? 'بيانات اعتماد محفوظة' : 'credentials stored') : ''}</div></td>
    <td><div class="row-actions"><button class="btn sm ghost" data-integ="${i.id}">${esc(t('edit'))}</button><button class="btn sm danger" data-intdel="${i.id}">${esc(t('delete'))}</button></div></td></tr>`).join('');
  v.innerHTML = `
    <div class="grid cols-2">
      <div>
        <div class="toolbar"><strong>${esc(isAr() ? 'التكاملات المتصلة' : 'Connected integrations')}</strong><span class="spacer"></span><button class="btn sm" id="waGuide" type="button">${esc(isAr() ? 'دليل إعداد واتساب' : 'WhatsApp setup guide')}</button></div>
        <div class="table-wrap"><table><thead><tr><th>${esc(isAr() ? 'الاسم' : 'Name')}</th><th>${esc(t('status'))}</th><th>${esc(isAr() ? 'الإعداد' : 'Config')}</th><th>${esc(t('actions'))}</th></tr></thead><tbody>${rows || emptyRow(4)}</tbody></table></div>
        <p class="hint" style="margin-top:10px">${esc(isAr() ? 'حالة «بانتظار بيانات الاعتماد» تعني أن المحول الحقيقي جاهز لكنه يحتاج مفاتيح المزود. محول الاختبار يعمل فوراً للتجربة.' : '“Pending credentials” means the real adapter is ready but needs provider keys. The test adapter works instantly for trials.')}</p>
      </div>
      <div>
        <div class="card" style="margin-bottom:16px"><h3>${esc(isAr() ? 'تكامل جديد' : 'New integration')}</h3>
          <label><span>${esc(isAr() ? 'النوع' : 'Type')}</span><select id="inType">
            <option value="whatsapp">WhatsApp Business Platform</option><option value="web_chat">Web Live Chat</option><option value="test">${esc(isAr() ? 'محول اختبار' : 'Test adapter')}</option>
            <option value="telegram">Telegram</option><option value="email">Email</option><option value="facebook">Facebook Messenger</option><option value="instagram">Instagram</option><option value="calendar">Calendar</option><option value="ecommerce">E-commerce</option><option value="accounting">Accounting</option><option value="webhook">Generic Webhook / API</option></select></label>
          <label><span>${esc(isAr() ? 'الاسم' : 'Name')}</span><input id="inName" placeholder="Support WhatsApp"></label>
          <label><span>Phone Number ID (WhatsApp)</span><input id="inPhone"></label>
          <label><span>Telegram Bot Token</span><input id="inBotToken" type="password" autocomplete="off" placeholder="123456:ABC-DEF..."></label>
          <label><span>${esc(isAr() ? 'سر Webhook (Telegram) / توقيع Webhook الصادر' : 'Webhook secret (Telegram) / outbound webhook signing secret')}</span><input id="inWhSecret" type="password" autocomplete="off"></label>
          <label><span>Page ID (Messenger / Instagram)</span><input id="inPageId"></label>
          <label><span>Meta Page Access Token</span><input id="inPageToken" type="password" autocomplete="off" placeholder="EAAC..."></label>
          <label><span>${esc(isAr() ? 'رابط Webhook الصادر (Generic Webhook)' : 'Outbound webhook URL (Generic Webhook)')}</span><input id="inWebhookUrl" placeholder="https://your-system.example/hooks/enjaz"></label>
          <label><span>${esc(isAr() ? 'الموظف المُسند' : 'Assigned employee')}</span><select id="inAgent">${agentOptions(agents)}</select></label>
          <button class="btn primary" id="inCreate" type="button">＋ ${esc(isAr() ? 'إضافة التكامل' : 'Add integration')}</button>
        </div>
        ${testChatHtml('ct', agents)}
      </div>
    </div>`;
  wireTestChat('ct', 'connect');
  $('#inCreate').onclick = async () => {
    const type = $('#inType').value, name = $('#inName').value.trim();
    if (!name) return toast(isAr() ? 'أدخل اسم التكامل' : 'Enter integration name', 'err');
    const config = {};
    if ($('#inPhone').value.trim()) config.phone_number_id = $('#inPhone').value.trim();
    if ($('#inAgent').value) config.agent_id = $('#inAgent').value;
    if ($('#inWhSecret').value.trim()) config.webhook_secret = $('#inWhSecret').value.trim();
    if ($('#inPageId').value.trim()) config.page_id = $('#inPageId').value.trim();
    if ($('#inWebhookUrl').value.trim()) config.url = $('#inWebhookUrl').value.trim();
    const credentials = {};
    if ($('#inBotToken').value.trim()) credentials.bot_token = $('#inBotToken').value.trim();
    if ($('#inPageToken').value.trim()) credentials.page_access_token = $('#inPageToken').value.trim();
    if (type === 'webhook' && $('#inWhSecret').value.trim()) credentials.signing_secret = $('#inWhSecret').value.trim();
    try {
      await api('/api/connect/integrations', { method: 'POST', body: { type, name, config, credentials } });
      toast(t('saved'), 'ok'); render();
    } catch (e) { toast(e.message, 'err'); }
  };
  $$('[data-integ]', v).forEach((b) => b.onclick = async () => {
    const item = (ints.items || []).find((x) => x.id === b.dataset.integ);
    if (!item) return;
    formModal((isAr() ? 'تحرير: ' : 'Edit: ') + item.name, `
      ${fld(isAr() ? 'الاسم' : 'Name', inp('name', item.name))}
      ${fld('Phone Number ID', inp('phone_number_id', (item.config || {}).phone_number_id || ''))}
      ${fld(isAr() ? 'الموظف المُسند' : 'Assigned employee ID', inp('agent_id', (item.config || {}).agent_id || ''))}
      ${fld('Page ID', inp('page_id', (item.config || {}).page_id || ''))}
      ${fld(isAr() ? 'رابط Webhook الصادر' : 'Outbound webhook URL', inp('url', (item.config || {}).url || ''))}
      ${fld(isAr() ? 'سر/توقيع Webhook' : 'Webhook secret/signing secret', inp('webhook_secret', (item.config || {}).webhook_secret || '', 'password'))}
      ${fld(isAr() ? 'توكن بوت تيليغرام (اتركه فارغاً للإبقاء على الحالي)' : 'Telegram bot token (blank = keep current)', inp('bot_token', '', 'password'))}
      ${fld(isAr() ? 'توكن صفحة Meta (اتركه فارغاً للإبقاء على الحالي)' : 'Meta page token (blank = keep current)', inp('page_access_token', '', 'password'))}
      ${fld(isAr() ? 'سر توقيع Webhook الصادر (اتركه فارغاً للإبقاء)' : 'Outbound signing secret (blank = keep)', inp('signing_secret', '', 'password'))}`,
      async (fd) => {
        const body = { name: fd.get('name'), config: { phone_number_id: fd.get('phone_number_id'), agent_id: fd.get('agent_id'), page_id: fd.get('page_id'), url: fd.get('url'), webhook_secret: fd.get('webhook_secret') } };
        const credentials = {};
        const bt = String(fd.get('bot_token') || '').trim();
        if (bt) credentials.bot_token = bt;
        const pt = String(fd.get('page_access_token') || '').trim();
        if (pt) credentials.page_access_token = pt;
        const ss = String(fd.get('signing_secret') || '').trim();
        if (ss) credentials.signing_secret = ss;
        if (Object.keys(credentials).length) body.credentials = credentials;
        await api(`/api/connect/integrations/${item.id}`, { method: 'PATCH', body });
        toast(t('saved'), 'ok'); render();
      });
  });
  $$('[data-intdel]', v).forEach((b) => b.onclick = async () => {
    if (!confirm(t('confirmDelete'))) return;
    await api(`/api/connect/integrations/${b.dataset.intdel}`, { method: 'DELETE' });
    toast(t('deleted'), 'ok'); render();
  });
  $('#waGuide').onclick = async () => {
    try {
      const g = await api('/api/connect/setup-guide/whatsapp');
      openModal(`<h3>${esc(isAr() ? 'إعداد واتساب للأعمال (منصة Meta الرسمية)' : 'WhatsApp Business setup (official Meta platform)')}</h3>
        <p class="hint">${esc(isAr() ? 'حالة بيانات الاعتماد' : 'Credentials status')}: <strong>${g.credentials_configured ? (isAr() ? 'مُعدّة' : 'configured') : (isAr() ? 'غير مُعدّة بعد' : 'not configured yet')}</strong></p>
        <p class="mono">${esc(g.webhook_url)}</p>
        <ol>${(g.steps || []).map((s) => `<li style="margin:8px 0">${esc(s)}</li>`).join('')}</ol>
        <div class="modal-foot"><button class="btn" id="mClose">${esc(t('close'))}</button></div>`);
      $('#mClose').onclick = closeModal;
    } catch (e) { toast(e.message, 'err'); }
  };
}

/* =============== Analytics =============== */
async function viewAnalytics(v) {
  const d = await api('/api/crm/analytics/overview');
  const maxDay = Math.max(1, ...((d.executionsByDay || []).map((x) => Number(x.c))));
  const byDay = (d.executionsByDay || []).map((x) => `<div class="bar-row"><span class="bar-lab">${esc(x.day)}</span><span class="bar-track"><span class="bar-fill" style="display:block;width:${Math.round(Number(x.c) / maxDay * 100)}%"></span></span><strong>${esc(x.c)}</strong></div>`).join('') || `<p>${esc(t('noData'))}</p>`;
  const bars = (arr, label) => (arr || []).map((x) => `<div class="bar-row"><span class="bar-lab">${esc(x[label] || x.status || '—')}</span><span class="bar-track"><span class="bar-fill" style="display:block;width:${Math.min(100, Number(x.c) * 16)}%"></span></span><strong>${esc(x.c)}</strong></div>`).join('') || `<p>${esc(t('noData'))}</p>`;
  v.innerHTML = `<div class="grid cols-2">
    <div class="card"><h3>${esc(isAr() ? 'تنفيذات الوكلاء (آخر 14 يوماً)' : 'Agent executions (last 14 days)')}</h3>${byDay}</div>
    <div class="card"><h3>${esc(isAr() ? 'نوايا المحادثات' : 'Conversation intents')}</h3>${bars(d.intents, 'intent')}</div>
    <div class="card"><h3>${esc(isAr() ? 'حالات الدعم' : 'Service cases by status')}</h3>${bars(d.ticketStatus, 'status')}</div>
    <div class="card"><h3>${esc(isAr() ? 'العملاء المحتملون حسب الحالة' : 'Leads by status')}</h3>${bars(d.leadStatus, 'status')}</div>
  </div>`;
}

/* =============== Billing =============== */
async function viewBilling(v) {
  const [plans, sub, invs, usage, agentSubs] = await Promise.all([
    api('/api/billing/plans'), api('/api/billing/subscription'), api('/api/billing/invoices'), api('/api/billing/usage'), api('/api/billing/agent-subscriptions'),
  ]);
  const planCards = (plans.items || []).map((p) => `<div class="card">
    <h3>${esc(bi(p.name, p.name_ar))}</h3><div class="stat-num">${esc(fmtMoney(p.price_monthly, p.currency))}<span class="stat-label">/${esc(p.interval || 'month')}</span></div>
    <p>${esc(p.description || '')}</p>
    <ul style="color:var(--muted);padding-inline-start:18px">${(p.features || []).map((f) => `<li>${esc(f)}</li>`).join('')}</ul>
    <button class="btn primary block" data-plan="${esc(p.slug)}" type="button">${esc(isAr() ? 'الاشتراك / الترقية' : 'Subscribe / switch')}</button></div>`).join('');
  const invRows = (invs.items || []).map((i) => `<tr><td class="mono">${esc(i.number || i.id.slice(0, 12))}</td><td>${esc(fmtMoney(i.amount, i.currency))}</td><td>${badge(i.status)}</td><td>${esc(fmtDate(i.issued_at))}</td>
    <td>${i.status !== 'paid' ? `<button class="btn sm" data-pay="${i.id}">${esc(t('pay'))}</button>` : '✓'}</td></tr>`).join('');
  const usageRows = (usage.summary || []).map((u) => `<tr><td>${esc(u.metric)}</td><td>${esc(u.quantity)}</td><td>${esc(u.cost || 0)}</td><td>${esc(u.events)}</td></tr>`).join('');
  const aSubs = (agentSubs.items || []).map((s) => `<tr><td class="mono">${esc(String(s.agent_id).slice(0, 16))}…</td><td>${esc(s.plan)}</td><td>${badge(s.status)}</td><td>${esc(fmtDate(s.started_at))}</td></tr>`).join('');
  v.innerHTML = `
    <div class="card" style="margin-bottom:16px"><h3>${esc(isAr() ? 'اشتراكك الحالي' : 'Current subscription')}</h3>
      <p>${sub.subscription ? `${esc(isAr() ? 'الحالة' : 'Status')}: ${badge(sub.subscription.status)} · ${esc(isAr() ? 'الخطة' : 'Plan')}: <strong>${esc(sub.plan ? sub.plan.name : '—')}</strong>` : esc(t('noData'))}</p>
      ${sub.subscription && Number(sub.subscription.cancel_at_period_end || 0) === 1 ? `<p><span class="badge warn">${esc(isAr() ? 'سيلغى في نهاية الفترة الحالية' : 'Cancels at period end')}</span></p>` : ''}
      ${sub.subscription && sub.subscription.status !== 'cancelled' ? `<button class="btn danger sm" id="cancelSubBtn" type="button">${esc(isAr() ? 'إلغاء الاشتراك' : 'Cancel subscription')}</button>` : ''}
      <p class="hint">${esc(isAr() ? 'مزود الدفع' : 'Payment provider')}: <strong>${esc(plans.provider || 'manual')}</strong> — ${esc(isAr() ? 'تُفعّل بوابات الدفع عبر إعدادات الخادم (BILLING_PROVIDER) مع نفس نموذج الفواتير والأحداث.' : 'activated via server config (BILLING_PROVIDER) using the same invoice/event model.')}</p></div>
    <div class="grid cols-3">${planCards}</div>
    <div class="grid cols-2" style="margin-top:20px">
      <div><h3 class="section-title" style="margin-top:0">${esc(isAr() ? 'الفواتير' : 'Invoices')}</h3>
        <div class="table-wrap"><table><thead><tr><th>#</th><th>${esc(isAr() ? 'المبلغ' : 'Amount')}</th><th>${esc(t('status'))}</th><th>${esc(isAr() ? 'التاريخ' : 'Date')}</th><th></th></tr></thead><tbody>${invRows || emptyRow(5)}</tbody></table></div></div>
      <div><h3 class="section-title" style="margin-top:0">${esc(isAr() ? 'الاستخدام' : 'Usage')}</h3>
        <div class="table-wrap"><table><thead><tr><th>${esc(isAr() ? 'المؤشر' : 'Metric')}</th><th>${esc(isAr() ? 'الكمية' : 'Quantity')}</th><th>${esc(isAr() ? 'التكلفة' : 'Cost')}</th><th>${esc(isAr() ? 'أحداث' : 'Events')}</th></tr></thead><tbody>${usageRows || emptyRow(4)}</tbody></table></div>
        <h3 class="section-title">${esc(isAr() ? 'اشتراكات الموظفين' : 'Employee subscriptions')}</h3>
        <div class="table-wrap"><table><thead><tr><th>Agent</th><th>${esc(isAr() ? 'الخطة' : 'Plan')}</th><th>${esc(t('status'))}</th><th>${esc(isAr() ? 'بدأ' : 'Started')}</th></tr></thead><tbody>${aSubs || emptyRow(4)}</tbody></table></div></div>
    </div>`;
  $$('[data-plan]', v).forEach((b) => b.onclick = async () => {
    try {
      const r = await api('/api/billing/subscription', { method: 'POST', body: { plan_slug: b.dataset.plan } });
      if (r.checkout_url) {
        toast(isAr() ? 'جارٍ تحويلك لإتمام الدفع عبر Stripe…' : 'Redirecting to secure Stripe checkout…', 'ok');
        window.location.href = r.checkout_url;
        return;
      }
      toast(isAr() ? 'تم تحديث الاشتراك وإصدار فاتورة' : 'Subscription updated, invoice issued', 'ok');
      render();
    } catch (e) { toast(e.message, 'err'); }
  });
  const cancelBtn = $('#cancelSubBtn');
  if (cancelBtn) cancelBtn.onclick = async () => {
    if (!confirm(isAr() ? 'إلغاء الاشتراك في نهاية الفترة الحالية؟' : 'Cancel subscription at the end of the current period?')) return;
    try { await api('/api/billing/subscription/cancel', { method: 'POST', body: { at_period_end: true } }); toast(isAr() ? 'تمت جدولة الإلغاء' : 'Cancellation scheduled', 'ok'); render(); }
    catch (e) { toast(e.message, 'err'); }
  };
  $$('[data-pay]', v).forEach((b) => b.onclick = async () => {
    try { await api(`/api/billing/invoices/${b.dataset.pay}/pay`, { method: 'POST', body: {} }); toast(t('saved'), 'ok'); render(); }
    catch (e) { toast(e.message, 'err'); }
  });
}

/* =============== Settings =============== */
async function viewSettings(v) {
  const org = state.org || {};
  const members = await api('/api/orgs/current/members');
  const tokensD = await api('/api/orgs/current/api-tokens').catch(() => null);
  const apiTokens = tokensD ? (tokensD.items || []) : null;
  const memberRows = (members.items || []).map((m) => `<tr><td>${esc(m.name || '')}</td><td>${esc(m.email || '')}</td><td><span class="badge brand">${esc(m.role)}</span></td><td>${esc(fmtDate(m.created_at))}</td></tr>`).join('');
  v.innerHTML = `<div class="grid cols-2">
    <div class="card"><h3>${esc(isAr() ? 'بيانات المؤسسة' : 'Organization')}</h3>
      <label><span>${esc(isAr() ? 'الاسم' : 'Name')}</span><input id="setOrgName" value="${esc(org.name || '')}"></label>
      <label><span>${esc(isAr() ? 'اللغة' : 'Language')}</span><select id="setOrgLocale"><option value="en" ${org.locale === 'en' ? 'selected' : ''}>English</option><option value="ar" ${org.locale === 'ar' ? 'selected' : ''}>العربية</option></select></label>
      <button class="btn primary" id="setOrgSave" type="button">${esc(t('save'))}</button>
      <p class="hint" style="margin-top:10px">${esc(isAr() ? 'المعرّف' : 'ID')}: <span class="mono">${esc(org.id || '')}</span></p></div>
    <div class="card"><h3>${esc(isAr() ? 'دعوة عضو في الفريق' : 'Invite team member')}</h3>
      <label><span>${esc(isAr() ? 'البريد الإلكتروني' : 'Email')}</span><input id="invEmail" type="email"></label>
      <label><span>${esc(isAr() ? 'الدور' : 'Role')}</span><select id="invRole"><option value="member">member</option><option value="agent">agent</option><option value="manager">manager</option><option value="admin">admin</option></select></label>
      <button class="btn" id="invBtn" type="button">${esc(isAr() ? 'إنشاء دعوة' : 'Create invitation')}</button>
      <div id="invResult"></div>
      <h3 style="margin-top:18px">${esc(isAr() ? 'قبول دعوة' : 'Accept an invitation')}</h3>
      <div style="display:flex;gap:8px"><input id="accToken" placeholder="${esc(isAr() ? 'رمز الدعوة' : 'Invitation token')}"><button class="btn" id="accBtn" type="button">${esc(isAr() ? 'قبول' : 'Accept')}</button></div></div>
    <div class="card"><h3>${esc(isAr() ? 'الفريق' : 'Team members')}</h3>
      <div class="table-wrap"><table><thead><tr><th>${esc(isAr() ? 'الاسم' : 'Name')}</th><th>${esc(t('email'))}</th><th>${esc(isAr() ? 'الدور' : 'Role')}</th><th>${esc(isAr() ? 'انضم' : 'Joined')}</th></tr></thead><tbody>${memberRows || emptyRow(4)}</tbody></table></div></div>
    <div class="card"><h3>${esc(isAr() ? 'مؤسساتي' : 'My organizations')}</h3>
      <div class="table-wrap"><table><thead><tr><th>${esc(isAr() ? 'الاسم' : 'Name')}</th><th>${esc(isAr() ? 'الدور' : 'Role')}</th><th></th></tr></thead><tbody>
      ${(state.orgs || []).map((o) => `<tr><td>${esc(o.name)}</td><td><span class="badge">${esc(o.role)}</span></td><td>${o.id === org.id ? badge('active') : `<button class="btn sm" data-switch="${o.id}">${esc(isAr() ? 'تبديل' : 'Switch')}</button>`}</td></tr>`).join('')}
      </tbody></table></div>
      <div style="display:flex;gap:8px;margin-top:12px"><input id="newOrgName" placeholder="${esc(t('newOrg'))}"><button class="btn" id="newOrgBtn" type="button">＋ ${esc(t('newOrg'))}</button></div></div>
    <div class="card"><h3>🔑 ${esc(isAr() ? 'رموز وصول API' : 'API access tokens')}</h3>
      ${apiTokens === null ? `<p class="hint">${esc(isAr() ? 'إنشاء الرموز يتطلب صلاحية إدارة الفريق.' : 'Creating tokens requires the team-management capability.')}</p>` : `
      <div class="table-wrap"><table><thead><tr><th>${esc(isAr() ? 'الاسم' : 'Name')}</th><th>${esc(isAr() ? 'النطاق' : 'Scopes')}</th><th>${esc(isAr() ? 'آخر استخدام' : 'Last used')}</th><th></th></tr></thead><tbody>
      ${(apiTokens || []).map((tk) => `<tr><td>${esc(tk.name)}</td><td>${(tk.scopes || []).map((s) => `<span class="badge">${esc(s)}</span>`).join(' ')}${tk.revoked_at ? ` <span class="badge">${esc(isAr() ? 'ملغي' : 'revoked')}</span>` : ''}</td><td>${tk.last_used_at ? esc(fmtDate(tk.last_used_at)) : '—'}</td><td>${tk.revoked_at ? '' : `<button class="btn sm danger" data-tokrevoke="${tk.id}">${esc(isAr() ? 'إلغاء' : 'Revoke')}</button>`}</td></tr>`).join('') || emptyRow(4)}
      </tbody></table></div>
      <label><span>${esc(isAr() ? 'اسم الرمز' : 'Token name')}</span><input id="tokName" placeholder="${esc(isAr() ? 'مثال: تكامل المتجر' : 'e.g. storefront integration')}"></label>
      <label><span>${esc(isAr() ? 'النطاقات' : 'Scopes')}</span>
        <span style="display:flex;gap:14px"><label style="flex-direction:row;gap:6px"><input type="checkbox" id="tokRead" checked> ${esc(isAr() ? 'قراءة (GET)' : 'Read (GET)')}</label>
        <label style="flex-direction:row;gap:6px"><input type="checkbox" id="tokWrite"> ${esc(isAr() ? 'كتابة (POST/PATCH/DELETE)' : 'Write (POST/PATCH/DELETE)')}</label></span></label>
      <button class="btn primary" id="tokCreate" type="button">${esc(isAr() ? 'إنشاء رمز' : 'Create token')}</button>
      <div id="tokResult"></div>
      <p class="hint" style="margin-top:8px">${esc(isAr() ? 'يُعرض الرمز مرة واحدة فقط عند الإنشاء. احفظه في مدير أسرارك.' : 'The token is shown once, at creation. Store it in your secrets manager.')}</p>`}
    </div>
    <div class="card"><h3>${esc(isAr() ? 'الأمان والجلسات' : 'Security & sessions')}</h3>
      <label><span>${esc(isAr() ? 'كلمة المرور الحالية' : 'Current password')}</span><input id="cpCurrent" type="password" autocomplete="current-password"></label>
      <label><span>${esc(isAr() ? 'كلمة المرور الجديدة (10+ أحرف وأرقام)' : 'New password (10+ chars incl. a digit)')}</span><input id="cpNew" type="password" autocomplete="new-password"></label>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn primary" id="cpBtn" type="button">${esc(isAr() ? 'تغيير كلمة المرور' : 'Change password')}</button>
        <button class="btn danger" id="revokeBtn" type="button">${esc(isAr() ? 'إلغاء كل الجلسات' : 'Revoke all sessions')}</button>
      </div>
      <p class="hint" style="margin-top:8px">${esc(isAr() ? 'تغيير كلمة المرور أو إلغاء الجلسات يُبطل كل الجلسات السابقة فوراً.' : 'Changing your password or revoking sessions invalidates every earlier session immediately.')}</p></div>
  </div>`;
  $('#setOrgSave').onclick = async () => {
    try {
      await api('/api/orgs/current', { method: 'PATCH', body: { name: $('#setOrgName').value, locale: $('#setOrgLocale').value } });
      toast(t('saved'), 'ok'); await refreshMe(); render();
    } catch (e) { toast(e.message, 'err'); }
  };
  $('#invBtn').onclick = async () => {
    try {
      const r = await api('/api/orgs/current/invite', { method: 'POST', body: { email: $('#invEmail').value, role: $('#invRole').value } });
      $('#invResult').innerHTML = `<div class="card" style="margin-top:12px"><p>${esc(isAr() ? 'شارك هذا الرمز مع المدعو (ينتهي بعد 72 ساعة، استخدام واحد):' : 'Share this token with the invitee (expires in 72h, single use):')}</p><p class="mono">${esc(r.token)}</p></div>`;
    } catch (e) { toast(e.message, 'err'); }
  };
  $('#accBtn').onclick = async () => {
    try {
      await api('/api/orgs/invitations/accept', { method: 'POST', body: { token: $('#accToken').value.trim() } });
      toast(t('saved'), 'ok'); await refreshMe(); render();
    } catch (e) { toast(e.message, 'err'); }
  };
  $$('[data-switch]', v).forEach((b) => b.onclick = async () => { await switchOrg(b.dataset.switch); });
  $('#cpBtn').onclick = async () => {
    try {
      await api('/api/auth/change-password', { method: 'POST', body: { current_password: $('#cpCurrent').value, new_password: $('#cpNew').value } });
      toast(isAr() ? 'تم تغيير كلمة المرور وإبطال الجلسات القديمة' : 'Password changed; old sessions revoked', 'ok');
      $('#cpCurrent').value = ''; $('#cpNew').value = '';
    } catch (e) { toast(e.message, 'err'); }
  };
  $('#revokeBtn').onclick = async () => {
    if (!confirm(isAr() ? 'إلغاء كل الجلسات وتسجيل الخروج من كل الأجهزة؟' : 'Revoke all sessions and sign out everywhere?')) return;
    try { await api('/api/auth/revoke-sessions', { method: 'POST', body: {} }); state.user = null; showAuth(); }
    catch (e) { toast(e.message, 'err'); }
  };
  $$('[data-tokrevoke]', v).forEach((b) => b.onclick = async () => {
    if (!confirm(isAr() ? 'إلغاء هذا الرمز نهائياً؟' : 'Revoke this token permanently?')) return;
    try { await api(`/api/orgs/current/api-tokens/${b.dataset.tokrevoke}`, { method: 'DELETE' }); toast(t('saved'), 'ok'); render(); }
    catch (e) { toast(e.message, 'err'); }
  });
  const tokCreateBtn = $('#tokCreate');
  if (tokCreateBtn) tokCreateBtn.onclick = async () => {
    try {
      const scopes = [];
      if ($('#tokRead').checked) scopes.push('read');
      if ($('#tokWrite').checked) scopes.push('write');
      if (!scopes.length) throw new Error(isAr() ? 'اختر نطاقاً واحداً على الأقل' : 'Pick at least one scope');
      const r = await api('/api/orgs/current/api-tokens', { method: 'POST', body: { name: $('#tokName').value.trim() || 'API token', scopes } });
      $('#tokResult').innerHTML = `<div class="card" style="margin-top:12px"><p>${esc(isAr() ? 'انسخ الرمز الآن — لن يظهر مرة أخرى:' : 'Copy the token now — it will not be shown again:')}</p><p class="mono" style="word-break:break-all">${esc(r.token)}</p></div>`;
    } catch (e) { toast(e.message, 'err'); }
  };
  $('#newOrgBtn').onclick = async () => {
    const name = $('#newOrgName').value.trim();
    if (!name) return;
    await api('/api/orgs', { method: 'POST', body: { name, locale: state.locale } });
    toast(t('saved'), 'ok'); await refreshMe(); navigate('dashboard');
  };
}

/* =============== Admin =============== */
async function viewAdmin(v) {
  if (!state.user || !state.user.isPlatformAdmin) {
    v.innerHTML = `<div class="card"><h3>${esc(isAr() ? 'صلاحيات المنصة مطلوبة' : 'Platform privileges required')}</h3><p>${esc(isAr() ? 'هذه المنطقة لمشغّلي منصة ENJAZ FORCE فقط.' : 'This area is reserved for ENJAZ FORCE platform operators.')}</p></div>`;
    return;
  }
  const [ov, health, orgs, users, templates, events] = await Promise.all([
    api('/api/admin/overview'), api('/api/admin/health'), api('/api/admin/organizations'), api('/api/admin/users'), api('/api/admin/templates'), api('/api/admin/security-events?limit=30'),
  ]);
  v.innerHTML = `
    <div class="grid cols-4">
      ${statCard(isAr() ? 'المؤسسات' : 'Organizations', ov.organizations)}
      ${statCard(isAr() ? 'المستخدمون' : 'Users', ov.users)}
      ${statCard(isAr() ? 'موظفون مثبّتون' : 'Installed agents', ov.installedAgents)}
      ${statCard(isAr() ? 'إجمالي التنفيذات' : 'Total executions', ov.executions)}
    </div>
    <div class="card" style="margin-top:16px"><h3>${esc(isAr() ? 'صحة النظام' : 'System health')}</h3><pre class="log">${esc(JSON.stringify(health, null, 2))}</pre></div>
    <div class="grid cols-2" style="margin-top:16px">
      <div><h3 class="section-title" style="margin-top:0">${esc(isAr() ? 'المؤسسات' : 'Organizations')}</h3>
        <div class="table-wrap"><table><thead><tr><th>${esc(isAr() ? 'الاسم' : 'Name')}</th><th>${esc(t('status'))}</th><th>${esc(isAr() ? 'أعضاء' : 'Members')}</th><th>${esc(isAr() ? 'وكلاء' : 'Agents')}</th><th></th></tr></thead><tbody>
        ${(orgs.items || []).map((o) => `<tr><td>${esc(o.name)}<div class="hint mono">${esc(o.slug)}</div></td><td>${badge(o.status)}</td><td>${esc(o.members)}</td><td>${esc(o.agents)}</td><td><div class="row-actions"><button class="btn sm" data-orgmembers="${o.id}">${esc(isAr() ? 'الأعضاء' : 'Members')}</button><button class="btn sm ghost" data-orgtoggle="${o.id}:${o.status === 'active' ? 'suspended' : 'active'}">${o.status === 'active' ? esc(t('suspend')) : esc(t('activate'))}</button></div></td></tr>`).join('')}
        </tbody></table></div></div>
      <div><h3 class="section-title" style="margin-top:0">${esc(isAr() ? 'أحداث الأمان' : 'Security events')}</h3>
        <div class="table-wrap"><table><thead><tr><th>${esc(isAr() ? 'الوقت' : 'Time')}</th><th>${esc(isAr() ? 'النوع' : 'Type')}</th><th>${esc(isAr() ? 'الخطورة' : 'Severity')}</th></tr></thead><tbody>
        ${(events.items || []).map((e) => `<tr><td>${esc(fmtDate(e.created_at))}</td><td>${esc(e.type)}</td><td>${badge(e.severity === 'high' ? 'failed' : e.severity === 'warn' ? 'draft' : 'active')}</td></tr>`).join('') || emptyRow(3)}
        </tbody></table></div></div>
    </div>
    <h3 class="section-title">${esc(isAr() ? 'كتالوج الموظفين (النشر)' : 'Employee catalog (publishing)')}</h3>
    <div class="table-wrap"><table><thead><tr><th>${esc(isAr() ? 'الموظف' : 'Employee')}</th><th>${esc(isAr() ? 'الفئة' : 'Category')}</th><th>${esc(t('status'))}</th><th></th></tr></thead><tbody>
    ${(templates.items || []).map((x) => `<tr><td>${esc(x.name)}</td><td>${esc(x.category)}</td><td>${badge(x.status)}</td><td><button class="btn sm" data-tpl="${x.id}:${x.status === 'published' ? 'draft' : 'published'}">${x.status === 'published' ? (isAr() ? 'إخفاء' : 'Unpublish') : (isAr() ? 'نشر' : 'Publish')}</button></td></tr>`).join('')}
    </tbody></table></div>
    <h3 class="section-title">${esc(isAr() ? 'المستخدمون' : 'Users')}</h3>
    <div class="table-wrap"><table><thead><tr><th>${esc(isAr() ? 'الاسم' : 'Name')}</th><th>${esc(t('email'))}</th><th>${esc(isAr() ? 'مشرف منصة' : 'Platform admin')}</th><th>${esc(isAr() ? 'أُنشئ' : 'Created')}</th></tr></thead><tbody>
    ${(users.items || []).map((u) => `<tr><td>${esc(u.name)}</td><td>${esc(u.email)}</td><td>${u.is_platform_admin ? badge('active') : '—'}</td><td>${esc(fmtDate(u.created_at))}</td></tr>`).join('')}
    </tbody></table></div>`;
  $$('[data-orgtoggle]', v).forEach((b) => b.onclick = async () => {
    const [id, st] = b.dataset.orgtoggle.split(':');
    await api(`/api/admin/organizations/${id}`, { method: 'PATCH', body: { status: st } });
    toast(t('saved'), 'ok'); render();
  });
  $$('[data-orgmembers]', v).forEach((b) => b.onclick = async () => {
    try {
      const d = await api(`/api/admin/organizations/${b.dataset.orgmembers}/members`);
      const roles = ['owner', 'admin', 'manager', 'agent', 'member'];
      openModal(`<h3>${esc(isAr() ? 'أعضاء المؤسسة' : 'Organization members')}</h3>
        ${(d.items || []).map((m) => `<div style="display:flex;gap:8px;align-items:center;margin-bottom:10px;flex-wrap:wrap">
          <strong style="min-width:140px">${esc(m.name || '')}</strong><span class="hint">${esc(m.email || '')}</span>
          <select data-mrole="${esc(b.dataset.orgmembers)}:${esc(m.user_id)}">${roles.map((r) => `<option value="${r}" ${r === m.role ? 'selected' : ''}>${r}</option>`).join('')}</select>
          <button class="btn sm danger" data-mremove="${esc(b.dataset.orgmembers)}:${esc(m.user_id)}">${esc(t('delete'))}</button></div>`).join('') || `<p>${esc(t('noData'))}</p>`}
        <div class="modal-foot"><button class="btn" id="mClose">${esc(t('close'))}</button></div>`);
      $('#mClose').onclick = closeModal;
      $$('[data-mrole]').forEach((selEl) => selEl.onchange = async () => {
        const [orgId, userId] = selEl.dataset.mrole.split(':');
        try { await api(`/api/admin/organizations/${orgId}/members/${userId}`, { method: 'PATCH', body: { role: selEl.value } }); toast(t('saved'), 'ok'); }
        catch (e) { toast(e.message, 'err'); }
      });
      $$('[data-mremove]').forEach((btn) => btn.onclick = async () => {
        if (!confirm(t('confirmDelete'))) return;
        const [orgId, userId] = btn.dataset.mremove.split(':');
        try { await api(`/api/admin/organizations/${orgId}/members/${userId}`, { method: 'DELETE' }); toast(t('deleted'), 'ok'); closeModal(); render(); }
        catch (e) { toast(e.message, 'err'); }
      });
    } catch (e) { toast(e.message, 'err'); }
  });
  $$('[data-tpl]', v).forEach((b) => b.onclick = async () => {
    const [id, st] = b.dataset.tpl.split(':');
    await api(`/api/admin/templates/${id}`, { method: 'PATCH', body: { status: st } });
    toast(t('saved'), 'ok'); render();
  });
}

/* =============== session boot =============== */
async function refreshMe() {
  const d = await api('/api/auth/me');
  state.user = d.user; state.org = d.org; state.orgs = d.orgs || []; state.membership = d.membership;
  if (d.user && d.user.locale && !localStorage.getItem('enf_locale')) state.locale = d.user.locale;
  $('#userName').textContent = d.user.name;
  $('#userEmail').textContent = d.user.email;
  $('#userAvatar').textContent = (d.user.name || 'U').trim().charAt(0).toUpperCase();
  const selEl = $('#orgSelect');
  selEl.innerHTML = (d.orgs || []).map((o) => `<option value="${esc(o.id)}" ${d.org && o.id === d.org.id ? 'selected' : ''}>${esc(o.name)}</option>`).join('') || `<option value="">—</option>`;
}
async function switchOrg(orgId) {
  await api('/api/orgs/switch', { method: 'POST', body: { orgId } });
  await refreshMe();
  toast(isAr() ? 'تم تبديل المؤسسة' : 'Workspace switched', 'ok');
  navigate('dashboard');
}
async function bootApp() {
  $('#authView').classList.add('hidden');
  $('#appView').classList.remove('hidden');
  applyTheme(); applyLocale();
  await refreshMe();
  const h = location.hash.replace('#/', '').replace('#', '');
  if (h) {
    const parts = h.split('/');
    if (parts[0] === 'crm' && parts[1]) { state.crmEntity = parts[1]; state.route = 'crm'; }
    else if (parts[0] === 'store-detail' && parts[1]) { state.route = 'store-detail'; state.detailSlug = parts[1]; }
    else if (parts[0]) state.route = parts[0];
  }
  navigate(state.route || 'dashboard', true);
}
function showAuth() {
  $('#appView').classList.add('hidden');
  $('#authView').classList.remove('hidden');
}

/* =============== wiring =============== */
document.addEventListener('DOMContentLoaded', async () => {
  applyTheme(); applyLocale();
  const showAuthForm = (id) => { ['loginForm', 'registerForm', 'forgotForm', 'resetForm'].forEach((f) => $('#' + f).classList.toggle('hidden', f !== id)); };
  $('#tabLogin').onclick = () => { $('#tabLogin').classList.add('active'); $('#tabRegister').classList.remove('active'); showAuthForm('loginForm'); };
  $('#tabRegister').onclick = () => { $('#tabRegister').classList.add('active'); $('#tabLogin').classList.remove('active'); showAuthForm('registerForm'); };
  $('#forgotBtn').onclick = () => showAuthForm('forgotForm');
  $$('.auth-back').forEach((b) => b.onclick = () => { $('#tabLogin').classList.add('active'); $('#tabRegister').classList.remove('active'); showAuthForm('loginForm'); });
  $('#authLocaleBtn').onclick = () => setLocale(isAr() ? 'en' : 'ar');
  $('#authThemeBtn').onclick = () => { state.theme = state.theme === 'dark' ? 'light' : 'dark'; applyTheme(); };
  $('#localeBtn').onclick = () => setLocale(isAr() ? 'en' : 'ar');
  $('#themeBtn').onclick = () => { state.theme = state.theme === 'dark' ? 'light' : 'dark'; applyTheme(); };
  $('#menuBtn').onclick = () => $('#sidebar').classList.toggle('open');
  $('#logoutBtn').onclick = async () => { try { await api('/api/auth/logout', { method: 'POST', body: {} }); } catch (e) {} state.user = null; showAuth(); };
  $('#orgSelect').onchange = (e) => switchOrg(e.target.value);
  $('#loginForm').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try { await api('/api/auth/login', { method: 'POST', body: { email: fd.get('email'), password: fd.get('password') } }); await bootApp(); }
    catch (err) { $('#loginError').textContent = err.message; }
  };
  $('#registerForm').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await api('/api/auth/register', { method: 'POST', body: { name: fd.get('name'), email: fd.get('email'), password: fd.get('password'), orgName: fd.get('orgName'), locale: state.locale } });
      await bootApp(); toast(isAr() ? 'مرحباً بك في ENJAZ FORCE' : 'Welcome to ENJAZ FORCE', 'ok');
    } catch (err) { $('#registerError').textContent = err.message; }
  };
  $('#forgotForm').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await api('/api/auth/forgot-password', { method: 'POST', body: { email: fd.get('email') } });
      $('#forgotMsg').textContent = isAr() ? 'إذا وُجد حساب بهذا البريد، أُرسل رابط الاستعادة الآن. تحقق من بريدك (ومن مجلد الرسائل غير المرغوبة).' : 'If an account exists for this email, a reset link was just sent. Check your inbox (and spam folder).';
    } catch (err) { $('#forgotMsg').textContent = err.message; }
  };
  $('#resetForm').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await api('/api/auth/reset-password', { method: 'POST', body: { token: $('#resetToken').value, new_password: fd.get('new_password') } });
      history.replaceState(null, '', location.pathname + location.search);
      showAuthForm('loginForm');
      toast(isAr() ? 'تم تحديث كلمة المرور — سجّل دخولك بها' : 'Password updated — sign in with it', 'ok');
    } catch (err) { $('#resetError').textContent = err.message; }
  };
  const resetMatch = location.hash.match(/reset=([^&]+)/);
  if (resetMatch) {
    $('#resetToken').value = decodeURIComponent(resetMatch[1]);
    showAuthForm('resetForm');
  } else {
    try {
      const me = await api('/api/auth/me');
      if (me && me.user) { await bootApp(); return; }
    } catch (e) { /* unauthenticated */ }
  }
  showAuth();
});
