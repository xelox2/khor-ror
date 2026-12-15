// Main Frontend Controller for all 4 Roles: academic, teacher, student, advisor
const state = {
  user: null,
  term: '2/2567',
  currentView: null,
  khorRorItems: [],
  stats: null,
  teacherData: null,
  studentEnrollments: [],
  advisorStudents: [],
  departments: [],
};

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
async function initApp() {
  try {
    const me = await KR.api('/auth/me');
    state.user = me.user;
    state.term = me.term || '2/2567';

    document.getElementById('sideAvatar').textContent = KR.initials(state.user.full_name);
    document.getElementById('sideName').textContent = state.user.full_name;
    document.getElementById('sideRole').textContent = KR.roleLabel(state.user.role);
    document.getElementById('topUserName').textContent = state.user.full_name;
    document.getElementById('topUserSub').textContent = `${state.user.username} • ${KR.roleLabel(state.user.role)}`;
    document.getElementById('topTerm').textContent = `• ภาคเรียนที่ ${state.term}`;
    if (me.unread_notifications > 0) {
      document.getElementById('notifDot').classList.remove('hidden');
    }

    const deptRes = await KR.api('/departments');
    state.departments = deptRes.departments || [];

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

function buildNavigation() {
  const navConfig = {
    academic: [
      { id: 'academic-overview', icon: 'dashboard', label: 'แดชบอร์ดฝ่ายวิชาการ & อนุมัติ ขร.' },
      { id: 'academic-clearance', icon: 'verified', label: 'อนุมัติปลด ขร. (ทะเบียนกลาง)' },
      { id: 'academic-users', icon: 'person_add', label: 'จัดการผู้ใช้งาน / เพิ่มสมาชิก' },
    ],
    teacher: [
      { id: 'teacher-courses', icon: 'checklist', label: 'เช็คเวลาเรียน & เสนอติด ขร. (ขร.01)' },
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
    if (viewId === 'academic-overview') await renderAcademicOverview();
    else if (viewId === 'academic-clearance') await renderAcademicClearance();
    else if (viewId === 'academic-users') await renderAcademicUsers();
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
// 1. ACADEMIC ROLE VIEWS
// ============================================================
async function renderAcademicOverview(filters = {}) {
  document.getElementById('topTitle').textContent = 'ฝ่ายวิชาการ: แดชบอร์ดภาพรวมและพิจารณาอนุมัติ ขร.';
  const qs = new URLSearchParams();
  if (filters.status && filters.status !== 'all') qs.set('status', filters.status);
  if (filters.department && filters.department !== 'all') qs.set('department', filters.department);
  if (filters.search) qs.set('search', filters.search);

  const [stats, list] = await Promise.all([
    KR.api('/khor-ror/summary-stats'),
    KR.api(`/khor-ror?${qs.toString()}`),
  ]);
  state.stats = stats;
  state.khorRorItems = list.items;

  const c = stats.counts;
  const dist = stats.attendance_distribution || {};
  const main = document.getElementById('appMain');

  main.innerHTML = `
    <div class="flex flex-col gap-6">
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 class="text-2xl font-bold text-on-surface">ฝ่ายวิชาการ: แดชบอร์ดภาพรวมและพิจารณาอนุมัติ ขร.</h1>
          <p class="text-xs text-secondary mt-0.5">ตรวจสอบสถิติเวลาเรียน อนุมัติสถานะติด ขร. อย่างเป็นทางการ และติดตามกระบวนการแก้ไข</p>
        </div>
        <button onclick="window.print()" class="no-print self-start px-4 py-2 rounded-xl bg-surface-container-high text-primary text-xs font-bold hover:bg-surface-container-highest flex items-center gap-1.5">
          <span class="material-symbols-outlined text-base">print</span> พิมพ์รายงานสรุป
        </button>
      </div>

      <!-- KPI Cards -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="bg-surface-container-lowest rounded-2xl p-5 shadow-sm border-b-4 border-primary">
          <div class="text-xs font-bold text-secondary">รายการ ขร. ทั้งหมด</div>
          <div class="text-3xl font-bold text-on-surface mt-2">${c.total} <span class="text-xs font-normal text-secondary">รายการ</span></div>
        </div>
        <div class="bg-surface-container-lowest rounded-2xl p-5 shadow-sm border-b-4 border-error">
          <div class="text-xs font-bold text-error">รอฝ่ายวิชาการตรวจสอบ</div>
          <div class="text-3xl font-bold text-error mt-2">${c.pending_academic} <span class="text-xs font-normal text-secondary">รายการ</span></div>
        </div>
        <div class="bg-surface-container-lowest rounded-2xl p-5 shadow-sm border-b-4 border-tertiary-fixed-dim">
          <div class="text-xs font-bold text-tertiary-container">ติด ขร. / กำลังแก้ ขร.</div>
          <div class="text-3xl font-bold text-tertiary-container mt-2">${c.approved + c.remedial_in_progress} <span class="text-xs font-normal text-secondary">รายการ</span></div>
        </div>
        <div class="bg-surface-container-lowest rounded-2xl p-5 shadow-sm border-b-4 border-emerald-600">
          <div class="text-xs font-bold text-emerald-800">ปลด ขร. สมบูรณ์แล้ว</div>
          <div class="text-3xl font-bold text-emerald-700 mt-2">${c.completed} <span class="text-xs font-normal text-secondary">รายการ</span></div>
        </div>
      </div>

      <!-- Analytics Row -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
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
              การกระจายตัวเวลาเรียนกลุ่มเสี่ยง
            </h2>
            <div class="space-y-3 text-xs">
              <div class="p-3 rounded-xl bg-error-container/50 flex items-center justify-between">
                <span class="font-bold text-error">ต่ำกว่า 60% (วิกฤติหนัก)</span>
                <span class="text-sm font-bold text-error">${dist.critical_under_60 || 0} รายการ</span>
              </div>
              <div class="p-3 rounded-xl bg-tertiary-fixed/60 flex items-center justify-between">
                <span class="font-bold text-on-tertiary-fixed">60% – 74.9% (แก้ตัวได้)</span>
                <span class="text-sm font-bold text-on-tertiary-fixed">${dist.mid_60_74 || 0} รายการ</span>
              </div>
              <div class="p-3 rounded-xl bg-primary-fixed/60 flex items-center justify-between">
                <span class="font-bold text-primary">75% – 79.9% (ก้ำกึ่ง)</span>
                <span class="text-sm font-bold text-primary">${dist.borderline_75_79 || 0} รายการ</span>
              </div>
            </div>
          </div>
          <p class="text-[11px] text-secondary mt-3">เกณฑ์ปกติ: นักศึกษาต้องมีเวลาเรียนไม่น้อยกว่า 80.0% ของคาบเรียนทั้งหมด</p>
        </div>
      </div>

      <!-- Requests Queue Table -->
      <div class="bg-surface-container-lowest rounded-2xl shadow-sm overflow-hidden">
        <div class="p-5 flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-surface-container">
          <div>
            <h2 class="text-base font-bold text-on-surface">รายการคำร้อง ขร. ทั้งหมด</h2>
            <p class="text-xs text-secondary">คลิกปุ่มอนุมัติ/ปฏิเสธ เพื่อพิจารณาคำร้องที่รอตรวจสอบ</p>
          </div>
          <div class="flex flex-wrap items-center gap-2 no-print">
            <input id="acSearch" value="${KR.escapeHtml(filters.search || '')}" placeholder="ค้นหารหัส, ชื่อ, วิชา..."
              class="px-3 py-1.5 rounded-xl bg-surface-container-low text-xs focus:outline-none focus:ring-2 focus:ring-primary/30" />
            <select id="acStatus" class="px-3 py-1.5 rounded-xl bg-surface-container-low text-xs font-semibold">
              <option value="all">ทุกสถานะ</option>
              <option value="pending_academic" ${filters.status === 'pending_academic' ? 'selected' : ''}>รอตรวจสอบ</option>
              <option value="approved" ${filters.status === 'approved' ? 'selected' : ''}>ติด ขร. เป็นทางการ</option>
              <option value="remedial_in_progress" ${filters.status === 'remedial_in_progress' ? 'selected' : ''}>อยู่ระหว่างแก้ ขร.</option>
              <option value="completed" ${filters.status === 'completed' ? 'selected' : ''}>ปลด ขร. แล้ว</option>
              <option value="rejected" ${filters.status === 'rejected' ? 'selected' : ''}>ส่งกลับ/ยกเลิก</option>
            </select>
            <select id="acDept" class="px-3 py-1.5 rounded-xl bg-surface-container-low text-xs font-semibold">
              <option value="all">ทุกสาขาวิชา</option>
              ${state.departments.map((d) => `<option value="${d.code}" ${filters.department === d.code ? 'selected' : ''}>${KR.escapeHtml(d.name)}</option>`).join('')}
            </select>
            <button onclick="applyAcademicFilter()" class="px-3.5 py-1.5 rounded-xl bg-primary text-on-primary text-xs font-bold">กรอง</button>
          </div>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse text-xs">
            <thead class="bg-surface-container-low text-secondary uppercase text-[11px]">
              <tr>
                <th class="py-3 px-4">รหัสคำร้อง</th>
                <th class="py-3 px-4">นักศึกษา</th>
                <th class="py-3 px-4">รายวิชา</th>
                <th class="py-3 px-4">เวลาเรียน</th>
                <th class="py-3 px-4">ผู้เสนอ</th>
                <th class="py-3 px-4">สถานะ</th>
                <th class="py-3 px-4 text-right">การจัดการ</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-surface-container">
              ${list.items.length === 0
                ? '<tr><td colspan="7" class="py-8 text-center text-secondary">ไม่พบรายการที่ตรงเงื่อนไข</td></tr>'
                : list.items.map((item) => `
                  <tr class="hover:bg-surface-container-low/50">
                    <td class="py-3 px-4 font-mono font-bold text-primary">
                      ${KR.escapeHtml(item.request_code)}
                      <div class="text-[11px] font-sans font-normal text-secondary">${KR.formatDate(item.created_at)}</div>
                    </td>
                    <td class="py-3 px-4">
                      <div class="font-bold text-on-surface">${KR.escapeHtml(item.student_name)}</div>
                      <div class="text-[11px] text-secondary">${KR.escapeHtml(item.student_code)} • ${KR.escapeHtml(item.department_code || '')}</div>
                    </td>
                    <td class="py-3 px-4">
                      <div class="font-semibold">${KR.escapeHtml(item.course_code)} ${KR.escapeHtml(item.course_name)}</div>
                      <div class="text-[11px] text-secondary truncate max-w-[200px]">${KR.escapeHtml(item.teacher_remarks || '')}</div>
                    </td>
                    <td class="py-3 px-4">
                      <span class="font-bold text-error">${item.reported_attendance_pct}%</span>
                      <span class="text-[11px] text-secondary block">ขาด ${item.missed_periods}/${item.total_periods} คาบ</span>
                    </td>
                    <td class="py-3 px-4">${KR.escapeHtml(item.teacher_name)}</td>
                    <td class="py-3 px-4">${KR.statusBadge(item.status)}</td>
                    <td class="py-3 px-4 text-right">
                      <div class="inline-flex items-center gap-1">
                        <button onclick="viewKhorRorDetail('${item.id}')" class="p-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-primary" title="ดูรายละเอียด">
                          <span class="material-symbols-outlined text-base">visibility</span>
                        </button>
                        ${item.status === 'pending_academic' ? `
                          <button onclick="openAcademicReviewModal('${item.id}', 'approved')" class="px-2.5 py-1 rounded-lg bg-primary text-on-primary text-[11px] font-bold hover:bg-primary-container">อนุมัติ ขร.</button>
                          <button onclick="openAcademicReviewModal('${item.id}', 'rejected')" class="px-2.5 py-1 rounded-lg bg-error-container text-on-error-container text-[11px] font-bold hover:bg-error hover:text-on-error">ส่งกลับ</button>
                        ` : ''}
                      </div>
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

function applyAcademicFilter() {
  renderAcademicOverview({
    search: document.getElementById('acSearch').value,
    status: document.getElementById('acStatus').value,
    department: document.getElementById('acDept').value,
  });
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
  document.getElementById('topTitle').textContent = 'อาจารย์ผู้สอน: เช็คเวลาเรียนและเสนอติด ขร. (ขร.01)';
  const data = await KR.api('/courses/my');
  state.teacherData = data;

  const atRisk = data.enrollments.filter((e) => Number(e.attendance_pct) < Number(e.min_attendance_pct));
  const eligibleToPropose = atRisk.filter((e) => !e.khor_ror_id);

  document.getElementById('appMain').innerHTML = `
    <div class="flex flex-col gap-6">
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 class="text-2xl font-bold text-on-surface">บันทึกเวลาเรียน &amp; เสนอรายชื่อติด ขร. (แบบ ขร.01)</h1>
          <p class="text-xs text-secondary mt-0.5">นักศึกษาที่มีเวลาเรียนต่ำกว่า 80% สามารถติ๊กเลือกเพื่อส่งเรื่องเสนอฝ่ายวิชาการได้ทันที</p>
        </div>
        <button onclick="submitSelectedProposals()" class="px-5 py-2.5 rounded-xl bg-error text-on-error hover:opacity-90 text-xs font-bold shadow-md flex items-center gap-1.5">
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
        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse text-xs">
            <thead class="bg-surface-container-low text-secondary uppercase text-[11px]">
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
                      <div class="text-[11px] text-secondary font-mono">${KR.escapeHtml(e.student_code)} • ${KR.escapeHtml(e.class_group || '')}</div>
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
                        : `<span class="text-secondary text-[11px]">${e.khor_ror_id ? `รหัส ${KR.escapeHtml(e.request_code)}` : 'เวลาเรียนผ่านเกณฑ์'}</span>`}
                    </td>
                    <td class="py-3 px-4 text-right">
                      <div class="inline-flex items-center gap-1.5">
                        ${e.khor_ror_status ? KR.statusBadge(e.khor_ror_status) : (isLow ? '<span class="px-2 py-0.5 rounded bg-error-container text-error font-bold text-[11px]">เข้าเกณฑ์ ขร.</span>' : '<span class="px-2 py-0.5 rounded bg-surface-container text-primary font-bold text-[11px]">ปกติ</span>')}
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
  document.getElementById('topTitle').textContent = 'อาจารย์ประจำชั้น: ติดตามและบันทึกการให้คำปรึกษานักเรียนในชั้น';
  const data = await KR.api('/advisor/students');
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
          <span class="text-[11px] font-bold bg-primary text-on-primary px-2.5 py-0.5 rounded-lg">บทบาท: ครูที่ปรึกษา / อาจารย์ประจำชั้น</span>
          <h1 class="text-xl font-bold text-on-surface mt-2">ติดตามนักศึกษาในความดูแล (${data.students.length} คน)</h1>
          <p class="text-xs text-secondary">พบนักศึกษาที่มีรายวิชาติด ขร. / รอตรวจสอบ จำนวน <strong class="text-error">${krCount} คน</strong></p>
        </div>
      </div>

      <div class="bg-surface-container-lowest rounded-2xl shadow-sm overflow-hidden">
        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse text-xs">
            <thead class="bg-surface-container-high text-on-surface uppercase text-[11px]">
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
                    <div class="text-[11px] text-secondary font-mono">${KR.escapeHtml(s.username)} • ${KR.escapeHtml(s.class_group || '')}</div>
                  </td>
                  <td class="py-3 px-4">
                    <div class="font-semibold">${KR.escapeHtml(s.parent_name || '-')}</div>
                    <div class="text-[11px] text-secondary">${KR.escapeHtml(s.parent_phone || '-')}</div>
                  </td>
                  <td class="py-3 px-4">
                    <div class="flex flex-col gap-1">
                      ${(s.courses || []).map((c) => `
                        <div class="inline-flex items-center gap-1.5">
                          <span class="px-2 py-0.5 rounded text-[11px] font-semibold ${Number(c.attendance_pct) < 80 ? 'bg-error-container text-on-error-container' : 'bg-surface-container text-primary'}">
                            ${KR.escapeHtml(c.course_code)} (${c.attendance_pct}%)
                          </span>
                          ${c.khor_ror_status ? KR.statusBadge(c.khor_ror_status) : ''}
                        </div>
                      `).join('') || '<span class="text-secondary">-</span>'}
                    </div>
                  </td>
                  <td class="py-3 px-4 max-w-xs">
                    ${s.latest_counseling
                      ? `<div class="font-semibold truncate">${KR.escapeHtml(s.latest_counseling.notes)}</div><div class="text-[11px] text-secondary">${KR.formatDate(s.latest_counseling.created_at)}</div>`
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
async function renderAcademicUsers() {
  document.getElementById('topTitle').textContent = 'ฝ่ายวิชาการ: จัดการผู้ใช้งานและเพิ่มสมาชิกใหม่';
  const data = await KR.api('/admin/users');
  const advisors = data.users.filter((u) => u.role === 'advisor');

  document.getElementById('appMain').innerHTML = `
    <div class="flex flex-col gap-6">
      <div>
        <h1 class="text-2xl font-bold text-on-surface">จัดการผู้ใช้งานระบบ &amp; เพิ่มสมาชิกใหม่</h1>
        <p class="text-xs text-secondary mt-0.5">สร้างบัญชีเข้าใช้งานสำหรับนักศึกษา อาจารย์ผู้สอน ครูที่ปรึกษา และเจ้าหน้าที่ฝ่ายวิชาการ</p>
      </div>

      <!-- ฟอร์มเพิ่มสมาชิกใหม่ -->
      <form onsubmit="submitNewUser(event)" class="bg-surface-container-lowest p-5 rounded-2xl shadow-sm flex flex-col gap-4">
        <h2 class="text-sm font-bold text-primary flex items-center gap-1.5">
          <span class="material-symbols-outlined text-lg">person_add</span> เพิ่มบัญชีผู้ใช้งานใหม่
        </h2>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div>
            <label class="font-bold block mb-1">บทบาท (Role) *</label>
            <select name="role" id="newUserRole" onchange="toggleStudentFields()" class="w-full p-2.5 rounded-xl bg-surface-container-low font-semibold">
              <option value="student">นักศึกษา (Student)</option>
              <option value="teacher">อาจารย์ผู้สอน (Teacher)</option>
              <option value="advisor">ครูที่ปรึกษา (Advisor)</option>
              <option value="academic">ฝ่ายวิชาการ (Academic)</option>
            </select>
          </div>
          <div>
            <label class="font-bold block mb-1">รหัสประจำตัว / Username *</label>
            <input name="username" required placeholder="เช่น 66209010099 หรือ teacher03" class="w-full p-2.5 rounded-xl bg-surface-container-low" />
          </div>
          <div>
            <label class="font-bold block mb-1">รหัสผ่านเริ่มต้น *</label>
            <input name="password" required value="Pass@1234" class="w-full p-2.5 rounded-xl bg-surface-container-low" />
          </div>
          <div>
            <label class="font-bold block mb-1">ชื่อ-นามสกุล *</label>
            <input name="full_name" required placeholder="เช่น นายธนกฤต รักเรียน" class="w-full p-2.5 rounded-xl bg-surface-container-low" />
          </div>
          <div>
            <label class="font-bold block mb-1">สาขาวิชา / แผนก</label>
            <select name="department_id" class="w-full p-2.5 rounded-xl bg-surface-container-low">
              <option value="">-- ไม่ระบุ --</option>
              ${state.departments.map((d) => `<option value="${d.id}">${KR.escapeHtml(d.name)} (${KR.escapeHtml(d.code)})</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="font-bold block mb-1">เบอร์โทรศัพท์</label>
            <input name="phone_number" placeholder="08x-xxx-xxxx" class="w-full p-2.5 rounded-xl bg-surface-container-low" />
          </div>
          <div class="student-only-field">
            <label class="font-bold block mb-1">กลุ่มเรียน / ห้อง</label>
            <input name="class_group" placeholder="เช่น ปวส.2/1" class="w-full p-2.5 rounded-xl bg-surface-container-low" />
          </div>
          <div class="student-only-field">
            <label class="font-bold block mb-1">ครูที่ปรึกษา</label>
            <select name="advisor_id" class="w-full p-2.5 rounded-xl bg-surface-container-low">
              <option value="">-- เลือกครูที่ปรึกษา --</option>
              ${advisors.map((a) => `<option value="${a.id}">${KR.escapeHtml(a.full_name)}</option>`).join('')}
            </select>
          </div>
          <div class="student-only-field">
            <label class="font-bold block mb-1">ชื่อผู้ปกครอง</label>
            <input name="parent_name" placeholder="เช่น นางสมศรี รักเรียน" class="w-full p-2.5 rounded-xl bg-surface-container-low" />
          </div>
          <div class="student-only-field">
            <label class="font-bold block mb-1">เบอร์โทรผู้ปกครอง</label>
            <input name="parent_phone" placeholder="08x-xxx-xxxx" class="w-full p-2.5 rounded-xl bg-surface-container-low" />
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
        <div class="p-4 border-b border-surface-container font-bold text-sm text-on-surface">
          รายชื่อผู้ใช้งานทั้งหมดในระบบ (${data.users.length} บัญชี)
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse text-xs">
            <thead class="bg-surface-container-low text-secondary uppercase text-[11px]">
              <tr>
                <th class="py-3 px-4">Username</th>
                <th class="py-3 px-4">ชื่อ-นามสกุล</th>
                <th class="py-3 px-4">บทบาท</th>
                <th class="py-3 px-4">สาขาวิชา / กลุ่ม</th>
                <th class="py-3 px-4">ครูที่ปรึกษา / ติดต่อ</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-surface-container">
              ${data.users.map((u) => `
                <tr class="hover:bg-surface-container-low/50">
                  <td class="py-2.5 px-4 font-mono font-bold text-primary">${KR.escapeHtml(u.username)}</td>
                  <td class="py-2.5 px-4 font-semibold">${KR.escapeHtml(u.full_name)}</td>
                  <td class="py-2.5 px-4">${KR.roleLabel(u.role)}</td>
                  <td class="py-2.5 px-4">${KR.escapeHtml(u.department_name || '-')} ${u.class_group ? `(${KR.escapeHtml(u.class_group)})` : ''}</td>
                  <td class="py-2.5 px-4 text-secondary">${u.role === 'student' ? `ที่ปรึกษา: ${KR.escapeHtml(u.advisor_name || '-')}` : KR.escapeHtml(u.phone_number || '-')}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

function toggleStudentFields() {
  const isStudent = document.getElementById('newUserRole').value === 'student';
  document.querySelectorAll('.student-only-field').forEach((el) => {
    el.style.display = isStudent ? 'block' : 'none';
  });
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