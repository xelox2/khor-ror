// Shared helpers, XSS escaping, API wrapper, and status badges
window.KR = {
  escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  },

  async api(path, options = {}) {
    const opts = {
      credentials: 'include',
      headers: {},
      ...options,
    };
    if (opts.body && !(opts.body instanceof FormData)) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(opts.body);
    }
    const res = await fetch(`/api/v1${path}`, opts);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 401 && !window.location.pathname.endsWith('login.html') && window.location.pathname !== '/') {
        window.location.href = '/';
      }
      throw new Error(data.error || `เกิดข้อผิดพลาด (${res.status})`);
    }
    return data;
  },

  roleLabel(role) {
    const map = {
      academic: 'ฝ่ายวิชาการ / ทะเบียน',
      teacher: 'อาจารย์ผู้สอน',
      student: 'นักศึกษา',
      advisor: 'อาจารย์ประจำชั้น / ที่ปรึกษา',
    };
    return map[role] || role;
  },

  statusBadge(status) {
    const map = {
      pending_academic: { label: 'รอฝ่ายวิชาการอนุมัติ', cls: 'bg-tertiary-fixed text-on-tertiary-fixed' },
      approved: { label: 'อนุมัติติด ขร.', cls: 'bg-error-container text-on-error-container' },
      remedial_in_progress: { label: 'กำลังดำเนินการแก้ ขร.', cls: 'bg-primary-fixed text-on-primary-fixed' },
      completed: { label: 'ปลด ขร. สำเร็จ', cls: 'bg-emerald-100 text-emerald-900' },
      rejected: { label: 'ส่งกลับ / ยกเลิก', cls: 'bg-surface-container-high text-secondary' },
    };
    const info = map[status] || { label: status, cls: 'bg-surface-container text-on-surface' };
    return `<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold ${info.cls}">${info.label}</span>`;
  },

  evalBadge(ev) {
    const map = {
      in_progress: { label: 'รอตรวจประเมิน', cls: 'bg-tertiary-fixed text-on-tertiary-fixed' },
      passed: { label: 'ผ่านเกณฑ์แก้ ขร.', cls: 'bg-emerald-100 text-emerald-900' },
      failed: { label: 'ส่งกลับแก้ไข', cls: 'bg-error-container text-on-error-container' },
    };
    const info = map[ev] || { label: '-', cls: 'bg-surface-container text-secondary' };
    return `<span class="inline-flex items-center px-2 py-0.5 rounded text-xs font-bold ${info.cls}">${info.label}</span>`;
  },

  formatDate(iso) {
    if (!iso) return '-';
    const d = new Date(iso);
    return d.toLocaleDateString('th-TH', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  },

  initials(name) {
    if (!name) return 'U';
    const cleaned = name.replace(/^(ดร\.|ผศ\.|รศ\.|ศ\.|อ\.|นาย|นางสาว|น\.ส\.|นาง)\s*/g, '').trim();
    return cleaned.slice(0, 2);
  },

  toast(message, type = 'success') {
    const el = document.getElementById('toastBox');
    if (!el) return;
    const icon = document.getElementById('toastIcon');
    const msg = document.getElementById('toastMsg');
    msg.textContent = message;
    if (type === 'error') {
      icon.textContent = 'error';
      icon.className = 'material-symbols-outlined text-red-400';
    } else if (type === 'warning') {
      icon.textContent = 'warning';
      icon.className = 'material-symbols-outlined text-amber-300';
    } else {
      icon.textContent = 'check_circle';
      icon.className = 'material-symbols-outlined text-primary-fixed';
    }
    el.classList.remove('translate-y-24', 'opacity-0', 'pointer-events-none');
    el.classList.add('translate-y-0', 'opacity-100');
    clearTimeout(window._toastTimer);
    window._toastTimer = setTimeout(() => {
      el.classList.add('translate-y-24', 'opacity-0', 'pointer-events-none');
      el.classList.remove('translate-y-0', 'opacity-100');
    }, 3800);
  },

  initTheme() {
    const saved = localStorage.getItem('kr_theme');
    const isDark = saved === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    this.syncThemeButton(isDark);
  },

  toggleTheme() {
    const isDark = !document.documentElement.classList.contains('dark');
    document.documentElement.classList.toggle('dark', isDark);
    localStorage.setItem('kr_theme', isDark ? 'dark' : 'light');
    this.syncThemeButton(isDark);
  },

  syncThemeButton(isDark) {
    const icon = document.getElementById('themeIcon');
    const label = document.getElementById('themeLabel');
    if (icon) icon.textContent = isDark ? 'light_mode' : 'dark_mode';
    if (label) label.textContent = isDark ? 'โหมดสว่าง' : 'โหมดมืด';
  },
};

document.addEventListener('DOMContentLoaded', () => {
  if (window.KR) window.KR.initTheme();
});
