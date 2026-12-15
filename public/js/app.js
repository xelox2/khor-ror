// Main Frontend Controller for all 4 Roles: academic, teacher, student, advisor
const state = {
  user: null,
  term: '2/2567',
  terms: ['2/2567'],
  branding: {
    college_name: 'วิทยาลัยอาชีวศึกษาฉะเชิงเทรา',
    college_logo_url: '/images/college-logo.png',
    current_term: '2/2567',
  },
  currentView: null,
  khorRorItems: [],
  khorRorPage: 1,
  khorRorFilters: { status: 'all', department: 'all', search: '' },
  stats: null,
  teacherData: null,
  studentEnrollments: [],
  advisorStudents: [],
  departments: [],
  usersList: [],
  usersAdvisors: [],
  usersPage: 1,
  usersFilters: { search: '', role: 'all' },
};

function renderPagination(currentPage, totalPages, totalItems, onPageFnName) {
  if (totalItems === 0) return '';
  const pages = [];
  const start = Math.max(1, currentPage - 2);
  const end = Math.min(totalPages, currentPage + 2);
  for (let i = start; i <= end; i++) pages.push(i);

  return `
    <div class="no-print px-4 py-3.5 border-t border-surface-container bg-surface-container-low/40 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
      <div class="text-secondary font-medium">
        แสดงหน้า <strong class="text-on-surface">${currentPage}</strong> จาก <strong class="text-on-surface">${totalPages}</strong> (ทั้งหมด ${totalItems} รายการ)
      </div>
      <div class="flex items-center gap-1.5 flex-wrap justify-center">
        <button onclick="${onPageFnName}(${currentPage - 1})" ${currentPage <= 1 ? 'disabled' : ''}
          class="px-3 py-1.5 rounded-lg border border-surface-container bg-white text-on-surface font-semibold hover:bg-surface-container disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1">
          <span class="material-symbols-outlined text-base">chevron_left</span> ก่อนหน้า
        </button>
        ${start > 1 ? `<button onclick="${onPageFnName}(1)" class="px-2.5 py-1.5 rounded-lg border border-surface-container bg-white hover:bg-surface-container font-semibold">1</button>${start > 2 ? '<span class="px-1 text-secondary">...</span>' : ''}` : ''}
        ${pages.map((p) => `
          <button onclick="${onPageFnName}(${p})"
            class="px-3 py-1.5 rounded-lg font-bold transition ${p === currentPage ? 'bg-primary text-on-primary shadow-sm' : 'border border-surface-container bg-white text-on-surface hover:bg-surface-container'}">
            ${p}
          </button>
        `).join('')}
        ${end < totalPages ? `${end < totalPages - 1 ? '<span class="px-1 text-secondary">...</span>' : ''}<button onclick="${onPageFnName}(${totalPages})" class="px-2.5 py-1.5 rounded-lg border border-surface-container bg-white hover:bg-surface-container font-semibold">${totalPages}</button>` : ''}
        <button onclick="${onPageFnName}(${currentPage + 1})" ${currentPage >= totalPages ? 'disabled' : ''}
          class="px-3 py-1.5 rounded-lg border border-surface-container bg-white text-on-surface font-semibold hover:bg-surface-container disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1">
          ถัดไป <span class="material-symbols-outlined text-base">chevron_right</span>
        </button>
      </div>
    </div>
  `;
}

function toggleSidebar(open) {
  const sb = document.getElementById('sidebar');
  const bd = document.getElementById('sidebarBackdrop');
  if (open) {
    sb.classList.remove('-translate-x-full');
    bd.classList.remove('hidden');
  } else {
    sb.classList.add('-translate-x-full');
    bd.classList.add('hidden');
  }
}

async function handleLogout() {
  await KR.api('/auth/logout', { method: 'POST' }).catch(() => {});
  window.location.href = '/';
}

function openModal(html) {
  const ov = document.getElementById('modalOverlay');
  document.getElementById('modalContent').innerHTML = html;
  ov.classList.remove('hidden');
  ov.classList.add('flex');
}

function closeModal() {
  const ov = document.getElementById('modalOverlay');
  ov.classList.add('hidden');
  ov.classList.remove('flex');
}

document.getElementById('modalOverlay').addEventListener('click', (e) => {
  if (e.target.id === 'modalOverlay') closeModal();
});

async function openNotifications() {
  const drawer = document.getElementById('notifDrawer');
  drawer.classList.remove('translate-x-full');
  const list = document.getElementById('notifList');
  list.innerHTML = '<div class="text-center py-8 text-xs text-secondary">กำลังโหลด...</div>';
  try {
    const data = await KR.api('/notifications');
    if (!data.notifications.length) {
      list.innerHTML = '<div class="text-center py-10 text-xs text-secondary">ยังไม่มีการแจ้งเตือน</div>';
      return;
    }
    list.innerHTML = data.notifications.map((n) => `
      <div class="p-3.5 rounded-xl border ${n.is_read ? 'bg-surface-container-low/50 border-surface-container' : 'bg-surface-container border-primary/20'}">
        <div class="flex items-center justify-between gap-2 mb-1">
          <span class="text-xs font-bold ${n.type === 'danger' ? 'text-error' : n.type === 'success' ? 'text-emerald-800' : 'text-primary'}">${KR.escapeHtml(n.title)}</span>
          ${!n.is_read ? '<span class="w-2 h-2 rounded-full bg-error shrink-0"></span>' : ''}
        </div>
        <p class="text-xs text-on-surface-variant leading-relaxed">${KR.escapeHtml(n.message)}</p>
        <div class="text-[11px] text-secondary mt-1.5">${KR.formatDate(n.created_at)}</div>
      </div>
    `).join('');
  } catch (err) {
    list.innerHTML = `<div class="text-xs text-error">${KR.escapeHtml(err.message)}</div>`;
  }
}

function closeNotifications() {
  document.getElementById('notifDrawer').classList.add('translate-x-full');
}

async function markAllRead() {
  await KR.api('/notifications/read-all', { method: 'PATCH' });
  document.getElementById('notifDot').classList.add('hidden');
  openNotifications();
  KR.toast('อ่านการแจ้งเตือนทั้งหมดแล้ว');
}

// ============================================================
// BOOTSTRAP
// ============================================================
function applyBrandingUI(branding) {
  state.branding = { ...state.branding, ...branding };
  const nameEl = document.getElementById('sideCollegeName');
  if (nameEl) nameEl.textContent = state.branding.college_name;
  const logoImg = document.getElementById('sideLogoImg');
  if (logoImg && state.branding.college_logo_url) {
    logoImg.src = state.branding.college_logo_url;
  }
}

function updateUserHeaderUI() {
  const sideAv = document.getElementById('sideAvatar');
  if (sideAv) {
    if (state.user.avatar_url) {
      sideAv.innerHTML = `<img src="${KR.escapeHtml(state.user.avatar_url)}" alt="รูปโปรไฟล์" class="w-full h-full object-cover rounded-full" onerror="this.parentElement.textContent='${KR.escapeHtml(KR.initials(state.user.full_name))}'" />`;
    } else {
      sideAv.textContent = KR.initials(state.user.full_name);
    }
  }
  document.getElementById('sideName').textContent = state.user.full_name;
  document.getElementById('sideRole').textContent = KR.roleLabel(state.user.role);
  document.getElementById('topUserName').textContent = state.user.full_name;
  document.getElementById('topUserSub').textContent = `${state.user.username} • ${KR.roleLabel(state.user.role)}`;
}

async function initApp() {
  try {
    const [me, branding, termsRes, deptRes] = await Promise.all([
      KR.api('/auth/me'),
      KR.api('/public/branding').catch(() => state.branding),
      KR.api('/terms').catch(() => ({ terms: ['2/2567'], current_term: '2/2567' })),
      KR.api('/departments'),
    ]);

    state.user = me.user;
    state.terms = termsRes.terms || ['2/2567'];
    state.term = termsRes.current_term || me.term || '2/2567';
    state.departments = deptRes.departments || [];

    applyBrandingUI(branding);
    updateUserHeaderUI();

    const termWrap = document.getElementById('topTermWrapper');
    const termSel = document.getElementById('globalTermSelect');
    if (termWrap && termSel) {
      const termOptions = state.terms.map((t) => `<option value="${KR.escapeHtml(t)}" ${t === state.term ? 'selected' : ''}>ภาคเรียน ${KR.escapeHtml(t)}</option>`).join('');
      const allOpt = state.user.role === 'academic' ? `<option value="all" ${state.term === 'all' ? 'selected' : ''}>ทุกภาคเรียน</option>` : '';
      termSel.innerHTML = termOptions + allOpt;
      termWrap.classList.remove('hidden');
      termWrap.classList.add('flex');
    }

    if (me.unread_notifications > 0) {
      document.getElementById('notifDot').classList.remove('hidden');
    }

    buildNavigation();

    const defaultViews = {
      academic: 'academic-overview',
      teacher: 'teacher-courses',
      student: 'student-dashboard',
      advisor: 'advisor-monitoring',
    };
    navigateTo(defaultViews[state.user.role]);
  } catch (err) {
    window.location.href = '/';
  }
}

function onGlobalTermChange(newTerm) {
  state.term = newTerm;
  state.khorRorPage = 1;
  if (state.currentView) {
    navigateTo(state.currentView);
  }
}

function buildNavigation() {
  const navConfig = {
    academic: [
      { id: 'academic-overview', icon: 'dashboard', label: 'ภาพรวมและอนุมัติ ขร.' },
      { id: 'academic-clearance', icon: 'verified', label: 'อนุมัติปลด ขร.' },
      { id: 'academic-users', icon: 'manage_accounts', label: 'จัดการผู้ใช้งาน' },
      { id: 'academic-settings', icon: 'account_balance', label: 'ตั้งค่าวิทยาลัย / โลโก้' },
    ],
    teacher: [
      { id: 'teacher-courses', icon: 'checklist', label: 'เช็คเวลาเรียน & เสนอติด ขร.' },
      { id: 'teacher-remedial', icon: 'assignment_turned_in', label: 'มอบหมาย & ประเมินงานแก้ ขร.' },
    ],
    student: [
      { id: 'student-dashboard', icon: 'school', label: 'ภาพรวมเวลาเรียน & วิชาติด ขร.' },
      { id: 'student-remedial', icon: 'post_add', label: 'ยื่นคำร้อง & ส่งงานแก้ ขร.' },
    ],
    advisor: [
      { id: 'advisor-monitoring', icon: 'group', label: 'ติดตามนักศึกษาในที่ปรึกษา' },
    ],
  };

  const items = navConfig[state.user.role] || [];
  const nav = document.getElementById('sideNav');
  nav.innerHTML = items.map((item) => `
    <button data-nav="${item.id}" onclick="navigateTo('${item.id}')"
      class="nav-btn w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-left text-xs font-semibold transition text-on-surface-variant hover:bg-surface-container hover:text-on-surface">
      <span class="material-symbols-outlined text-[20px]">${item.icon}</span>
      <span>${item.label}</span>
    </button>
  `).join('');
}

async function navigateTo(viewId) {
  state.currentView = viewId;
  toggleSidebar(false);
  document.querySelectorAll('.nav-btn').forEach((btn) => {
    if (btn.dataset.nav === viewId) {
      btn.className = 'nav-btn w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-left text-xs font-bold transition bg-primary text-on-primary shadow-sm';
    } else {
      btn.className = 'nav-btn w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-left text-xs font-semibold transition text-on-surface-variant hover:bg-surface-container hover:text-on-surface';
    }
  });

  const main = document.getElementById('appMain');
  main.innerHTML = '<div class="flex items-center justify-center py-20 text-secondary gap-2"><span class="material-symbols-outlined animate-spin">progress_activity</span><span>กำลังโหลดข้อมูล...</span></div>';

  try {
    if (viewId === 'academic-overview') await renderAcademicOverview(state.khorRorFilters, state.khorRorPage);
    else if (viewId === 'academic-clearance') await renderAcademicClearance();
    else if (viewId === 'academic-users') await renderAcademicUsers(state.usersFilters, state.usersPage);
    else if (viewId === 'academic-settings') await renderAcademicSettings();
    else if (viewId === 'teacher-courses') await renderTeacherCourses();
    else if (viewId === 'teacher-remedial') await renderTeacherRemedial();
    else if (viewId === 'student-dashboard') await renderStudentDashboard();
    else if (viewId === 'student-remedial') await renderStudentRemedial();
    else if (viewId === 'advisor-monitoring') await renderAdvisorMonitoring();
  } catch (err) {
    main.innerHTML = `<div class="p-6 rounded-2xl bg-error-container text-on-error-container text-sm font-semibold">${KR.escapeHtml(err.message)}</div>`;
  }
}

// ============================================================
// PROFILE SETTINGS (ALL ROLES)
// ============================================================
function openProfileModal() {
  const u = state.user;
  const isStudent = u.role === 'student';
  const avatarHtml = u.avatar_url
    ? `<img id="profileAvatarPreview" src="${KR.escapeHtml(u.avatar_url)}" alt="รูปโปรไฟล์" class="w-full h-full object-cover" />`
    : `<img id="profileAvatarPreview" src="" alt="รูปโปรไฟล์" class="w-full h-full object-cover hidden" /><span id="profileAvatarFallback">${KR.initials(u.full_name)}</span>`;

  openModal(`
    <form onsubmit="submitProfileUpdate(event)" class="p-6 flex flex-col gap-4">
      <div class="flex items-center justify-between border-b border-surface-container pb-3">
        <div>
          <h3 class="font-bold text-base text-on-surface">ตั้งค่าโปรไฟล์ส่วนตัว</h3>
          <p class="text-xs text-secondary">${KR.escapeHtml(u.username)} • ${KR.roleLabel(u.role)}</p>
        </div>
        <button type="button" onclick="closeModal()" class="p-1.5 rounded-lg hover:bg-surface-container text-secondary">
          <span class="material-symbols-outlined">close</span>
        </button>
      </div>

      <div class="flex items-center gap-4 p-3.5 rounded-xl bg-surface-container-low">
        <div class="w-16 h-16 rounded-full bg-primary text-on-primary font-bold text-lg flex items-center justify-center overflow-hidden shrink-0">
          ${avatarHtml}
        </div>
        <div class="flex-1 text-xs">
          <div class="font-bold text-on-surface mb-1">อัปโหลดรูปโปรไฟล์</div>
          <p class="text-secondary mb-2">รองรับไฟล์ PNG หรือ JPG</p>
          <input type="file" name="avatar" accept="image/png,image/jpeg" onchange="previewProfileAvatar(this)"
            class="block w-full text-xs text-secondary file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-primary file:text-on-primary hover:file:bg-primary-container cursor-pointer" />
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <div class="sm:col-span-2">
          <label class="font-bold block mb-1">ชื่อ-นามสกุล *</label>
          <input name="full_name" required value="${KR.escapeHtml(u.full_name)}" class="w-full p-2.5 rounded-xl bg-surface-container-low border border-surface-container" />
        </div>
        <div>
          <label class="font-bold block mb-1">เบอร์โทรศัพท์</label>
          <input name="phone_number" value="${KR.escapeHtml(u.phone_number || '')}" placeholder="08x-xxx-xxxx" class="w-full p-2.5 rounded-xl bg-surface-container-low border border-surface-container" />
        </div>
        <div>
          <label class="font-bold block mb-1">อีเมล</label>
          <input name="email" type="email" value="${KR.escapeHtml(u.email || '')}" placeholder="name@example.com" class="w-full p-2.5 rounded-xl bg-surface-container-low border border-surface-container" />
        </div>
        ${isStudent ? `
          <div>
            <label class="font-bold block mb-1">ชื่อผู้ปกครอง</label>
            <input name="parent_name" value="${KR.escapeHtml(u.parent_name || '')}" class="w-full p-2.5 rounded-xl bg-surface-container-low border border-surface-container" />
          </div>
          <div>
            <label class="font-bold block mb-1">เบอร์โทรผู้ปกครอง</label>
            <input name="parent_phone" value="${KR.escapeHtml(u.parent_phone || '')}" class="w-full p-2.5 rounded-xl bg-surface-container-low border border-surface-container" />
          </div>
        ` : ''}
      </div>

      <div class="border-t border-surface-container pt-3">
        <div class="text-xs font-bold text-primary mb-2">เปลี่ยนรหัสผ่าน (เว้นว่างไว้หากไม่ต้องการเปลี่ยน)</div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label class="font-bold block mb-1">รหัสผ่านเดิม</label>
            <input name="current_password" type="password" autocomplete="current-password" placeholder="กรอกรหัสผ่านเดิม" class="w-full p-2.5 rounded-xl bg-surface-container-low border border-surface-container" />
          </div>
          <div>
            <label class="font-bold block mb-1">รหัสผ่านใหม่ (อย่างน้อย 6 ตัวอักษร)</label>
            <input name="new_password" type="password" autocomplete="new-password" placeholder="กรอกรหัสผ่านใหม่" class="w-full p-2.5 rounded-xl bg-surface-container-low border border-surface-container" />
          </div>
        </div>
      </div>

      <div class="flex justify-end gap-2 pt-2">
        <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl bg-surface-container text-secondary text-xs font-bold">ยกเลิก</button>
        <button type="submit" class="px-5 py-2 rounded-xl bg-primary text-on-primary text-xs font-bold hover:bg-primary-container">บันทึกโปรไฟล์</button>
      </div>
    </form>
  `);
}

function previewProfileAvatar(input) {
  if (input.files && input.files[0]) {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = document.getElementById('profileAvatarPreview');
      const fb = document.getElementById('profileAvatarFallback');
      if (img) {
        img.src = ev.target.result;
        img.classList.remove('hidden');
      }
      if (fb) fb.classList.add('hidden');
    };
    reader.readAsDataURL(input.files[0]);
  }
}

async function submitProfileUpdate(e) {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    const res = await KR.api('/auth/profile', { method: 'PATCH', body: fd });
    state.user = res.user;
    updateUserHeaderUI();
    closeModal();
    KR.toast(res.message);
  } catch (err) {
    KR.toast(err.message, 'error');
  }
}

// ============================================================
// ACADEMIC SETTINGS (COLLEGE LOGO & NAME)
// ============================================================
async function renderAcademicSettings() {
  document.getElementById('topTitle').textContent = 'ฝ่ายวิชาการ: ตั้งค่าวิทยาลัยและรูปภาพโลโก้';
  const branding = await KR.api('/public/branding');
  applyBrandingUI(branding);

  document.getElementById('appMain').innerHTML = `
    <div class="flex flex-col gap-6 max-w-3xl">
      <div>
        <h1 class="text-2xl font-bold text-on-surface">ตั้งค่าข้อมูลวิทยาลัยและโลโก้</h1>
        <p class="text-xs sm:text-sm text-secondary mt-1">กำหนดชื่อสถานศึกษา ภาคเรียนเริ่มต้น และอัปโหลดรูปภาพโลโก้วิทยาลัยเพื่อแสดงในหน้าเข้าสู่ระบบ แถบเมนู และหัวกระดาษรายงานสรุป</p>
      </div>

      <form onsubmit="submitAcademicSettings(event)" class="bg-surface-container-lowest rounded-2xl p-6 shadow-sm border border-surface-container flex flex-col gap-5">
        <div class="flex flex-col sm:flex-row items-start sm:items-center gap-4 p-4 rounded-xl bg-surface-container-low">
          <div class="w-20 h-20 rounded-2xl bg-white border border-surface-container flex items-center justify-center overflow-hidden shrink-0">
            <img id="settingsLogoPreview" src="${KR.escapeHtml(branding.college_logo_url || '/images/college-logo.png')}" alt="โลโก้วิทยาลัย"
              class="w-full h-full object-contain p-1"
              onerror="this.classList.add('hidden'); document.getElementById('settingsLogoFallback').classList.remove('hidden');" />
            <span id="settingsLogoFallback" class="material-symbols-outlined text-4xl text-primary hidden">account_balance</span>
          </div>
          <div class="flex-1 text-xs">
            <div class="font-bold text-on-surface text-sm mb-1">รูปภาพโลโก้วิทยาลัย</div>
            <p class="text-secondary mb-2">รองรับไฟล์ PNG หรือ JPG (แนะนำพื้นหลังโปร่งใสหรือสีขาว) หรือวางไฟล์ไว้ที่ <code class="px-1.5 py-0.5 rounded bg-white border text-primary">public/images/college-logo.png</code></p>
            <input type="file" name="logo" accept="image/png,image/jpeg" onchange="previewCollegeLogo(this)"
              class="block w-full text-xs text-secondary file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-primary file:text-on-primary hover:file:bg-primary-container cursor-pointer" />
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <label class="font-bold block mb-1.5">ชื่อวิทยาลัย / สถานศึกษา *</label>
            <input name="college_name" required value="${KR.escapeHtml(branding.college_name || 'วิทยาลัยอาชีวศึกษาฉะเชิงเทรา')}"
              class="w-full p-2.5 rounded-xl bg-surface-container-low border border-surface-container text-sm" />
          </div>
          <div>
            <label class="font-bold block mb-1.5">ภาคเรียนปัจจุบัน *</label>
            <input name="current_term" required value="${KR.escapeHtml(branding.current_term || '2/2567')}" placeholder="เช่น 2/2567"
              class="w-full p-2.5 rounded-xl bg-surface-container-low border border-surface-container text-sm" />
          </div>
        </div>

        <div class="flex justify-end">
          <button type="submit" class="px-5 py-2.5 rounded-xl bg-primary text-on-primary text-xs font-bold hover:bg-primary-container flex items-center gap-1.5">
            <span class="material-symbols-outlined text-base">save</span> บันทึกการตั้งค่า
          </button>
        </div>
      </form>
    </div>
  `;
}

function previewCollegeLogo(input) {
  if (input.files && input.files[0]) {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = document.getElementById('settingsLogoPreview');
      const fb = document.getElementById('settingsLogoFallback');
      img.src = ev.target.result;
      img.classList.remove('hidden');
      if (fb) fb.classList.add('hidden');
    };
    reader.readAsDataURL(input.files[0]);
  }
}

async function submitAcademicSettings(e) {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    const res = await KR.api('/admin/settings', { method: 'PATCH', body: fd });
    applyBrandingUI(res.settings);
    KR.toast(res.message);
    renderAcademicSettings();
  } catch (err) {
    KR.toast(err.message, 'error');
  }
}

// ============================================================
// 1. ACADEMIC ROLE VIEWS
// ============================================================
async function renderAcademicOverview(filters = state.khorRorFilters, page = 1) {
  state.khorRorFilters = { status: 'all', department: 'all', search: '', ...filters };
  state.khorRorPage = Math.max(1, page);
  document.getElementById('topTitle').textContent = 'ฝ่ายวิชาการ: ภาพรวมและพิจารณาอนุมัติ ขร.';

  const statsQs = new URLSearchParams();
  if (state.term && state.term !== 'all') statsQs.set('term', state.term);

  const listQs = new URLSearchParams();
  if (state.term && state.term !== 'all') listQs.set('term', state.term);
  if (state.khorRorFilters.status && state.khorRorFilters.status !== 'all') listQs.set('status', state.khorRorFilters.status);
  if (state.khorRorFilters.department && state.khorRorFilters.department !== 'all') listQs.set('department', state.khorRorFilters.department);
  if (state.khorRorFilters.search) listQs.set('search', state.khorRorFilters.search);
  listQs.set('page', String(state.khorRorPage));
  listQs.set('limit', '10');

  const [stats, list] = await Promise.all([
    KR.api(`/khor-ror/summary-stats?${statsQs.toString()}`),
    KR.api(`/khor-ror?${listQs.toString()}`),
  ]);
  state.stats = stats;
  state.khorRorItems = list.items;

  const c = stats.counts;
  const dist = stats.attendance_distribution || {};
  const termText = state.term === 'all' ? 'ทุกภาคเรียน' : `ภาคเรียนที่ ${state.term}`;
  const main = document.getElementById('appMain');

  main.innerHTML = `
    <div class="flex flex-col gap-6">
      <!-- Official Print Report Header (Visible only when printing) -->
      <div class="print-only border-b-2 border-slate-800 pb-4 mb-2">
        <div class="flex items-center justify-between gap-4">
          <div class="flex items-center gap-3">
            <img src="${KR.escapeHtml(state.branding.college_logo_url || '/images/college-logo.png')}" alt="โลโก้วิทยาลัย"
              class="w-16 h-16 object-contain" onerror="this.style.display='none'" />
            <div>
              <div class="text-lg font-bold text-slate-900">${KR.escapeHtml(state.branding.college_name)}</div>
              <div class="text-sm font-bold text-slate-800">รายงานสรุปผลการพิจารณาผู้ไม่มีสิทธิ์สอบ (ขร.)</div>
              <div class="text-xs text-slate-600">ประจำ${KR.escapeHtml(termText)} • พิมพ์เมื่อ ${KR.formatDate(new Date().toISOString())}</div>
            </div>
          </div>
          <div class="text-right text-xs text-slate-600">
            <div>ผู้พิมพ์รายงาน: ${KR.escapeHtml(state.user.full_name)}</div>
            <div>งานทะเบียนและวัดผล ฝ่ายวิชาการ</div>
          </div>
        </div>
      </div>

      <div class="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 class="text-xl sm:text-2xl font-bold text-on-surface">ภาพรวมและพิจารณาอนุมัติ ขร. (${KR.escapeHtml(termText)})</h1>
          <p class="text-xs sm:text-sm text-secondary mt-0.5">ตรวจสอบสถิติเวลาเรียน อนุมัติสถานะติด ขร. และติดตามการแก้ไข</p>
        </div>
        <button onclick="printSummaryReport()" class="no-print self-start px-4 py-2.5 rounded-xl bg-primary text-on-primary text-xs font-bold hover:bg-primary-container flex items-center gap-1.5 shadow-sm">
          <span class="material-symbols-outlined text-base">print</span> พิมพ์รายงานสรุป
        </button>
      </div>

      <!-- KPI Cards -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div class="kpi-card bg-surface-container-lowest rounded-2xl p-4 sm:p-5 shadow-sm border-b-4 border-primary">
          <div class="text-xs font-bold text-secondary">รายการ ขร. ทั้งหมด</div>
          <div class="text-2xl sm:text-3xl font-bold text-on-surface mt-2">${c.total} <span class="text-xs font-normal text-secondary">รายการ</span></div>
        </div>
        <div class="kpi-card bg-surface-container-lowest rounded-2xl p-4 sm:p-5 shadow-sm border-b-4 border-error">
          <div class="text-xs font-bold text-error">รอฝ่ายวิชาการตรวจสอบ</div>
          <div class="text-2xl sm:text-3xl font-bold text-error mt-2">${c.pending_academic} <span class="text-xs font-normal text-secondary">รายการ</span></div>
        </div>
        <div class="kpi-card bg-surface-container-lowest rounded-2xl p-4 sm:p-5 shadow-sm border-b-4 border-tertiary-fixed-dim">
          <div class="text-xs font-bold text-tertiary-container">ติด ขร. / กำลังแก้ ขร.</div>
          <div class="text-2xl sm:text-3xl font-bold text-tertiary-container mt-2">${c.approved + c.remedial_in_progress} <span class="text-xs font-normal text-secondary">รายการ</span></div>
        </div>
        <div class="kpi-card bg-surface-container-lowest rounded-2xl p-4 sm:p-5 shadow-sm border-b-4 border-emerald-600">
          <div class="text-xs font-bold text-emerald-800">ปลด ขร. สำเร็จแล้ว</div>
          <div class="text-2xl sm:text-3xl font-bold text-emerald-700 mt-2">${c.completed} <span class="text-xs font-normal text-secondary">รายการ</span></div>
        </div>
      </div>

      <!-- Analytics Row -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 print-avoid-break">
        <div class="lg:col-span-7 bg-surface-container-lowest rounded-2xl p-5 shadow-sm">
          <h2 class="text-sm font-bold text-on-surface mb-4 flex items-center gap-1.5">
            <span class="material-symbols-outlined text-primary text-lg">domain_verification</span>
            สถิติรายการ ขร. แยกตามสาขาวิชา
          </h2>
          <div class="flex flex-col gap-3.5">
            ${stats.by_department.map((d) => {
              const pct = c.total > 0 ? Math.round((d.total / c.total) * 100) : 0;
              return `
                <div>
                  <div class="flex justify-between text-xs mb-1">
                    <span class="font-semibold text-on-surface">${KR.escapeHtml(d.name)} (${KR.escapeHtml(d.code)})</span>
                    <span class="font-bold text-primary">${d.total} รายการ (${pct}%)</span>
                  </div>
                  <div class="w-full h-2.5 bg-surface-container rounded-full overflow-hidden">
                    <div class="h-full bg-primary rounded-full" style="width:${pct}%"></div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>

        <div class="lg:col-span-5 bg-surface-container-lowest rounded-2xl p-5 shadow-sm flex flex-col justify-between">
          <div>
            <h2 class="text-sm font-bold text-on-surface mb-3 flex items-center gap-1.5">
              <span class="material-symbols-outlined text-primary text-lg">donut_large</span>
              สรุปช่วงเวลาเรียนของผู้มีสิทธิ์ติด ขร.
            </h2>
            <div class="space-y-3 text-xs">
              <div class="p-3 rounded-xl bg-error-container/70 flex items-center justify-between">
                <span class="font-bold text-on-error-container">ต่ำกว่า 60% (ต้องติดตามเร่งด่วน)</span>
                <span class="text-sm font-bold text-on-error-container">${dist.critical_under_60 || 0} รายการ</span>
              </div>
              <div class="p-3 rounded-xl bg-tertiary-fixed flex items-center justify-between">
                <span class="font-bold text-on-tertiary-fixed">60% – 74.9% (ต่ำกว่าเกณฑ์)</span>
                <span class="text-sm font-bold text-on-tertiary-fixed">${dist.mid_60_74 || 0} รายการ</span>
              </div>
              <div class="p-3 rounded-xl bg-primary-fixed/80 flex items-center justify-between">
                <span class="font-bold text-on-primary-fixed">75% – 79.9% (ใกล้เกณฑ์ 80%)</span>
                <span class="text-sm font-bold text-on-primary-fixed">${dist.borderline_75_79 || 0} รายการ</span>
              </div>
            </div>
          </div>
          <p class="text-xs text-secondary mt-3">เกณฑ์ปกติ: นักศึกษาต้องมีเวลาเรียนไม่น้อยกว่า 80% ของคาบเรียนทั้งหมด</p>
        </div>
      </div>

      <!-- Requests Queue Table -->
      <div class="bg-surface-container-lowest rounded-2xl shadow-sm overflow-hidden">
        <div class="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-surface-container">
          <div>
            <h2 class="text-base font-bold text-on-surface">รายการคำร้อง ขร. (${list.total} รายการ)</h2>
            <p class="text-xs text-secondary">คลิกปุ่มอนุมัติหรือส่งกลับ เพื่อพิจารณาคำร้องที่รอตรวจสอบ</p>
          </div>
          <div class="flex flex-wrap items-center gap-2 no-print">
            <input id="acSearch" value="${KR.escapeHtml(state.khorRorFilters.search || '')}" placeholder="ค้นหารหัส, ชื่อ, วิชา..."
              onkeydown="if(event.key==='Enter') applyAcademicFilter()"
              class="w-full sm:w-44 px-3 py-2 rounded-xl bg-surface-container-low border border-surface-container text-xs focus:outline-none focus:ring-2 focus:ring-primary/30" />
            <select id="acStatus" class="flex-1 sm:flex-none px-3 py-2 rounded-xl bg-surface-container-low border border-surface-container text-xs font-semibold">
              <option value="all">ทุกสถานะ</option>
              <option value="pending_academic" ${state.khorRorFilters.status === 'pending_academic' ? 'selected' : ''}>รอตรวจสอบ</option>
              <option value="approved" ${state.khorRorFilters.status === 'approved' ? 'selected' : ''}>อนุมัติติด ขร.</option>
              <option value="remedial_in_progress" ${state.khorRorFilters.status === 'remedial_in_progress' ? 'selected' : ''}>กำลังแก้ ขร.</option>
              <option value="completed" ${state.khorRorFilters.status === 'completed' ? 'selected' : ''}>ปลด ขร. แล้ว</option>
              <option value="rejected" ${state.khorRorFilters.status === 'rejected' ? 'selected' : ''}>ส่งกลับ/ยกเลิก</option>
            </select>
            <select id="acDept" class="flex-1 sm:flex-none px-3 py-2 rounded-xl bg-surface-container-low border border-surface-container text-xs font-semibold">
              <option value="all">ทุกสาขาวิชา</option>
              ${state.departments.map((d) => `<option value="${d.code}" ${state.khorRorFilters.department === d.code ? 'selected' : ''}>${KR.escapeHtml(d.name)}</option>`).join('')}
            </select>
            <button onclick="applyAcademicFilter()" class="px-4 py-2 rounded-xl bg-primary text-on-primary text-xs font-bold hover:bg-primary-container">ค้นหา / กรอง</button>
          </div>
        </div>

        <!-- Mobile Card View -->
        <div class="md:hidden print-hide-mobile divide-y divide-surface-container">
          ${list.items.length === 0
            ? '<div class="py-10 text-center text-xs text-secondary">ไม่พบรายการที่ตรงเงื่อนไข</div>'
            : list.items.map((item) => `
              <div class="p-4 flex flex-col gap-2.5">
                <div class="flex items-start justify-between gap-2">
                  <div>
                    <div class="font-mono text-xs font-bold text-primary">${KR.escapeHtml(item.request_code)}</div>
                    <div class="text-sm font-bold text-on-surface mt-0.5">${KR.escapeHtml(item.student_name)}</div>
                    <div class="text-xs text-secondary">${KR.escapeHtml(item.student_code)} • ${KR.escapeHtml(item.department_code || '-')}</div>
                  </div>
                  ${KR.statusBadge(item.status)}
                </div>
                <div class="bg-surface-container-low rounded-xl p-2.5 text-xs flex flex-col gap-1">
                  <div class="font-semibold text-on-surface">${KR.escapeHtml(item.course_code)} ${KR.escapeHtml(item.course_name)}</div>
                  <div class="flex items-center justify-between text-secondary">
                    <span>เวลาเรียน: <strong class="text-error">${item.reported_attendance_pct}%</strong> (ขาด ${item.missed_periods}/${item.total_periods} คาบ)</span>
                    <span>ผู้เสนอ: ${KR.escapeHtml(item.teacher_name)}</span>
                  </div>
                </div>
                <div class="flex items-center justify-end gap-2 pt-1">
                  <button onclick="viewKhorRorDetail('${item.id}')" class="px-3 py-1.5 rounded-lg bg-surface-container text-primary text-xs font-bold flex items-center gap-1">
                    <span class="material-symbols-outlined text-base">visibility</span> รายละเอียด
                  </button>
                  ${item.status === 'pending_academic' ? `
                    <button onclick="openAcademicReviewModal('${item.id}', 'approved')" class="px-3 py-1.5 rounded-lg bg-primary text-on-primary text-xs font-bold">อนุมัติ ขร.</button>
                    <button onclick="openAcademicReviewModal('${item.id}', 'rejected')" class="px-3 py-1.5 rounded-lg bg-error-container text-on-error-container text-xs font-bold">ส่งกลับ</button>
                  ` : ''}
                </div>
              </div>
            `).join('')}
        </div>

        <!-- Desktop Table View (also used for print) -->
        <div class="hidden md:block print-table-only overflow-x-auto">
          <table class="w-full text-left border-collapse text-xs">
            <thead class="bg-surface-container-low text-secondary uppercase text-xs">
              <tr>
                <th class="py-3 px-4">รหัสคำร้อง</th>
                <th class="py-3 px-4">นักศึกษา</th>
                <th class="py-3 px-4">รายวิชา</th>
                <th class="py-3 px-4">เวลาเรียน</th>
                <th class="py-3 px-4">ผู้เสนอ</th>
                <th class="py-3 px-4">สถานะ</th>
                <th class="py-3 px-4 text-right no-print">การจัดการ</th>
              </tr>
            </thead>
            <tbody id="acPrintTableBody" class="divide-y divide-surface-container">
              ${list.items.length === 0
                ? '<tr><td colspan="7" class="py-8 text-center text-secondary">ไม่พบรายการที่ตรงเงื่อนไข</td></tr>'
                : list.items.map((item) => renderKhorRorRowHtml(item)).join('')}
            </tbody>
          </table>
        </div>

        ${renderPagination(list.page, list.totalPages, list.total, 'goToKhorRorPage')}
      </div>

      <!-- Official Print Signature Footer (Visible only when printing) -->
      <div class="print-only mt-8 pt-6 print-avoid-break">
        <div class="grid grid-cols-2 gap-12 text-xs text-center text-slate-800">
          <div>
            <div class="mb-10">ลงชื่อ ....................................................... ผู้จัดทำรายงาน</div>
            <div>( ${KR.escapeHtml(state.user.full_name)} )</div>
            <div class="text-slate-600 mt-0.5">เจ้าหน้าที่ฝ่ายวิชาการ</div>
          </div>
          <div>
            <div class="mb-10">ลงชื่อ ....................................................... ผู้อนุมัติ</div>
            <div>( ....................................................... )</div>
            <div class="text-slate-600 mt-0.5">หัวหน้างานทะเบียนและวัดผล / รองผู้อำนวยการฝ่ายวิชาการ</div>
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderKhorRorRowHtml(item) {
  return `
    <tr class="hover:bg-surface-container-low/50">
      <td class="py-3 px-4 font-mono font-bold text-primary">
        ${KR.escapeHtml(item.request_code)}
        <div class="text-xs font-sans font-normal text-secondary">${KR.formatDate(item.created_at)}</div>
      </td>
      <td class="py-3 px-4">
        <div class="font-bold text-on-surface">${KR.escapeHtml(item.student_name)}</div>
        <div class="text-xs text-secondary">${KR.escapeHtml(item.student_code)} • ${KR.escapeHtml(item.department_code || '')}</div>
      </td>
      <td class="py-3 px-4">
        <div class="font-semibold">${KR.escapeHtml(item.course_code)} ${KR.escapeHtml(item.course_name)}</div>
        <div class="text-xs text-secondary truncate max-w-[200px]">${KR.escapeHtml(item.teacher_remarks || '')}</div>
      </td>
      <td class="py-3 px-4">
        <span class="font-bold text-error">${item.reported_attendance_pct}%</span>
        <span class="text-xs text-secondary block">ขาด ${item.missed_periods}/${item.total_periods} คาบ</span>
      </td>
      <td class="py-3 px-4">${KR.escapeHtml(item.teacher_name)}</td>
      <td class="py-3 px-4">${KR.statusBadge(item.status)}</td>
      <td class="py-3 px-4 text-right no-print">
        <div class="inline-flex items-center gap-1">
          <button onclick="viewKhorRorDetail('${item.id}')" class="p-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-primary" title="ดูรายละเอียด">
            <span class="material-symbols-outlined text-base">visibility</span>
          </button>
          ${item.status === 'pending_academic' ? `
            <button onclick="openAcademicReviewModal('${item.id}', 'approved')" class="px-2.5 py-1 rounded-lg bg-primary text-on-primary text-xs font-bold hover:bg-primary-container">อนุมัติ ขร.</button>
            <button onclick="openAcademicReviewModal('${item.id}', 'rejected')" class="px-2.5 py-1 rounded-lg bg-error-container text-on-error-container text-xs font-bold hover:bg-error hover:text-on-error">ส่งกลับ</button>
          ` : ''}
        </div>
      </td>
    </tr>
  `;
}

async function printSummaryReport() {
  try {
    const listQs = new URLSearchParams();
    if (state.term && state.term !== 'all') listQs.set('term', state.term);
    if (state.khorRorFilters.status && state.khorRorFilters.status !== 'all') listQs.set('status', state.khorRorFilters.status);
    if (state.khorRorFilters.department && state.khorRorFilters.department !== 'all') listQs.set('department', state.khorRorFilters.department);
    if (state.khorRorFilters.search) listQs.set('search', state.khorRorFilters.search);

    const allData = await KR.api(`/khor-ror?${listQs.toString()}`);
    const tbody = document.getElementById('acPrintTableBody');
    const savedHtml = tbody.innerHTML;
    if (allData.items.length > 0) {
      tbody.innerHTML = allData.items.map((item) => renderKhorRorRowHtml(item)).join('');
    }
    window.print();
    tbody.innerHTML = savedHtml;
  } catch (err) {
    KR.toast('ไม่สามารถเตรียมข้อมูลสำหรับพิมพ์รายงานได้', 'error');
  }
}

function goToKhorRorPage(page) {
  renderAcademicOverview(state.khorRorFilters, page);
}

function applyAcademicFilter() {
  renderAcademicOverview({
    search: document.getElementById('acSearch').value,
    status: document.getElementById('acStatus').value,
    department: document.getElementById('acDept').value,
  }, 1);
}

function openAcademicReviewModal(id, decision) {
  const isApprove = decision === 'approved';
  openModal(`
    <div class="p-6">
      <h3 class="text-base font-bold ${isApprove ? 'text-primary' : 'text-error'} mb-2">
        ${isApprove ? 'ยืนยันอนุมัติสถานะ "ติด ขร. เป็นทางการ"' : 'ส่งกลับแก้ไข / ปฏิเสธคำร้องเสนอ ขร.'}
      </h3>
      <p class="text-xs text-secondary mb-4">
        ${isApprove
          ? 'เมื่ออนุมัติ ระบบจะแจ้งเตือนไปยังอาจารย์ประจำชั้นและนักศึกษาโดยอัตโนมัติ เพื่อให้ดำเนินการยื่นคำร้องแก้ ขร.'
          : 'ระบุเหตุผลหรือเอกสารที่ต้องการให้ครูผู้สอนแก้ไขเพิ่มเติม'}
      </p>
      <textarea id="reviewNotes" rows="3" class="w-full p-3 rounded-xl bg-surface-container-low text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
        placeholder="บันทึกความเห็นฝ่ายวิชาการ..."></textarea>
      <div class="flex justify-end gap-2 mt-4">
        <button onclick="closeModal()" class="px-4 py-2 rounded-xl bg-surface-container text-xs font-bold">ยกเลิก</button>
        <button onclick="submitAcademicReview('${id}', '${decision}')" class="px-4 py-2 rounded-xl ${isApprove ? 'bg-primary text-on-primary' : 'bg-error text-on-error'} text-xs font-bold">
          ยืนยันการพิจารณา
        </button>
      </div>
    </div>
  `);
}

async function submitAcademicReview(id, decision) {
  try {
    const notes = document.getElementById('reviewNotes').value;
    const res = await KR.api(`/khor-ror/${id}/academic-review`, {
      method: 'PATCH',
      body: { decision, academic_notes: notes },
    });
    closeModal();
    KR.toast(res.message);
    renderAcademicOverview();
  } catch (err) {
    KR.toast(err.message, 'error');
  }
}

async function renderAcademicClearance() {
  document.getElementById('topTitle').textContent = 'ฝ่ายวิชาการ: อนุมัติปลด ขร. ในระบบทะเบียนกลาง';
  const list = await KR.api('/khor-ror?status=remedial_in_progress');
  const ready = list.items.filter((i) => i.teacher_evaluation === 'passed');

  document.getElementById('appMain').innerHTML = `
    <div class="flex flex-col gap-5">
      <div>
        <h1 class="text-2xl font-bold text-on-surface">รายการรอปลดสถานะ ขร. (ผ่านการประเมินจากผู้สอนแล้ว)</h1>
        <p class="text-xs text-secondary mt-0.5">ตรวจสอบผลการแก้ ขร. และอนุมัติปลดสถานะเพื่อคืนสิทธิ์สอบปลายภาค</p>
      </div>
      <div class="grid grid-cols-1 gap-4">
        ${ready.length === 0
          ? '<div class="bg-surface-container-lowest p-10 rounded-2xl text-center text-sm text-secondary">ยังไม่มีรายการที่รอปลด ขร. ในขณะนี้</div>'
          : ready.map((item) => `
            <div class="bg-surface-container-lowest p-5 rounded-2xl shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4 border-l-4 border-emerald-600">
              <div class="flex flex-col gap-1">
                <div class="flex items-center gap-2">
                  <span class="font-mono text-xs font-bold text-primary">${KR.escapeHtml(item.request_code)}</span>
                  ${KR.evalBadge(item.teacher_evaluation)}
                </div>
                <div class="text-sm font-bold text-on-surface">${KR.escapeHtml(item.student_name)} (${KR.escapeHtml(item.student_code)})</div>
                <div class="text-xs text-secondary">วิชา ${KR.escapeHtml(item.course_code)} ${KR.escapeHtml(item.course_name)} • ครูผู้สอน: ${KR.escapeHtml(item.teacher_name)}</div>
                <div class="text-xs text-emerald-800 bg-emerald-50 px-3 py-1.5 rounded-lg mt-1">ความเห็นครูผู้สอน: ${KR.escapeHtml(item.evaluation_notes || 'ผ่านเกณฑ์การแก้ ขร.')}</div>
              </div>
              <button onclick="finalizeClearance('${item.id}')" class="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1.5 shrink-0">
                <span class="material-symbols-outlined text-base">verified</span> อนุมัติปลด ขร. / คืนสิทธิ์สอบ
              </button>
            </div>
          `).join('')}
      </div>
    </div>
  `;
}

async function finalizeClearance(id) {
  if (!confirm('ยืนยันการปลดสถานะ ขร. และคืนสิทธิ์สอบในระบบทะเบียนกลาง?')) return;
  try {
    const res = await KR.api(`/khor-ror/${id}/finalize`, { method: 'PATCH', body: {} });
    KR.toast(res.message);
    renderAcademicClearance();
  } catch (err) {
    KR.toast(err.message, 'error');
  }
}

// ============================================================
// 2. TEACHER ROLE VIEWS
// ============================================================
async function renderTeacherCourses() {
  document.getElementById('topTitle').textContent = 'อาจารย์ผู้สอน: เช็คเวลาเรียนและเสนอติด ขร.';
  const qs = state.term && state.term !== 'all' ? `?term=${encodeURIComponent(state.term)}` : '';
  const data = await KR.api(`/courses/my${qs}`);
  state.teacherData = data;

  const atRisk = data.enrollments.filter((e) => Number(e.attendance_pct) < Number(e.min_attendance_pct));
  const eligibleToPropose = atRisk.filter((e) => !e.khor_ror_id);

  document.getElementById('appMain').innerHTML = `
    <div class="flex flex-col gap-6">
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 class="text-xl sm:text-2xl font-bold text-on-surface">บันทึกเวลาเรียน &amp; เสนอรายชื่อติด ขร. (แบบ ขร.01)</h1>
          <p class="text-xs sm:text-sm text-secondary mt-0.5">นักศึกษาที่มีเวลาเรียนต่ำกว่า 80% สามารถติ๊กเลือกเพื่อส่งเรื่องเสนอฝ่ายวิชาการได้ทันที</p>
        </div>
        <button onclick="submitSelectedProposals()" class="self-start px-5 py-2.5 rounded-xl bg-error text-on-error hover:opacity-90 text-xs font-bold shadow-md flex items-center gap-1.5">
          <span class="material-symbols-outlined text-base">send</span> ส่งเรื่องเสนอติด ขร. ที่เลือก
        </button>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div class="bg-surface-container-lowest p-5 rounded-2xl shadow-sm">
          <div class="text-xs text-secondary font-semibold">รายวิชาที่รับผิดชอบ</div>
          <div class="text-3xl font-bold text-primary mt-1">${data.courses.length} <span class="text-xs font-normal text-secondary">วิชา</span></div>
        </div>
        <div class="bg-surface-container-lowest p-5 rounded-2xl shadow-sm">
          <div class="text-xs text-error font-semibold">เข้าเกณฑ์ติด ขร. (&lt; 80%)</div>
          <div class="text-3xl font-bold text-error mt-1">${atRisk.length} <span class="text-xs font-normal text-secondary">คน</span></div>
        </div>
        <div class="bg-surface-container-lowest p-5 rounded-2xl shadow-sm">
          <div class="text-xs text-tertiary-container font-semibold">ยังไม่ได้ส่งเสนอ ขร.</div>
          <div class="text-3xl font-bold text-tertiary-container mt-1">${eligibleToPropose.length} <span class="text-xs font-normal text-secondary">คน</span></div>
        </div>
      </div>

      <div class="bg-surface-container-lowest rounded-2xl shadow-sm overflow-hidden">
        <!-- Mobile Card View -->
        <div class="md:hidden divide-y divide-surface-container">
          ${data.enrollments.length === 0
            ? '<div class="py-8 text-center text-xs text-secondary">ไม่พบรายวิชาในภาคเรียนที่เลือก</div>'
            : data.enrollments.map((e) => {
              const isLow = Number(e.attendance_pct) < Number(e.min_attendance_pct);
              const canPropose = isLow && !e.khor_ror_id;
              return `
                <div class="p-4 flex flex-col gap-2.5 ${isLow ? 'bg-error-container/15' : ''}">
                  <div class="flex items-start justify-between gap-2">
                    <div class="flex items-start gap-2.5">
                      <input type="checkbox" class="propose-cb w-4 h-4 mt-1 accent-primary" value="${e.enrollment_id}" ${canPropose ? '' : 'disabled'} />
                      <div>
                        <div class="font-bold text-sm text-on-surface">${KR.escapeHtml(e.student_name)}</div>
                        <div class="text-xs text-secondary font-mono">${KR.escapeHtml(e.student_code)} • ${KR.escapeHtml(e.class_group || '')}</div>
                      </div>
                    </div>
                    ${e.khor_ror_status ? KR.statusBadge(e.khor_ror_status) : (isLow ? '<span class="px-2 py-0.5 rounded bg-error-container text-error font-bold text-xs">เข้าเกณฑ์ ขร.</span>' : '<span class="px-2 py-0.5 rounded bg-surface-container text-primary font-bold text-xs">ปกติ</span>')}
                  </div>
                  <div class="text-xs text-on-surface font-semibold">${KR.escapeHtml(e.course_code)} ${KR.escapeHtml(e.course_name)}</div>
                  <div class="flex items-center justify-between text-xs">
                    <span>มา ${e.attended_periods} / ลา ${e.excused_periods} / <strong class="text-error">ขาด ${e.absent_periods}</strong></span>
                    <span class="font-bold ${isLow ? 'text-error' : 'text-primary'}">${e.attendance_pct}%</span>
                  </div>
                  ${canPropose ? `<input id="rem_mob_${e.enrollment_id}" oninput="document.getElementById('rem_${e.enrollment_id}').value=this.value" type="text" placeholder="หมายเหตุ..." class="w-full px-3 py-1.5 rounded-lg bg-white border border-surface-container text-xs" value="ขาดเรียนเกิน 20% (${e.absent_periods}/${e.total_periods} คาบ)" />` : ''}
                  <div class="flex justify-end">
                    <button onclick="openEditAttendanceModal('${e.enrollment_id}', '${KR.escapeHtml(e.student_name)}', ${e.attended_periods}, ${e.excused_periods}, ${e.absent_periods}, ${e.total_periods})"
                      class="px-3 py-1.5 rounded-lg bg-surface-container text-primary text-xs font-bold flex items-center gap-1">
                      <span class="material-symbols-outlined text-base">edit</span> แก้ไขเวลาเรียน
                    </button>
                  </div>
                </div>
              `;
            }).join('')}
        </div>

        <!-- Desktop Table View -->
        <div class="hidden md:block overflow-x-auto">
          <table class="w-full text-left border-collapse text-xs">
            <thead class="bg-surface-container-low text-secondary uppercase text-xs">
              <tr>
                <th class="py-3 px-4 w-10 text-center">เลือก</th>
                <th class="py-3 px-4">นักศึกษา</th>
                <th class="py-3 px-4">รายวิชา</th>
                <th class="py-3 px-4 text-center">มา / ลา / ขาด</th>
                <th class="py-3 px-4">เวลาเรียน (%)</th>
                <th class="py-3 px-4">หมายเหตุเสนอ ขร.</th>
                <th class="py-3 px-4 text-right">สถานะ / แก้เวลา</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-surface-container">
              ${data.enrollments.map((e) => {
                const isLow = Number(e.attendance_pct) < Number(e.min_attendance_pct);
                const canPropose = isLow && !e.khor_ror_id;
                return `
                  <tr class="${isLow ? 'bg-error-container/15' : ''} hover:bg-surface-container-low/60">
                    <td class="py-3 px-4 text-center">
                      <input type="checkbox" class="propose-cb w-4 h-4 accent-primary" value="${e.enrollment_id}" ${canPropose ? '' : 'disabled'} />
                    </td>
                    <td class="py-3 px-4">
                      <div class="font-bold text-on-surface">${KR.escapeHtml(e.student_name)}</div>
                      <div class="text-xs text-secondary font-mono">${KR.escapeHtml(e.student_code)} • ${KR.escapeHtml(e.class_group || '')}</div>
                    </td>
                    <td class="py-3 px-4 font-semibold">${KR.escapeHtml(e.course_code)} ${KR.escapeHtml(e.course_name)}</td>
                    <td class="py-3 px-4 text-center font-mono">
                      <span class="text-primary font-bold">${e.attended_periods}</span> /
                      <span>${e.excused_periods}</span> /
                      <span class="text-error font-bold">${e.absent_periods}</span>
                    </td>
                    <td class="py-3 px-4">
                      <div class="font-bold ${isLow ? 'text-error' : 'text-primary'}">${e.attendance_pct}%</div>
                      <div class="w-24 h-1.5 bg-surface-container rounded-full overflow-hidden mt-1">
                        <div class="h-full ${isLow ? 'bg-error' : 'bg-primary'}" style="width:${e.attendance_pct}%"></div>
                      </div>
                    </td>
                    <td class="py-3 px-4">
                      ${canPropose
                        ? `<input id="rem_${e.enrollment_id}" type="text" placeholder="ระบุหมายเหตุการขาดเรียน..." class="w-full px-2.5 py-1.5 rounded-lg bg-white border border-surface-container text-xs" value="ขาดเรียนเกิน 20% (${e.absent_periods}/${e.total_periods} คาบ)" />`
                        : `<span class="text-secondary text-xs">${e.khor_ror_id ? `รหัส ${KR.escapeHtml(e.request_code)}` : 'เวลาเรียนผ่านเกณฑ์'}</span>`}
                    </td>
                    <td class="py-3 px-4 text-right">
                      <div class="inline-flex items-center gap-1.5">
                        ${e.khor_ror_status ? KR.statusBadge(e.khor_ror_status) : (isLow ? '<span class="px-2 py-0.5 rounded bg-error-container text-error font-bold text-xs">เข้าเกณฑ์ ขร.</span>' : '<span class="px-2 py-0.5 rounded bg-surface-container text-primary font-bold text-xs">ปกติ</span>')}
                        <button onclick="openEditAttendanceModal('${e.enrollment_id}', '${KR.escapeHtml(e.student_name)}', ${e.attended_periods}, ${e.excused_periods}, ${e.absent_periods}, ${e.total_periods})"
                          class="p-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-primary" title="แก้ไขสถิติเวลาเรียน">
                          <span class="material-symbols-outlined text-base">edit</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

function openEditAttendanceModal(enrollmentId, name, att, exc, abs, total) {
  openModal(`
    <div class="p-6">
      <h3 class="text-base font-bold text-primary mb-1">บันทึก/แก้ไขเวลาเรียน</h3>
      <p class="text-xs text-secondary mb-4">${name} (คาบเรียนทั้งหมด ${total} คาบ)</p>
      <div class="grid grid-cols-3 gap-3">
        <div>
          <label class="text-xs font-bold block mb-1">มาเรียน (คาบ)</label>
          <input id="edAtt" type="number" min="0" max="${total}" value="${att}" class="w-full p-2.5 rounded-xl bg-surface-container-low text-sm font-bold" />
        </div>
        <div>
          <label class="text-xs font-bold block mb-1">ลาถูกต้อง (คาบ)</label>
          <input id="edExc" type="number" min="0" max="${total}" value="${exc}" class="w-full p-2.5 rounded-xl bg-surface-container-low text-sm font-bold" />
        </div>
        <div>
          <label class="text-xs font-bold block mb-1">ขาดเรียน (คาบ)</label>
          <input id="edAbs" type="number" min="0" max="${total}" value="${abs}" class="w-full p-2.5 rounded-xl bg-surface-container-low text-sm font-bold text-error" />
        </div>
      </div>
      <div class="flex justify-end gap-2 mt-5">
        <button onclick="closeModal()" class="px-4 py-2 rounded-xl bg-surface-container text-xs font-bold">ยกเลิก</button>
        <button onclick="saveAttendance('${enrollmentId}')" class="px-4 py-2 rounded-xl bg-primary text-on-primary text-xs font-bold">บันทึกเวลาเรียน</button>
      </div>
    </div>
  `);
}

async function saveAttendance(enrollmentId) {
  try {
    const res = await KR.api(`/enrollments/${enrollmentId}/attendance`, {
      method: 'PATCH',
      body: {
        attended_periods: document.getElementById('edAtt').value,
        excused_periods: document.getElementById('edExc').value,
        absent_periods: document.getElementById('edAbs').value,
      },
    });
    closeModal();
    KR.toast(res.message);
    renderTeacherCourses();
  } catch (err) {
    KR.toast(err.message, 'error');
  }
}

async function submitSelectedProposals() {
  const checked = Array.from(document.querySelectorAll('.propose-cb:checked'));
  if (!checked.length) {
    KR.toast('กรุณาติ๊กเลือกนักศึกษาที่เข้าเกณฑ์ติด ขร. อย่างน้อย 1 คน', 'warning');
    return;
  }
  const proposals = checked.map((cb) => ({
    enrollment_id: cb.value,
    teacher_remarks: document.getElementById(`rem_${cb.value}`)?.value || '',
  }));

  try {
    const res = await KR.api('/khor-ror/propose', {
      method: 'POST',
      body: { proposals },
    });
    KR.toast(res.message);
    renderTeacherCourses();
  } catch (err) {
    KR.toast(err.message, 'error');
  }
}

async function renderTeacherRemedial() {
  document.getElementById('topTitle').textContent = 'อาจารย์ผู้สอน: มอบหมายและตรวจประเมินงานแก้ ขร.';
  const list = await KR.api('/khor-ror');

  document.getElementById('appMain').innerHTML = `
    <div class="flex flex-col gap-5">
      <div>
        <h1 class="text-2xl font-bold text-on-surface">จัดการคำร้องแก้ ขร. &amp; บันทึกผลการประเมิน</h1>
        <p class="text-xs text-secondary mt-0.5">มอบหมายภาระงานชดเชย ตรวจไฟล์แนบ และประเมินผล (ผ่าน/ไม่ผ่าน) เพื่อส่งต่อฝ่ายวิชาการ</p>
      </div>
      <div class="grid grid-cols-1 gap-4">
        ${list.items.length === 0
          ? '<div class="bg-surface-container-lowest p-10 rounded-2xl text-center text-sm text-secondary">ยังไม่มีรายการ ขร. ในรายวิชาของคุณ</div>'
          : list.items.map((item) => `
            <div class="bg-surface-container-lowest p-5 rounded-2xl shadow-sm flex flex-col gap-3">
              <div class="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div class="flex items-center gap-2">
                    <span class="font-mono text-xs font-bold text-primary">${KR.escapeHtml(item.request_code)}</span>
                    ${KR.statusBadge(item.status)}
                    ${item.petition_id ? KR.evalBadge(item.teacher_evaluation) : ''}
                  </div>
                  <div class="text-sm font-bold text-on-surface mt-1">${KR.escapeHtml(item.student_name)} (${KR.escapeHtml(item.student_code)})</div>
                  <div class="text-xs text-secondary">${KR.escapeHtml(item.course_code)} ${KR.escapeHtml(item.course_name)} • เวลาเรียน ${item.reported_attendance_pct}%</div>
                </div>
              </div>

              ${item.petition_id ? `
                <div class="p-3.5 rounded-xl bg-surface-container-low text-xs space-y-1.5">
                  <div><strong class="text-primary">เหตุผลคำร้องนักศึกษา:</strong> ${KR.escapeHtml(item.student_reason)}</div>
                  ${item.attachment_url ? `<div><a href="${item.attachment_url}" target="_blank" class="text-primary font-bold underline inline-flex items-center gap-1"><span class="material-symbols-outlined text-sm">attach_file</span> ${KR.escapeHtml(item.attachment_name || 'ดูเอกสารแนบคำร้อง')}</a></div>` : ''}
                  <div><strong class="text-primary">ภาระงานที่มอบหมาย:</strong> ${KR.escapeHtml(item.task_assigned || 'ยังไม่ได้มอบหมายงาน')}</div>
                  ${item.submission_url ? `<div><a href="${item.submission_url}" target="_blank" class="text-emerald-800 font-bold underline inline-flex items-center gap-1"><span class="material-symbols-outlined text-sm">task</span> ผลงานที่นักศึกษาส่ง: ${KR.escapeHtml(item.submission_name)}</a></div>` : ''}
                </div>
                ${item.status === 'remedial_in_progress' ? `
                  <div class="flex flex-wrap gap-2">
                    <button onclick="openAssignTaskModal('${item.id}', '${KR.escapeHtml(item.task_assigned || '')}')" class="px-3.5 py-2 rounded-xl bg-surface-container text-primary text-xs font-bold hover:bg-surface-container-high">
                      มอบหมาย/แก้ไขภาระงาน
                    </button>
                    <button onclick="openEvaluateModal('${item.id}', 'passed')" class="px-3.5 py-2 rounded-xl bg-primary text-on-primary text-xs font-bold hover:bg-primary-container">
                      ประเมิน: ผ่านเกณฑ์
                    </button>
                    <button onclick="openEvaluateModal('${item.id}', 'failed')" class="px-3.5 py-2 rounded-xl bg-error-container text-on-error-container text-xs font-bold hover:bg-error hover:text-on-error">
                      ส่งกลับแก้ไข
                    </button>
                  </div>
                ` : ''}
              ` : '<div class="text-xs text-secondary italic">รอนักศึกษายื่นคำร้องขอแก้ ขร.</div>'}
            </div>
          `).join('')}
      </div>
    </div>
  `;
}

function openAssignTaskModal(id, currentTask) {
  openModal(`
    <div class="p-6">
      <h3 class="text-base font-bold text-primary mb-3">มอบหมายภาระงานแก้ ขร.</h3>
      <label class="text-xs font-bold block mb-1">รายละเอียดภาระงาน / เงื่อนไขการชดเชยเวลาเรียน</label>
      <textarea id="taskText" rows="3" class="w-full p-3 rounded-xl bg-surface-container-low text-sm mb-3">${currentTask}</textarea>
      <label class="text-xs font-bold block mb-1">กำหนดส่งงาน</label>
      <input id="taskDue" type="date" class="w-full p-2.5 rounded-xl bg-surface-container-low text-sm" />
      <div class="flex justify-end gap-2 mt-4">
        <button onclick="closeModal()" class="px-4 py-2 rounded-xl bg-surface-container text-xs font-bold">ยกเลิก</button>
        <button onclick="saveAssignTask('${id}')" class="px-4 py-2 rounded-xl bg-primary text-on-primary text-xs font-bold">บันทึกภาระงาน</button>
      </div>
    </div>
  `);
}

async function saveAssignTask(id) {
  try {
    const res = await KR.api(`/khor-ror/${id}/assign-task`, {
      method: 'PATCH',
      body: {
        task_assigned: document.getElementById('taskText').value,
        task_due_date: document.getElementById('taskDue').value || null,
      },
    });
    closeModal();
    KR.toast(res.message);
    renderTeacherRemedial();
  } catch (err) {
    KR.toast(err.message, 'error');
  }
}

function openEvaluateModal(id, evalVal) {
  const isPass = evalVal === 'passed';
  openModal(`
    <div class="p-6">
      <h3 class="text-base font-bold ${isPass ? 'text-primary' : 'text-error'} mb-2">
        ${isPass ? 'ยืนยันผลการประเมิน: ผ่านเกณฑ์แก้ ขร.' : 'ส่งกลับให้นักศึกษาแก้ไขงานเพิ่มเติม'}
      </h3>
      <textarea id="evalNotes" rows="3" class="w-full p-3 rounded-xl bg-surface-container-low text-sm" placeholder="บันทึกผลการประเมิน / ข้อเสนอแนะ..."></textarea>
      <div class="flex justify-end gap-2 mt-4">
        <button onclick="closeModal()" class="px-4 py-2 rounded-xl bg-surface-container text-xs font-bold">ยกเลิก</button>
        <button onclick="saveEvaluation('${id}', '${evalVal}')" class="px-4 py-2 rounded-xl ${isPass ? 'bg-primary text-on-primary' : 'bg-error text-on-error'} text-xs font-bold">บันทึกผล</button>
      </div>
    </div>
  `);
}

async function saveEvaluation(id, evalVal) {
  try {
    const res = await KR.api(`/khor-ror/${id}/evaluate`, {
      method: 'PATCH',
      body: { teacher_evaluation: evalVal, evaluation_notes: document.getElementById('evalNotes').value },
    });
    closeModal();
    KR.toast(res.message);
    renderTeacherRemedial();
  } catch (err) {
    KR.toast(err.message, 'error');
  }
}

// ============================================================
// 3. STUDENT ROLE VIEWS
// ============================================================
async function renderStudentDashboard() {
  document.getElementById('topTitle').textContent = 'พอร์ทัลนักศึกษา: ภาพรวมเวลาเรียนและสถานะสิทธิ์สอบ';
  const [enrRes, krRes] = await Promise.all([
    KR.api('/student/enrollments'),
    KR.api('/khor-ror'),
  ]);
  state.studentEnrollments = enrRes.enrollments;
  state.khorRorItems = krRes.items;

  const avgPct = enrRes.enrollments.length
    ? (enrRes.enrollments.reduce((s, e) => s + Number(e.attendance_pct), 0) / enrRes.enrollments.length).toFixed(1)
    : '100.0';
  const activeKr = krRes.items.filter((i) => ['approved', 'remedial_in_progress'].includes(i.status));

  document.getElementById('appMain').innerHTML = `
    <div class="flex flex-col gap-6">
      <div class="bg-gradient-to-r from-primary to-primary-container text-on-primary rounded-2xl p-6 shadow-md flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span class="text-xs text-primary-fixed font-semibold">พอร์ทัลนักศึกษา • ${KR.escapeHtml(state.user.class_group || '')}</span>
          <h1 class="text-2xl font-bold mt-1">${KR.escapeHtml(state.user.full_name)}</h1>
          <p class="text-xs text-primary-fixed-dim mt-1">รหัสนักศึกษา ${KR.escapeHtml(state.user.username)} • ครูที่ปรึกษา: ${KR.escapeHtml(state.user.advisor_name || '-')}</p>
        </div>
        <div class="bg-white/10 backdrop-blur-sm px-4 py-3 rounded-xl text-right">
          <div class="text-xs text-primary-fixed-dim">เวลาเรียนเฉลี่ยรวม</div>
          <div class="text-2xl font-bold">${avgPct}%</div>
          <div class="text-xs mt-0.5">${activeKr.length > 0 ? `ติด ขร. ที่ต้องดำเนินการ ${activeKr.length} วิชา` : 'สถานะสิทธิ์สอบปกติ'}</div>
        </div>
      </div>

      ${activeKr.length > 0 ? `
        <div class="bg-error-container text-on-error-container rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div class="flex items-center gap-3">
            <span class="material-symbols-outlined text-error text-2xl">warning</span>
            <div class="text-xs">
              <div class="font-bold text-sm">คุณมี ${activeKr.length} รายวิชาที่ติด ขร. และต้องดำเนินการแก้ไข</div>
              <div>โปรดยื่นคำร้องขอแก้ ขร. หรือส่งงานชดเชยให้แล้วเสร็จก่อนกำหนดสอบปลายภาค</div>
            </div>
          </div>
          <button onclick="navigateTo('student-remedial')" class="px-4 py-2 rounded-xl bg-error text-on-error text-xs font-bold shrink-0">ไปหน้ายื่นคำร้องแก้ ขร.</button>
        </div>
      ` : ''}

      <div class="bg-surface-container-lowest rounded-2xl shadow-sm p-5">
        <h2 class="text-base font-bold text-on-surface mb-4">สรุปเวลาเรียนทุกรายวิชา (ภาคเรียน ${KR.escapeHtml(state.term)})</h2>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          ${enrRes.enrollments.map((e) => {
            const isLow = Number(e.attendance_pct) < Number(e.min_attendance_pct);
            return `
              <div class="p-4 rounded-xl border ${isLow ? 'border-error/40 bg-error-container/10' : 'border-surface-container bg-surface-container-low/40'}">
                <div class="flex justify-between items-start gap-2">
                  <div>
                    <div class="text-xs font-bold text-primary">${KR.escapeHtml(e.course_code)}</div>
                    <div class="text-sm font-bold text-on-surface">${KR.escapeHtml(e.course_name)}</div>
                    <div class="text-[11px] text-secondary mt-0.5">ผู้สอน: ${KR.escapeHtml(e.teacher_name)}</div>
                  </div>
                  <div class="text-right">
                    <div class="text-lg font-bold ${isLow ? 'text-error' : 'text-primary'}">${e.attendance_pct}%</div>
                    <div class="text-[11px] text-secondary">ขาด ${e.absent_periods}/${e.total_periods} คาบ</div>
                  </div>
                </div>
                <div class="w-full h-2 bg-surface-container rounded-full overflow-hidden mt-3">
                  <div class="h-full ${isLow ? 'bg-error' : 'bg-primary'}" style="width:${e.attendance_pct}%"></div>
                </div>
                <div class="mt-3 flex items-center justify-between text-xs">
                  ${e.khor_ror_status ? KR.statusBadge(e.khor_ror_status) : '<span class="text-emerald-700 font-bold">มีสิทธิ์สอบปกติ</span>'}
                  ${e.khor_ror_status === 'approved' ? `<button onclick="navigateTo('student-remedial')" class="text-primary font-bold hover:underline">ยื่นคำร้องแก้ ขร. →</button>` : ''}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    </div>
  `;
}

async function renderStudentRemedial() {
  document.getElementById('topTitle').textContent = 'พอร์ทัลนักศึกษา: ยื่นคำร้องและส่งงานแก้ ขร.';
  const krRes = await KR.api('/khor-ror');
  state.khorRorItems = krRes.items;

  document.getElementById('appMain').innerHTML = `
    <div class="flex flex-col gap-6">
      <div>
        <h1 class="text-2xl font-bold text-on-surface">ยื่นคำร้องขอแก้ ขร. และติดตามสถานะ</h1>
        <p class="text-xs text-secondary mt-0.5">แนบใบรับรองแพทย์/หลักฐาน และอัปโหลดภาระงานชดเชยที่อาจารย์มอบหมาย</p>
      </div>

      <div class="grid grid-cols-1 gap-4">
        ${krRes.items.length === 0
          ? '<div class="bg-surface-container-lowest p-10 rounded-2xl text-center text-sm text-secondary">คุณไม่มีรายวิชาที่ติด ขร.</div>'
          : krRes.items.map((item) => `
            <div class="bg-surface-container-lowest p-5 rounded-2xl shadow-sm flex flex-col gap-4">
              <div class="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div class="flex items-center gap-2">
                    <span class="font-mono text-xs font-bold text-primary">${KR.escapeHtml(item.request_code)}</span>
                    ${KR.statusBadge(item.status)}
                    ${item.petition_id ? KR.evalBadge(item.teacher_evaluation) : ''}
                  </div>
                  <h3 class="text-base font-bold text-on-surface mt-1">${KR.escapeHtml(item.course_code)} ${KR.escapeHtml(item.course_name)}</h3>
                  <p class="text-xs text-secondary">ผู้สอน: ${KR.escapeHtml(item.teacher_name)} • เวลาเรียน ${item.reported_attendance_pct}% (ขาด ${item.missed_periods} คาบ)</p>
                </div>
              </div>

              ${item.status === 'approved' ? `
                <form onsubmit="submitStudentPetition(event, '${item.id}')" class="p-4 rounded-xl bg-surface-container-low flex flex-col gap-3">
                  <div class="text-xs font-bold text-primary">แบบฟอร์มยื่นคำร้องขอแก้ ขร. ออนไลน์</div>
                  <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label class="text-xs font-semibold block mb-1">ประเภทเหตุผล</label>
                      <select name="reason_category" class="w-full p-2.5 rounded-xl bg-white text-xs">
                        <option value="medical">เจ็บป่วย / มีใบรับรองแพทย์</option>
                        <option value="official_duty">ปฏิบัติหน้าที่ตัวแทนสถานศึกษา</option>
                        <option value="family_emergency">เหตุจำเป็นทางครอบครัว</option>
                        <option value="other">เหตุสุดวิสัยอื่นๆ</option>
                      </select>
                    </div>
                    <div>
                      <label class="text-xs font-semibold block mb-1">แนบเอกสารหลักฐาน (PDF/JPG/PNG ไม่เกิน 10MB)</label>
                      <input type="file" name="attachment" accept=".pdf,.jpg,.jpeg,.png" class="w-full p-2 rounded-xl bg-white text-xs" />
                    </div>
                  </div>
                  <div>
                    <label class="text-xs font-semibold block mb-1">ชี้แจงเหตุผลความจำเป็น *</label>
                    <textarea name="student_reason" required rows="3" placeholder="ระบุช่วงวันที่ขาดเรียนและเหตุผลความจำเป็น..." class="w-full p-3 rounded-xl bg-white text-xs"></textarea>
                  </div>
                  <div class="flex justify-end">
                    <button type="submit" class="px-5 py-2.5 rounded-xl bg-primary text-on-primary text-xs font-bold hover:bg-primary-container flex items-center gap-1.5">
                      <span class="material-symbols-outlined text-base">send</span> ส่งคำร้องขอแก้ ขร.
                    </button>
                  </div>
                </form>
              ` : ''}

              ${item.status === 'remedial_in_progress' ? `
                <div class="p-4 rounded-xl bg-surface-container-low text-xs space-y-2">
                  <div><strong class="text-primary">ภาระงานที่อาจารย์มอบหมาย:</strong> ${KR.escapeHtml(item.task_assigned || 'รออาจารย์ผู้สอนกำหนดภาระงาน')}</div>
                  ${item.task_due_date ? `<div><strong>กำหนดส่ง:</strong> ${KR.escapeHtml(item.task_due_date.slice(0, 10))}</div>` : ''}
                  ${item.submission_url ? `<div class="text-emerald-800 font-semibold">ส่งไฟล์งานแล้ว: ${KR.escapeHtml(item.submission_name)}</div>` : ''}
                  ${item.task_assigned && item.teacher_evaluation !== 'passed' ? `
                    <form onsubmit="submitStudentWork(event, '${item.id}')" class="pt-2 flex flex-col sm:flex-row items-start sm:items-center gap-2">
                      <input type="file" name="work_file" required accept=".pdf,.jpg,.jpeg,.png,.docx,.zip" class="text-xs bg-white p-2 rounded-xl" />
                      <button type="submit" class="px-4 py-2 rounded-xl bg-primary text-on-primary text-xs font-bold flex items-center gap-1">
                        <span class="material-symbols-outlined text-sm">upload_file</span> อัปโหลดงานส่งอาจารย์
                      </button>
                    </form>
                  ` : ''}
                </div>
              ` : ''}

              ${item.status === 'completed' ? `
                <div class="p-3.5 rounded-xl bg-emerald-50 text-emerald-900 text-xs font-semibold flex items-center gap-2">
                  <span class="material-symbols-outlined text-emerald-700">verified</span>
                  ปลดสถานะ ขร. เรียบร้อยแล้ว คุณมีสิทธิ์เข้าสอบตามปกติ
                </div>
              ` : ''}
            </div>
          `).join('')}
      </div>
    </div>
  `;
}

async function submitStudentPetition(e, khorRorId) {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    const res = await KR.api(`/khor-ror/${khorRorId}/petition`, { method: 'POST', body: fd });
    KR.toast(res.message);
    renderStudentRemedial();
  } catch (err) {
    KR.toast(err.message, 'error');
  }
}

async function submitStudentWork(e, khorRorId) {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    const res = await KR.api(`/khor-ror/${khorRorId}/submit-work`, { method: 'POST', body: fd });
    KR.toast(res.message);
    renderStudentRemedial();
  } catch (err) {
    KR.toast(err.message, 'error');
  }
}

// ============================================================
// 4. ADVISOR ROLE VIEW
// ============================================================
async function renderAdvisorMonitoring() {
  document.getElementById('topTitle').textContent = 'ครูที่ปรึกษา: ติดตามนักศึกษาในที่ปรึกษา';
  const qs = state.term && state.term !== 'all' ? `?term=${encodeURIComponent(state.term)}` : '';
  const data = await KR.api(`/advisor/students${qs}`);
  state.advisorStudents = data.students;

  let krCount = 0;
  data.students.forEach((s) => {
    const hasKr = (s.courses || []).some((c) => ['pending_academic', 'approved', 'remedial_in_progress'].includes(c.khor_ror_status));
    if (hasKr) krCount++;
  });

  document.getElementById('appMain').innerHTML = `
    <div class="flex flex-col gap-6">
      <div class="bg-surface-container-low rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span class="text-xs font-bold bg-primary text-on-primary px-2.5 py-0.5 rounded-lg">ครูที่ปรึกษา / อาจารย์ประจำชั้น</span>
          <h1 class="text-xl font-bold text-on-surface mt-2">ติดตามนักศึกษาในความดูแล (${data.students.length} คน)</h1>
          <p class="text-xs sm:text-sm text-secondary">พบนักศึกษาที่มีรายวิชาติด ขร. หรือรอตรวจสอบ จำนวน <strong class="text-error">${krCount} คน</strong></p>
        </div>
      </div>

      <div class="bg-surface-container-lowest rounded-2xl shadow-sm overflow-hidden">
        <!-- Mobile Card View -->
        <div class="md:hidden divide-y divide-surface-container">
          ${data.students.map((s) => `
            <div class="p-4 flex flex-col gap-2.5">
              <div class="flex items-start justify-between gap-2">
                <div>
                  <div class="font-bold text-sm text-on-surface">${KR.escapeHtml(s.full_name)}</div>
                  <div class="text-xs text-secondary font-mono">${KR.escapeHtml(s.username)} • ${KR.escapeHtml(s.class_group || '')}</div>
                </div>
                <button onclick="openCounselingModal('${s.id}', '${KR.escapeHtml(s.full_name)}', '${KR.escapeHtml(s.parent_name || '')}', '${KR.escapeHtml(s.parent_phone || '')}')"
                  class="px-3 py-1.5 rounded-xl bg-primary text-on-primary text-xs font-bold shrink-0">บันทึกการดูแล</button>
              </div>
              <div class="text-xs text-secondary">ผู้ปกครอง: <strong class="text-on-surface">${KR.escapeHtml(s.parent_name || '-')}</strong> (${KR.escapeHtml(s.parent_phone || '-')})</div>
              <div class="flex flex-wrap gap-1.5">
                ${(s.courses || []).map((c) => `
                  <span class="px-2 py-0.5 rounded text-xs font-semibold ${Number(c.attendance_pct) < 80 ? 'bg-error-container text-on-error-container' : 'bg-surface-container text-primary'}">
                    ${KR.escapeHtml(c.course_code)} (${c.attendance_pct}%)
                  </span>
                `).join('') || '<span class="text-xs text-secondary">ไม่มีรายวิชาในภาคเรียนนี้</span>'}
              </div>
            </div>
          `).join('')}
        </div>

        <!-- Desktop Table View -->
        <div class="hidden md:block overflow-x-auto">
          <table class="w-full text-left border-collapse text-xs">
            <thead class="bg-surface-container-high text-on-surface uppercase text-xs">
              <tr>
                <th class="py-3 px-4">นักศึกษา</th>
                <th class="py-3 px-4">ผู้ปกครอง / ติดต่อ</th>
                <th class="py-3 px-4">รายวิชาและเวลาเรียน</th>
                <th class="py-3 px-4">บันทึกการดูแลล่าสุด</th>
                <th class="py-3 px-4 text-right">ดำเนินการ</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-surface-container">
              ${data.students.map((s) => `
                <tr class="hover:bg-surface-container-low/50">
                  <td class="py-3 px-4">
                    <div class="font-bold text-on-surface">${KR.escapeHtml(s.full_name)}</div>
                    <div class="text-xs text-secondary font-mono">${KR.escapeHtml(s.username)} • ${KR.escapeHtml(s.class_group || '')}</div>
                  </td>
                  <td class="py-3 px-4">
                    <div class="font-semibold">${KR.escapeHtml(s.parent_name || '-')}</div>
                    <div class="text-xs text-secondary">${KR.escapeHtml(s.parent_phone || '-')}</div>
                  </td>
                  <td class="py-3 px-4">
                    <div class="flex flex-col gap-1">
                      ${(s.courses || []).map((c) => `
                        <div class="inline-flex items-center gap-1.5">
                          <span class="px-2 py-0.5 rounded text-xs font-semibold ${Number(c.attendance_pct) < 80 ? 'bg-error-container text-on-error-container' : 'bg-surface-container text-primary'}">
                            ${KR.escapeHtml(c.course_code)} (${c.attendance_pct}%)
                          </span>
                          ${c.khor_ror_status ? KR.statusBadge(c.khor_ror_status) : ''}
                        </div>
                      `).join('') || '<span class="text-secondary">-</span>'}
                    </div>
                  </td>
                  <td class="py-3 px-4 max-w-xs">
                    ${s.latest_counseling
                      ? `<div class="font-semibold truncate">${KR.escapeHtml(s.latest_counseling.notes)}</div><div class="text-xs text-secondary">${KR.formatDate(s.latest_counseling.created_at)}</div>`
                      : '<span class="text-secondary">ยังไม่มีบันทึก</span>'}
                  </td>
                  <td class="py-3 px-4 text-right">
                    <button onclick="openCounselingModal('${s.id}', '${KR.escapeHtml(s.full_name)}', '${KR.escapeHtml(s.parent_name || '')}', '${KR.escapeHtml(s.parent_phone || '')}')"
                      class="px-3 py-1.5 rounded-xl bg-primary text-on-primary text-xs font-bold hover:bg-primary-container inline-flex items-center gap-1">
                      <span class="material-symbols-outlined text-sm">edit_note</span> บันทึกการดูแล
                    </button>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

async function openCounselingModal(studentId, name, parentName, parentPhone) {
  const data = await KR.api(`/advisor/students/${studentId}/counseling`);
  openModal(`
    <div class="p-6 flex flex-col gap-4">
      <div class="flex items-start justify-between">
        <div>
          <h3 class="text-base font-bold text-primary">บันทึกการให้คำปรึกษา &amp; ติดต่อผู้ปกครอง</h3>
          <p class="text-xs text-secondary">${name} • ผู้ปกครอง: ${parentName} (${parentPhone})</p>
        </div>
        <button onclick="closeModal()" class="p-1 rounded-lg hover:bg-surface-container"><span class="material-symbols-outlined">close</span></button>
      </div>

      <form onsubmit="saveCounseling(event, '${studentId}')" class="p-4 rounded-xl bg-surface-container-low flex flex-col gap-3">
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="text-xs font-semibold block mb-1">ช่องทางการติดต่อ</label>
            <select name="channel" class="w-full p-2 rounded-xl bg-white text-xs">
              <option value="call">โทรศัพท์คุยกับผู้ปกครอง</option>
              <option value="in_person">นักศึกษาเข้าพบที่ปรึกษา</option>
              <option value="parent_meeting">ผู้ปกครองเข้าพบที่วิทยาลัย</option>
              <option value="line_sms">ติดต่อผ่าน LINE / SMS</option>
            </select>
          </div>
          <div>
            <label class="text-xs font-semibold block mb-1">ผลการติดต่อ</label>
            <select name="outcome" class="w-full p-2 rounded-xl bg-white text-xs">
              <option value="understood">รับทราบและให้ความร่วมมือดี</option>
              <option value="medical_reason">ปัญหาสุขภาพ / รอใบรับรองแพทย์</option>
              <option value="unreachable">ติดต่อไม่ได้</option>
            </select>
          </div>
        </div>
        <textarea name="notes" required rows="3" placeholder="ระบุรายละเอียดการพูดคุยและข้อตกลง..." class="w-full p-3 rounded-xl bg-white text-xs"></textarea>
        <div class="flex justify-end">
          <button type="submit" class="px-4 py-2 rounded-xl bg-primary text-on-primary text-xs font-bold">บันทึกประวัติ</button>
        </div>
      </form>

      <div>
        <div class="text-xs font-bold text-secondary mb-2">ประวัติการดูแลย้อนหลัง (${data.logs.length})</div>
        <div class="flex flex-col gap-2 max-h-56 overflow-y-auto">
          ${data.logs.length === 0
            ? '<div class="text-xs text-secondary">ยังไม่มีประวัติการบันทึก</div>'
            : data.logs.map((l) => `
              <div class="p-3 rounded-xl bg-surface-container-low text-xs">
                <div class="flex justify-between text-[11px] text-secondary mb-1">
                  <span class="font-bold text-primary">${KR.escapeHtml(l.channel)}</span>
                  <span>${KR.formatDate(l.created_at)}</span>
                </div>
                <p class="text-on-surface">${KR.escapeHtml(l.notes)}</p>
              </div>
            `).join('')}
        </div>
      </div>
    </div>
  `);
}

async function saveCounseling(e, studentId) {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    const res = await KR.api(`/advisor/students/${studentId}/counseling`, {
      method: 'POST',
      body: Object.fromEntries(fd.entries()),
    });
    closeModal();
    KR.toast(res.message);
    renderAdvisorMonitoring();
  } catch (err) {
    KR.toast(err.message, 'error');
  }
}

// ============================================================
// ACADEMIC: USER MANAGEMENT (เพิ่มสมาชิกใหม่)
// ============================================================
async function renderAcademicUsers(filters = state.usersFilters, page = 1) {
  state.usersFilters = { search: '', role: 'all', ...filters };
  state.usersPage = Math.max(1, page);
  document.getElementById('topTitle').textContent = 'ฝ่ายวิชาการ: จัดการผู้ใช้งาน';

  const qs = new URLSearchParams();
  if (state.usersFilters.search) qs.set('search', state.usersFilters.search);
  if (state.usersFilters.role && state.usersFilters.role !== 'all') qs.set('role', state.usersFilters.role);
  qs.set('page', String(state.usersPage));
  qs.set('limit', '10');

  const data = await KR.api(`/admin/users?${qs.toString()}`);
  const advisors = data.advisors || [];
  state.usersList = data.users || [];
  state.usersAdvisors = advisors;

  document.getElementById('appMain').innerHTML = `
    <div class="flex flex-col gap-6">
      <div>
        <h1 class="text-xl sm:text-2xl font-bold text-on-surface">จัดการผู้ใช้งานระบบ &amp; เพิ่มสมาชิกใหม่</h1>
        <p class="text-xs sm:text-sm text-secondary mt-0.5">สร้าง แก้ไข และลบบัญชีสำหรับนักศึกษา อาจารย์ผู้สอน ครูที่ปรึกษา และฝ่ายวิชาการ</p>
      </div>

      <!-- ฟอร์มเพิ่มสมาชิกใหม่ -->
      <form onsubmit="submitNewUser(event)" class="bg-surface-container-lowest p-5 rounded-2xl shadow-sm flex flex-col gap-4">
        <h2 class="text-sm font-bold text-primary flex items-center gap-1.5">
          <span class="material-symbols-outlined text-lg">person_add</span> เพิ่มบัญชีผู้ใช้งานใหม่
        </h2>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div>
            <label class="font-bold block mb-1">บทบาท *</label>
            <select name="role" id="newUserRole" onchange="toggleStudentFields()" class="w-full p-2.5 rounded-xl bg-surface-container-low border border-surface-container font-semibold">
              <option value="student">นักศึกษา</option>
              <option value="teacher">อาจารย์ผู้สอน</option>
              <option value="advisor">ครูที่ปรึกษา</option>
              <option value="academic">ฝ่ายวิชาการ</option>
            </select>
          </div>
          <div>
            <label class="font-bold block mb-1">รหัสประจำตัว / ชื่อบัญชี *</label>
            <input name="username" required placeholder="เช่น 66209010099 หรือ teacher03" class="w-full p-2.5 rounded-xl bg-surface-container-low border border-surface-container" />
          </div>
          <div>
            <label class="font-bold block mb-1">รหัสผ่านเริ่มต้น *</label>
            <input name="password" required value="Pass@1234" class="w-full p-2.5 rounded-xl bg-surface-container-low border border-surface-container" />
          </div>
          <div>
            <label class="font-bold block mb-1">ชื่อ-นามสกุล *</label>
            <input name="full_name" required placeholder="เช่น นายธนกฤต รักเรียน" class="w-full p-2.5 rounded-xl bg-surface-container-low border border-surface-container" />
          </div>
          <div>
            <label class="font-bold block mb-1">สาขาวิชา / แผนก</label>
            <select name="department_id" class="w-full p-2.5 rounded-xl bg-surface-container-low border border-surface-container">
              <option value="">-- ไม่ระบุ --</option>
              ${state.departments.map((d) => `<option value="${d.id}">${KR.escapeHtml(d.name)} (${KR.escapeHtml(d.code)})</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="font-bold block mb-1">เบอร์โทรศัพท์</label>
            <input name="phone_number" placeholder="08x-xxx-xxxx" class="w-full p-2.5 rounded-xl bg-surface-container-low border border-surface-container" />
          </div>
          <div class="student-only-field">
            <label class="font-bold block mb-1">ระดับชั้น / ห้อง</label>
            <input name="class_group" placeholder="เช่น ปวส.2/1" class="w-full p-2.5 rounded-xl bg-surface-container-low border border-surface-container" />
          </div>
          <div class="student-only-field">
            <label class="font-bold block mb-1">ครูที่ปรึกษา</label>
            <select name="advisor_id" class="w-full p-2.5 rounded-xl bg-surface-container-low border border-surface-container">
              <option value="">-- เลือกครูที่ปรึกษา --</option>
              ${advisors.map((a) => `<option value="${a.id}">${KR.escapeHtml(a.full_name)}</option>`).join('')}
            </select>
          </div>
          <div class="student-only-field">
            <label class="font-bold block mb-1">ชื่อผู้ปกครอง</label>
            <input name="parent_name" placeholder="เช่น นางสมศรี รักเรียน" class="w-full p-2.5 rounded-xl bg-surface-container-low border border-surface-container" />
          </div>
          <div class="student-only-field">
            <label class="font-bold block mb-1">เบอร์โทรผู้ปกครอง</label>
            <input name="parent_phone" placeholder="08x-xxx-xxxx" class="w-full p-2.5 rounded-xl bg-surface-container-low border border-surface-container" />
          </div>
        </div>
        <div class="flex justify-end">
          <button type="submit" class="px-5 py-2.5 rounded-xl bg-primary text-on-primary text-xs font-bold hover:bg-primary-container flex items-center gap-1.5">
            <span class="material-symbols-outlined text-base">save</span> บันทึกเพิ่มสมาชิก
          </button>
        </div>
      </form>

      <!-- ตารางรายชื่อผู้ใช้งานทั้งหมด -->
      <div class="bg-surface-container-lowest rounded-2xl shadow-sm overflow-hidden">
        <div class="p-4 sm:p-5 border-b border-surface-container flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div class="font-bold text-sm text-on-surface">
            รายชื่อผู้ใช้งานทั้งหมด (${data.total} บัญชี)
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <input id="userSearchInput" value="${KR.escapeHtml(state.usersFilters.search || '')}" placeholder="ค้นหารหัส, ชื่อ, ห้อง..."
              onkeydown="if(event.key==='Enter') applyUsersFilter()"
              class="w-full sm:w-48 px-3 py-2 rounded-xl bg-surface-container-low border border-surface-container text-xs focus:outline-none focus:ring-2 focus:ring-primary/30" />
            <select id="userRoleFilter" class="flex-1 sm:flex-none px-3 py-2 rounded-xl bg-surface-container-low border border-surface-container text-xs font-semibold">
              <option value="all">ทุกบทบาท</option>
              <option value="student" ${state.usersFilters.role === 'student' ? 'selected' : ''}>นักศึกษา</option>
              <option value="teacher" ${state.usersFilters.role === 'teacher' ? 'selected' : ''}>อาจารย์ผู้สอน</option>
              <option value="advisor" ${state.usersFilters.role === 'advisor' ? 'selected' : ''}>ครูที่ปรึกษา</option>
              <option value="academic" ${state.usersFilters.role === 'academic' ? 'selected' : ''}>ฝ่ายวิชาการ</option>
            </select>
            <button onclick="applyUsersFilter()" class="px-4 py-2 rounded-xl bg-primary text-on-primary text-xs font-bold hover:bg-primary-container">ค้นหา</button>
          </div>
        </div>

        <!-- Mobile Card View -->
        <div class="md:hidden divide-y divide-surface-container">
          ${state.usersList.length === 0
            ? '<div class="py-10 text-center text-xs text-secondary">ไม่พบข้อมูลผู้ใช้งาน</div>'
            : state.usersList.map((u) => `
              <div class="p-4 flex flex-col gap-2">
                <div class="flex items-start justify-between gap-2">
                  <div>
                    <div class="font-mono text-xs font-bold text-primary">${KR.escapeHtml(u.username)}</div>
                    <div class="text-sm font-bold text-on-surface">${KR.escapeHtml(u.full_name)}</div>
                    <div class="text-xs text-secondary">${KR.roleLabel(u.role)}</div>
                  </div>
                  <div class="flex items-center gap-1.5">
                    <button onclick="openEditUserModal('${u.id}')" class="p-2 rounded-lg bg-surface-container text-primary" title="แก้ไข">
                      <span class="material-symbols-outlined text-base">edit</span>
                    </button>
                    ${u.id !== state.user.id ? `
                      <button onclick="confirmDeleteUser('${u.id}', '${KR.escapeHtml(u.full_name)}')" class="p-2 rounded-lg bg-error-container text-on-error-container" title="ลบบัญชี">
                        <span class="material-symbols-outlined text-base">delete</span>
                      </button>
                    ` : ''}
                  </div>
                </div>
                <div class="text-xs text-secondary">
                  สาขา/ห้อง: ${KR.escapeHtml(u.department_name || '-')} ${u.class_group ? `(${KR.escapeHtml(u.class_group)})` : ''}
                </div>
                <div class="text-xs text-secondary">
                  ${u.role === 'student' ? `ครูที่ปรึกษา: ${KR.escapeHtml(u.advisor_name || '-')}` : `เบอร์โทร: ${KR.escapeHtml(u.phone_number || '-')}`}
                </div>
              </div>
            `).join('')}
        </div>

        <!-- Desktop Table View -->
        <div class="hidden md:block overflow-x-auto">
          <table class="w-full text-left border-collapse text-xs">
            <thead class="bg-surface-container-low text-secondary uppercase text-xs">
              <tr>
                <th class="py-3 px-4">รหัส / ชื่อบัญชี</th>
                <th class="py-3 px-4">ชื่อ-นามสกุล</th>
                <th class="py-3 px-4">บทบาท</th>
                <th class="py-3 px-4">สาขาวิชา / ชั้นปี-ห้อง</th>
                <th class="py-3 px-4">ครูที่ปรึกษา / ติดต่อ</th>
                <th class="py-3 px-4 text-right">จัดการ</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-surface-container">
              ${state.usersList.length === 0
                ? '<tr><td colspan="6" class="py-8 text-center text-secondary">ไม่พบข้อมูลผู้ใช้งาน</td></tr>'
                : state.usersList.map((u) => `
                  <tr class="hover:bg-surface-container-low/50">
                    <td class="py-3 px-4 font-mono font-bold text-primary">${KR.escapeHtml(u.username)}</td>
                    <td class="py-3 px-4 font-semibold text-on-surface">${KR.escapeHtml(u.full_name)}</td>
                    <td class="py-3 px-4">${KR.roleLabel(u.role)}</td>
                    <td class="py-3 px-4">${KR.escapeHtml(u.department_name || '-')} ${u.class_group ? `(${KR.escapeHtml(u.class_group)})` : ''}</td>
                    <td class="py-3 px-4 text-secondary">${u.role === 'student' ? `ที่ปรึกษา: ${KR.escapeHtml(u.advisor_name || '-')}` : KR.escapeHtml(u.phone_number || '-')}</td>
                    <td class="py-3 px-4 text-right">
                      <div class="inline-flex items-center gap-1.5">
                        <button onclick="openEditUserModal('${u.id}')" class="px-2.5 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-primary font-bold inline-flex items-center gap-1">
                          <span class="material-symbols-outlined text-sm">edit</span> แก้ไข
                        </button>
                        ${u.id !== state.user.id ? `
                          <button onclick="confirmDeleteUser('${u.id}', '${KR.escapeHtml(u.full_name)}')" class="px-2.5 py-1.5 rounded-lg bg-error-container hover:bg-error hover:text-on-error text-on-error-container font-bold inline-flex items-center gap-1">
                            <span class="material-symbols-outlined text-sm">delete</span> ลบ
                          </button>
                        ` : ''}
                      </div>
                    </td>
                  </tr>
                `).join('')}
            </tbody>
          </table>
        </div>

        ${renderPagination(data.page, data.totalPages, data.total, 'goToUsersPage')}
      </div>
    </div>
  `;
}

function applyUsersFilter() {
  renderAcademicUsers({
    search: document.getElementById('userSearchInput').value,
    role: document.getElementById('userRoleFilter').value,
  }, 1);
}

function goToUsersPage(page) {
  renderAcademicUsers(state.usersFilters, page);
}

function toggleStudentFields() {
  const isStudent = document.getElementById('newUserRole').value === 'student';
  document.querySelectorAll('.student-only-field').forEach((el) => {
    el.style.display = isStudent ? 'block' : 'none';
  });
}

function openEditUserModal(userId) {
  const u = state.usersList.find((x) => x.id === userId);
  if (!u) return;
  const isStudent = u.role === 'student';
  openModal(`
    <form onsubmit="submitEditUser(event, '${u.id}')" class="p-6 flex flex-col gap-4">
      <div class="flex items-center justify-between border-b border-surface-container pb-3">
        <div>
          <h3 class="font-bold text-base text-on-surface">แก้ไขข้อมูลผู้ใช้งาน</h3>
          <p class="text-xs text-secondary font-mono">รหัสประจำตัว: ${KR.escapeHtml(u.username)}</p>
        </div>
        <button type="button" onclick="closeModal()" class="p-1.5 rounded-lg hover:bg-surface-container text-secondary">
          <span class="material-symbols-outlined">close</span>
        </button>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <div>
          <label class="font-bold block mb-1">ชื่อ-นามสกุล *</label>
          <input name="full_name" required value="${KR.escapeHtml(u.full_name)}" class="w-full p-2.5 rounded-xl bg-surface-container-low border border-surface-container" />
        </div>
        <div>
          <label class="font-bold block mb-1">บทบาท *</label>
          <select name="role" id="editUserRole" onchange="toggleEditStudentFields()" class="w-full p-2.5 rounded-xl bg-surface-container-low border border-surface-container font-semibold">
            <option value="student" ${u.role === 'student' ? 'selected' : ''}>นักศึกษา</option>
            <option value="teacher" ${u.role === 'teacher' ? 'selected' : ''}>อาจารย์ผู้สอน</option>
            <option value="advisor" ${u.role === 'advisor' ? 'selected' : ''}>ครูที่ปรึกษา</option>
            <option value="academic" ${u.role === 'academic' ? 'selected' : ''}>ฝ่ายวิชาการ</option>
          </select>
        </div>
        <div>
          <label class="font-bold block mb-1">สาขาวิชา / แผนก</label>
          <select name="department_id" class="w-full p-2.5 rounded-xl bg-surface-container-low border border-surface-container">
            <option value="">-- ไม่ระบุ --</option>
            ${state.departments.map((d) => `<option value="${d.id}" ${u.department_id === d.id ? 'selected' : ''}>${KR.escapeHtml(d.name)} (${KR.escapeHtml(d.code)})</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="font-bold block mb-1">เบอร์โทรศัพท์</label>
          <input name="phone_number" value="${KR.escapeHtml(u.phone_number || '')}" class="w-full p-2.5 rounded-xl bg-surface-container-low border border-surface-container" />
        </div>
        <div>
          <label class="font-bold block mb-1">อีเมล</label>
          <input name="email" type="email" value="${KR.escapeHtml(u.email || '')}" class="w-full p-2.5 rounded-xl bg-surface-container-low border border-surface-container" />
        </div>
        <div>
          <label class="font-bold block mb-1">รีเซ็ตรหัสผ่านใหม่ (เว้นว่างถ้าไม่เปลี่ยน)</label>
          <input name="password" type="password" placeholder="กรอกรหัสผ่านใหม่..." class="w-full p-2.5 rounded-xl bg-surface-container-low border border-surface-container" />
        </div>

        <div class="edit-student-only" style="display:${isStudent ? 'block' : 'none'}">
          <label class="font-bold block mb-1">ระดับชั้น / ห้อง</label>
          <input name="class_group" value="${KR.escapeHtml(u.class_group || '')}" placeholder="เช่น ปวส.2/1" class="w-full p-2.5 rounded-xl bg-surface-container-low border border-surface-container" />
        </div>
        <div class="edit-student-only" style="display:${isStudent ? 'block' : 'none'}">
          <label class="font-bold block mb-1">ครูที่ปรึกษา</label>
          <select name="advisor_id" class="w-full p-2.5 rounded-xl bg-surface-container-low border border-surface-container">
            <option value="">-- เลือกครูที่ปรึกษา --</option>
            ${state.usersAdvisors.map((a) => `<option value="${a.id}" ${u.advisor_id === a.id ? 'selected' : ''}>${KR.escapeHtml(a.full_name)}</option>`).join('')}
          </select>
        </div>
        <div class="edit-student-only" style="display:${isStudent ? 'block' : 'none'}">
          <label class="font-bold block mb-1">ชื่อผู้ปกครอง</label>
          <input name="parent_name" value="${KR.escapeHtml(u.parent_name || '')}" class="w-full p-2.5 rounded-xl bg-surface-container-low border border-surface-container" />
        </div>
        <div class="edit-student-only" style="display:${isStudent ? 'block' : 'none'}">
          <label class="font-bold block mb-1">เบอร์โทรผู้ปกครอง</label>
          <input name="parent_phone" value="${KR.escapeHtml(u.parent_phone || '')}" class="w-full p-2.5 rounded-xl bg-surface-container-low border border-surface-container" />
        </div>
      </div>

      <div class="flex justify-end gap-2 pt-2">
        <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl bg-surface-container text-secondary text-xs font-bold">ยกเลิก</button>
        <button type="submit" class="px-5 py-2 rounded-xl bg-primary text-on-primary text-xs font-bold hover:bg-primary-container">บันทึกการแก้ไข</button>
      </div>
    </form>
  `);
}

function toggleEditStudentFields() {
  const isStudent = document.getElementById('editUserRole').value === 'student';
  document.querySelectorAll('.edit-student-only').forEach((el) => {
    el.style.display = isStudent ? 'block' : 'none';
  });
}

async function submitEditUser(e, userId) {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    const res = await KR.api(`/admin/users/${userId}`, {
      method: 'PATCH',
      body: Object.fromEntries(fd.entries()),
    });
    closeModal();
    KR.toast(res.message);
    renderAcademicUsers(state.usersFilters, state.usersPage);
  } catch (err) {
    KR.toast(err.message, 'error');
  }
}

function confirmDeleteUser(userId, fullName) {
  openModal(`
    <div class="p-6 flex flex-col gap-4">
      <div class="flex items-center gap-3 text-error">
        <span class="material-symbols-outlined text-3xl">warning</span>
        <div>
          <h3 class="font-bold text-base">ยืนยันการลบบัญชีผู้ใช้งาน</h3>
          <p class="text-xs text-secondary">การลบจะไม่สามารถกู้คืนข้อมูลได้</p>
        </div>
      </div>
      <p class="text-sm text-on-surface">คุณต้องการลบบัญชีของ <strong>${KR.escapeHtml(fullName)}</strong> ออกจากระบบใช่หรือไม่?</p>
      <div class="flex justify-end gap-2 pt-2">
        <button onclick="closeModal()" class="px-4 py-2 rounded-xl bg-surface-container text-secondary text-xs font-bold">ยกเลิก</button>
        <button onclick="executeDeleteUser('${userId}')" class="px-5 py-2 rounded-xl bg-error text-on-error text-xs font-bold hover:opacity-90">ยืนยันลบบัญชี</button>
      </div>
    </div>
  `);
}

async function executeDeleteUser(userId) {
  try {
    const res = await KR.api(`/admin/users/${userId}`, { method: 'DELETE' });
    closeModal();
    KR.toast(res.message);
    renderAcademicUsers(state.usersFilters, state.usersPage);
  } catch (err) {
    KR.toast(err.message, 'error');
  }
}

async function submitNewUser(e) {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    const res = await KR.api('/admin/users', {
      method: 'POST',
      body: Object.fromEntries(fd.entries()),
    });
    KR.toast(res.message);
    renderAcademicUsers();
  } catch (err) {
    KR.toast(err.message, 'error');
  }
}

// ============================================================
// SHARED DETAIL MODAL (WITH AUDIT TRAIL)
// ============================================================
async function viewKhorRorDetail(id) {
  try {
    const data = await KR.api(`/khor-ror/${id}`);
    const it = data.item;
    openModal(`
      <div class="p-6 flex flex-col gap-4">
        <div class="flex items-start justify-between">
          <div>
            <span class="font-mono text-xs font-bold text-primary">${KR.escapeHtml(it.request_code)}</span>
            <h3 class="text-base font-bold text-on-surface">${KR.escapeHtml(it.student_name)} (${KR.escapeHtml(it.student_code)})</h3>
            <p class="text-xs text-secondary">${KR.escapeHtml(it.course_code)} ${KR.escapeHtml(it.course_name)} • เวลาเรียน ${it.reported_attendance_pct}%</p>
          </div>
          <button onclick="closeModal()" class="p-1 rounded-lg hover:bg-surface-container"><span class="material-symbols-outlined">close</span></button>
        </div>
        <div class="flex items-center gap-2">${KR.statusBadge(it.status)} ${it.petition_id ? KR.evalBadge(it.teacher_evaluation) : ''}</div>
        <div class="p-4 rounded-xl bg-surface-container-low text-xs space-y-1.5">
          <div><strong>หมายเหตุอาจารย์ผู้สอน:</strong> ${KR.escapeHtml(it.teacher_remarks || '-')}</div>
          <div><strong>ความเห็นฝ่ายวิชาการ:</strong> ${KR.escapeHtml(it.academic_notes || '-')}</div>
          ${it.student_reason ? `<div><strong>คำร้องนักศึกษา:</strong> ${KR.escapeHtml(it.student_reason)}</div>` : ''}
          ${it.task_assigned ? `<div><strong>ภาระงานแก้ ขร.:</strong> ${KR.escapeHtml(it.task_assigned)}</div>` : ''}
          ${it.evaluation_notes ? `<div><strong>ผลประเมินจากครู:</strong> ${KR.escapeHtml(it.evaluation_notes)}</div>` : ''}
        </div>
        <div>
          <div class="text-xs font-bold text-secondary mb-2">ประวัติการดำเนินการ (Audit Trail)</div>
          <div class="space-y-1.5 max-h-48 overflow-y-auto">
            ${data.audit_trail.map((a) => `
              <div class="p-2.5 rounded-lg bg-surface-container text-[11px] flex justify-between">
                <span><strong>${KR.escapeHtml(a.action)}</strong> โดย ${KR.escapeHtml(a.actor_name || 'ระบบ')}</span>
                <span class="text-secondary">${KR.formatDate(a.created_at)}</span>
              </div>
            `).join('') || '<div class="text-xs text-secondary">ไม่มีประวัติ</div>'}
          </div>
        </div>
      </div>
    `);
  } catch (err) {
    KR.toast(err.message, 'error');
  }
}

initApp();