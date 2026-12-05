'use strict';

/* =====================================================
   1) أدوات عامة
   ===================================================== */
const $ = (s, r = document) => r.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const todayStr = () => new Date().toISOString().slice(0, 10);

/* =====================================================
   2) طبقة قاعدة البيانات
   حالياً: localStorage (للتجربة).
   لاحقاً: استبدل محتوى الدوال دي فقط بنداءات للـ Backend/Database
   وباقي الكود هيفضل شغال بدون أي تعديل.
   ===================================================== */
const DB = {
  async list(t) { return JSON.parse(localStorage.getItem('clinic_' + t) || '[]'); },
  async save(t, rows) { localStorage.setItem('clinic_' + t, JSON.stringify(rows)); },
  async add(t, o) { const r = await this.list(t); o.id = uid(); r.push(o); await this.save(t, r); return o; },
  async update(t, id, o) {
    const r = await this.list(t);
    const i = r.findIndex(x => x.id === id);
    if (i > -1) { r[i] = { ...r[i], ...o }; await this.save(t, r); }
  },
  async remove(t, id) { await this.save(t, (await this.list(t)).filter(x => x.id !== id)); }
};

async function seedStaff() {
  if ((await DB.list('staff')).length) return;
  const rows = [
    { name: 'الدكتور', role: 'دكتور', username: 'doctor', password: '1234', phone: '' },
    { name: 'مساعد 1', role: 'مساعد', username: 'assistant1', password: '1234', phone: '' },
    { name: 'مساعد 2', role: 'مساعد', username: 'assistant2', password: '1234', phone: '' },
    { name: 'مساعد 3', role: 'مساعد', username: 'assistant3', password: '1234', phone: '' },
    { name: 'مساعد 4', role: 'مساعد', username: 'assistant4', password: '1234', phone: '' }
  ];
  for (const r of rows) await DB.add('staff', r);
}

/* =====================================================
   3) الجلسة وتسجيل الدخول
   ===================================================== */
const Auth = {
  user() { try { return JSON.parse(sessionStorage.getItem('clinic_user')); } catch { return null; } },
  async login(username, password) {
    const u = (await DB.list('staff')).find(s => s.username === username && s.password === password);
    if (!u) return false;
    sessionStorage.setItem('clinic_user', JSON.stringify({ id: u.id, name: u.name, role: u.role }));
    return true;
  },
  logout() { sessionStorage.removeItem('clinic_user'); location.href = 'index.html'; }
};

/* =====================================================
   4) تعريف الجداول والحقول
   t: نوع الحقل (text, date, time, number, tel, select, textarea, patient, password)
   ===================================================== */
const SCHEMAS = {
  patients: {
    title: 'المرضى', single: 'مريض', sort: 'name',
    fields: [
      { k: 'name', l: 'اسم الطفل', req: 1 },
      { k: 'birth', l: 'تاريخ الميلاد', t: 'date', req: 1 },
      { k: 'gender', l: 'النوع', t: 'select', o: ['ذكر', 'أنثى'] },
      { k: 'parent', l: 'ولي الأمر', req: 1 },
      { k: 'phone', l: 'الموبايل', t: 'tel', req: 1 },
      { k: 'notes', l: 'ملاحظات / حساسية', t: 'textarea', full: 1, hide: 1 }
    ]
  },
  appointments: {
    title: 'المواعيد', single: 'موعد', sort: 'date',
    fields: [
      { k: 'patientId', l: 'الطفل', t: 'patient', req: 1 },
      { k: 'date', l: 'التاريخ', t: 'date', req: 1 },
      { k: 'time', l: 'الوقت', t: 'time', req: 1 },
      { k: 'type', l: 'نوع الزيارة', t: 'select', o: ['كشف', 'إعادة', 'استشارة', 'تطعيم'] },
      { k: 'status', l: 'الحالة', t: 'select', o: ['محجوز', 'تم', 'ملغي'] },
      { k: 'notes', l: 'ملاحظات', t: 'textarea', full: 1, hide: 1 }
    ]
  },
  visits: {
    title: 'الكشوفات', single: 'كشف', sort: 'date',
    fields: [
      { k: 'patientId', l: 'الطفل', t: 'patient', req: 1 },
      { k: 'date', l: 'التاريخ', t: 'date', req: 1 },
      { k: 'weight', l: 'الوزن (كجم)', t: 'number' },
      { k: 'height', l: 'الطول (سم)', t: 'number' },
      { k: 'temp', l: 'الحرارة (°م)', t: 'number', hide: 1 },
      { k: 'diagnosis', l: 'التشخيص', req: 1 },
      { k: 'prescription', l: 'الروشتة / العلاج', t: 'textarea', full: 1, hide: 1 },
      { k: 'notes', l: 'ملاحظات', t: 'textarea', full: 1, hide: 1 }
    ],
    print: true
  },
  vaccines: {
    title: 'التطعيمات', single: 'تطعيم', sort: 'date',
    fields: [
      { k: 'patientId', l: 'الطفل', t: 'patient', req: 1 },
      { k: 'vaccine', l: 'اسم التطعيم', req: 1 },
      { k: 'date', l: 'تاريخ التطعيم', t: 'date', req: 1 },
      { k: 'nextDate', l: 'الجرعة القادمة', t: 'date' },
      { k: 'notes', l: 'ملاحظات', t: 'textarea', full: 1, hide: 1 }
    ]
  },
  billing: {
    title: 'الحسابات', single: 'فاتورة', sort: 'date',
    fields: [
      { k: 'patientId', l: 'الطفل', t: 'patient', req: 1 },
      { k: 'date', l: 'التاريخ', t: 'date', req: 1 },
      { k: 'amount', l: 'المبلغ (ج.م)', t: 'number', req: 1 },
      { k: 'method', l: 'طريقة الدفع', t: 'select', o: ['كاش', 'فيزا', 'محفظة'] },
      { k: 'status', l: 'الحالة', t: 'select', o: ['مدفوع', 'جزئي', 'غير مدفوع'] }
    ]
  },
  staff: {
    title: 'الفريق', single: 'عضو', sort: 'name', doctorOnly: true,
    fields: [
      { k: 'name', l: 'الاسم', req: 1 },
      { k: 'role', l: 'الوظيفة', t: 'select', o: ['دكتور', 'مساعد'] },
      { k: 'username', l: 'اسم المستخدم', req: 1 },
      { k: 'password', l: 'كلمة المرور', t: 'password', req: 1, hide: 1 },
      { k: 'phone', l: 'الموبايل', t: 'tel' }
    ]
  }
};

const NAV = [
  ['dashboard', '🏠', 'لوحة التحكم'],
  ['patients', '🧒', 'المرضى'],
  ['appointments', '📅', 'المواعيد'],
  ['visits', '🩺', 'الكشوفات'],
  ['vaccines', '💉', 'التطعيمات'],
  ['billing', '💰', 'الحسابات'],
  ['staff', '👩‍⚕️', 'الفريق']
];

/* =====================================================
   5) دوال العرض
   ===================================================== */
function age(birth) {
  if (!birth) return '';
  const b = new Date(birth), n = new Date();
  let m = (n.getFullYear() - b.getFullYear()) * 12 + n.getMonth() - b.getMonth();
  if (n.getDate() < b.getDate()) m--;
  if (m < 0) return '';
  const y = Math.floor(m / 12), mm = m % 12;
  if (y === 0) return `${mm} شهر`;
  return mm ? `${y} سنة و${mm} شهر` : `${y} سنة`;
}

function badge(v) {
  const good = ['تم', 'مدفوع'], warn = ['محجوز', 'جزئي'], bad = ['ملغي', 'غير مدفوع'];
  const c = good.includes(v) ? 'good' : warn.includes(v) ? 'warn' : bad.includes(v) ? 'bad' : '';
  return `<span class="badge ${c}">${esc(v)}</span>`;
}

function cell(f, row, pmap) {
  const v = row[f.k];
  if (f.t === 'patient') return esc(pmap[v] || '—');
  if (f.k === 'birth') return v ? `${esc(v)} <small>(${age(v)})</small>` : '—';
  if (f.k === 'status') return badge(v);
  if (f.k === 'amount') return v === '' || v == null ? '—' : `${esc(v)} ج.م`;
  return esc(v || '—');
}

function layout(page, user, inner) {
  const links = NAV
    .filter(([k]) => !(SCHEMAS[k]?.doctorOnly && user.role !== 'دكتور'))
    .map(([k, i, l]) => `<a href="${k}.html" class="${k === page ? 'active' : ''}"><span>${i}</span>${l}</a>`)
    .join('');
  return `
  <div class="topbar"><span>🧸 عيادة بسمة</span><button id="menuBtn" aria-label="القائمة">☰</button></div>
  <div class="shell">
    <aside class="sidebar" id="sidebar">
      <div class="brand"><div class="logo">🧸</div>عيادة بسمة</div>
      <nav class="nav">${links}</nav>
      <div class="spacer"></div>
      <div class="userbox"><b>${esc(user.name)}</b>${esc(user.role)}<button id="logoutBtn">تسجيل الخروج</button></div>
    </aside>
    <main class="main">${inner}</main>
  </div>`;
}

/* =====================================================
   6) صفحة تسجيل الدخول
   ===================================================== */
async function loginPage() {
  await seedStaff();
  if (Auth.user()) { location.href = 'dashboard.html'; return; }
  $('#app').innerHTML = `
  <div class="login-wrap">
    <div class="login-art"><img src="hero.svg" alt="عيادة بسمة"></div>
    <div class="login-box">
      <form class="login-form" id="loginForm">
        <h1>أهلاً بك 👋</h1>
        <p class="hint">سجّل دخولك لإدارة عيادة بسمة.<br>تجربة: doctor / 1234</p>
        <div id="err"></div>
        <div><label for="u">اسم المستخدم</label><input id="u" required autocomplete="username"></div>
        <div><label for="p">كلمة المرور</label><input id="p" type="password" required autocomplete="current-password"></div>
        <button class="btn" type="submit">دخول</button>
      </form>
    </div>
  </div>`;
  $('#loginForm').onsubmit = async e => {
    e.preventDefault();
    if (await Auth.login($('#u').value.trim(), $('#p').value)) location.href = 'dashboard.html';
    else $('#err').innerHTML = '<div class="error">اسم المستخدم أو كلمة المرور غير صحيحة</div>';
  };
}

/* =====================================================
   7) لوحة التحكم
   ===================================================== */
async function dashboardPage(user) {
  const [patients, appts, visits, bills] = await Promise.all(
    ['patients', 'appointments', 'visits', 'billing'].map(t => DB.list(t)));
  const pmap = Object.fromEntries(patients.map(p => [p.id, p.name]));
  const today = todayStr(), month = today.slice(0, 7);
  const todays = appts.filter(a => a.date === today).sort((a, b) => (a.time || '').localeCompare(b.time || ''));
  const income = bills.filter(b => b.date === today && b.status !== 'غير مدفوع').reduce((s, b) => s + Number(b.amount || 0), 0);

  const rows = todays.length
    ? todays.map(a => `<tr><td data-label="الوقت">${esc(a.time)}</td><td data-label="الطفل">${esc(pmap[a.patientId] || '—')}</td><td data-label="النوع">${esc(a.type || '')}</td><td data-label="الحالة">${badge(a.status)}</td></tr>`).join('')
    : `<tr><td colspan="4" class="empty">مفيش مواعيد النهارده. اضغط "موعد جديد" لحجز أول موعد.</td></tr>`;

  $('#app').innerHTML = layout('dashboard', user, `
    <section class="hero">
      <div class="hero-text">
        <h1>أهلاً ${esc(user.name)}،<br>يوم جميل مع الصغار</h1>
        <p>تابع مواعيد اليوم وسجّل الكشوفات والتطعيمات من مكان واحد.</p>
        <a class="btn" href="appointments.html">+ موعد جديد</a>
      </div>
      <img src="hero.svg" alt="دب لطيف مع سماعة طبيب">
    </section>
    <section class="stats">
      <div class="stat"><span>عدد المرضى</span><b>${patients.length}</b></div>
      <div class="stat"><span>مواعيد اليوم</span><b>${todays.length}</b></div>
      <div class="stat"><span>كشوفات الشهر</span><b>${visits.filter(v => (v.date || '').startsWith(month)).length}</b></div>
      <div class="stat"><span>إيراد اليوم (ج.م)</span><b>${income}</b></div>
    </section>
    <section class="card">
      <h2>مواعيد اليوم</h2>
      <div class="table-wrap"><table class="responsive">
        <thead><tr><th>الوقت</th><th>الطفل</th><th>النوع</th><th>الحالة</th></tr></thead>
        <tbody>${rows}</tbody>
      </table></div>
    </section>`);
}

/* =====================================================
   8) صفحات الجداول (إضافة / تعديل / حذف / بحث)
   ===================================================== */
async function listPage(key, user) {
  const S = SCHEMAS[key];
  if (S.doctorOnly && user.role !== 'دكتور') { location.href = 'dashboard.html'; return; }

  $('#app').innerHTML = layout(key, user, `
    <div class="page-head"><h1>${S.title}</h1><button class="btn" id="addBtn">+ ${S.single} جديد</button></div>
    <div class="card">
      <div class="toolbar"><input type="search" id="q" placeholder="ابحث..." aria-label="بحث"></div>
      <div class="table-wrap"><table class="responsive" id="tbl"></table></div>
    </div>`);

  let rows = [], pmap = {};
  const cols = S.fields.filter(f => !f.hide);

  async function load() {
    rows = await DB.list(key);
    pmap = Object.fromEntries((await DB.list('patients')).map(p => [p.id, p.name]));
    draw();
  }

  function draw() {
    const q = $('#q').value.trim().toLowerCase();
    let data = rows.map(r => ({ r, text: cols.map(f => String(f.t === 'patient' ? pmap[r[f.k]] : r[f.k] ?? '')).join(' ').toLowerCase() }))
      .filter(x => !q || x.text.includes(q)).map(x => x.r);
    const sk = S.sort;
    data.sort((a, b) => sk === 'date' ? String(b[sk] || '').localeCompare(String(a[sk] || '')) : String(a[sk] || '').localeCompare(String(b[sk] || ''), 'ar'));

    const head = cols.map(f => `<th>${f.l}</th>`).join('') + '<th></th>';
    const body = data.length ? data.map(r => `
      <tr>${cols.map(f => `<td data-label="${f.l}">${cell(f, r, pmap)}</td>`).join('')}
        <td class="actions">
          ${S.print ? `<button class="btn light sm" data-act="print" data-id="${r.id}">طباعة</button>` : ''}
          <button class="btn light sm" data-act="edit" data-id="${r.id}">تعديل</button>
          <button class="btn danger sm" data-act="del" data-id="${r.id}">حذف</button>
        </td></tr>`).join('')
      : `<tr><td colspan="${cols.length + 1}" class="empty">لا توجد بيانات بعد. اضغط "+ ${S.single} جديد" للبدء.</td></tr>`;
    $('#tbl').innerHTML = `<thead><tr>${head}</tr></thead><tbody>${body}</tbody>`;
  }

  async function openForm(row) {
    const patients = await DB.list('patients');
    if (S.fields.some(f => f.t === 'patient') && !patients.length) {
      alert('أضف مريضاً أولاً من صفحة المرضى.');
      return;
    }
    const inputs = S.fields.map(f => {
      const v = row ? (row[f.k] ?? '') : (f.k === 'date' ? todayStr() : '');
      const req = f.req ? 'required' : '';
      let el;
      if (f.t === 'select') el = `<select name="${f.k}" ${req}>${f.o.map(o => `<option ${o === v ? 'selected' : ''}>${o}</option>`).join('')}</select>`;
      else if (f.t === 'patient') el = `<select name="${f.k}" required>${patients.map(p => `<option value="${p.id}" ${p.id === v ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>`;
      else if (f.t === 'textarea') el = `<textarea name="${f.k}">${esc(v)}</textarea>`;
      else el = `<input name="${f.k}" type="${f.t || 'text'}" value="${esc(v)}" ${f.t === 'number' ? 'step="any" min="0"' : ''} ${req}>`;
      return `<div class="${f.full ? 'full' : ''}"><label>${f.l}</label>${el}</div>`;
    }).join('');

    const bg = document.createElement('div');
    bg.className = 'modal-bg';
    bg.innerHTML = `<form class="modal"><h2>${row ? 'تعديل' : 'إضافة'} ${S.single}</h2>
      <div class="form-grid">${inputs}</div>
      <div class="modal-actions"><button class="btn" type="submit">حفظ</button><button class="btn light" type="button" id="cancel">إلغاء</button></div></form>`;
    document.body.appendChild(bg);
    const close = () => bg.remove();
    $('#cancel', bg).onclick = close;
    bg.onclick = e => { if (e.target === bg) close(); };
    $('form', bg).onsubmit = async e => {
      e.preventDefault();
      const obj = Object.fromEntries(new FormData(e.target));
      if (row) await DB.update(key, row.id, obj); else await DB.add(key, obj);
      close(); load();
    };
  }

  function printRx(r) {
    const w = window.open('', '_blank');
    if (!w) return;
    w.document.write(`<html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>روشتة</title>
      <style>body{font-family:Cairo,Arial,sans-serif;padding:32px}h1{color:#0b7a78}hr{border:1px solid #0f9d9a}pre{font:inherit;white-space:pre-wrap;font-size:1.1rem}</style></head>
      <body><h1>🧸 عيادة بسمة</h1><hr>
      <p><b>الطفل:</b> ${esc(pmap[r.patientId] || '')} &nbsp; <b>التاريخ:</b> ${esc(r.date)}</p>
      <p><b>التشخيص:</b> ${esc(r.diagnosis)}</p><h3>العلاج</h3><pre>${esc(r.prescription)}</pre>
      <script>window.onload=()=>window.print()<\/script></body></html>`);
    w.document.close();
  }

  $('#addBtn').onclick = () => openForm(null);
  $('#q').oninput = draw;
  $('#tbl').onclick = async e => {
    const b = e.target.closest('button[data-act]');
    if (!b) return;
    const row = rows.find(r => r.id === b.dataset.id);
    if (b.dataset.act === 'edit') openForm(row);
    else if (b.dataset.act === 'print') printRx(row);
    else if (b.dataset.act === 'del' && confirm('تأكيد الحذف؟')) { await DB.remove(key, row.id); load(); }
  };
  load();
}

/* =====================================================
   9) التشغيل
   ===================================================== */
(async function init() {
  const page = document.body.dataset.page;
  if (page === 'login') return loginPage();

  await seedStaff();
  const user = Auth.user();
  if (!user) { location.href = 'index.html'; return; }

  if (page === 'dashboard') await dashboardPage(user);
  else await listPage(page, user);

  $('#logoutBtn').onclick = Auth.logout;
  const menu = $('#menuBtn'), side = $('#sidebar');
  if (menu) menu.onclick = () => side.classList.toggle('open');
})();
