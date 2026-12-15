const express = require('express');
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');
const { query } = require('../db/pool');
const { authenticate, requireRole } = require('../middleware/auth');
const { upload, uploadDir } = require('../middleware/upload');

const router = express.Router();

const DEFAULT_BRANDING = {
  college_name: 'วิทยาลัยอาชีวศึกษาฉะเชิงเทรา',
  college_logo_url: '/images/college-logo.png',
  current_term: process.env.APP_TERM || '2/2567',
};

async function ensureSettingsTable() {
  await query(`
    CREATE TABLE IF NOT EXISTS system_settings (
      key VARCHAR(64) PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
    )
  `);
  await query(
    `INSERT INTO system_settings (key, value) VALUES
       ('college_name', $1),
       ('college_logo_url', $2),
       ('current_term', $3)
     ON CONFLICT (key) DO NOTHING`,
    [DEFAULT_BRANDING.college_name, DEFAULT_BRANDING.college_logo_url, DEFAULT_BRANDING.current_term]
  );
}

// GET /api/v1/public/branding — ข้อมูลวิทยาลัยสำหรับหน้า Login และระบบ
router.get('/public/branding', async (_req, res) => {
  try {
    await ensureSettingsTable();
    const result = await query('SELECT key, value FROM system_settings');
    const settings = { ...DEFAULT_BRANDING };
    for (const row of result.rows) {
      settings[row.key] = row.value;
    }
    res.json(settings);
  } catch (err) {
    res.json(DEFAULT_BRANDING);
  }
});

// GET /api/v1/public/logo/:filename — แสดงรูปโลโก้ที่อัปโหลด
router.get('/public/logo/:filename', (req, res) => {
  const safeName = path.basename(req.params.filename);
  const fullPath = path.join(uploadDir, safeName);
  if (!fs.existsSync(fullPath)) {
    return res.status(404).end();
  }
  res.sendFile(fullPath);
});

// GET /api/v1/terms — รายการภาคเรียนที่มีในระบบ
router.get('/terms', authenticate, async (_req, res) => {
  try {
    await ensureSettingsTable();
    const [courseTermsRes, settingRes] = await Promise.all([
      query('SELECT DISTINCT term FROM courses ORDER BY term DESC'),
      query("SELECT value FROM system_settings WHERE key = 'current_term'"),
    ]);
    const currentTerm = settingRes.rows[0]?.value || DEFAULT_BRANDING.current_term;
    const termSet = new Set(courseTermsRes.rows.map((r) => r.term));
    termSet.add(currentTerm);
    res.json({
      terms: Array.from(termSet),
      current_term: currentTerm,
    });
  } catch (err) {
    res.status(500).json({ error: 'ไม่สามารถดึงข้อมูลภาคเรียนได้' });
  }
});

// PATCH /api/v1/admin/settings [Academic] — ตั้งค่าชื่อวิทยาลัย ภาคเรียน และโลโก้
router.patch(
  '/admin/settings',
  authenticate,
  requireRole('academic'),
  upload.single('logo'),
  async (req, res) => {
    try {
      await ensureSettingsTable();
      const { college_name, current_term } = req.body || {};

      if (college_name && String(college_name).trim()) {
        await query(
          `INSERT INTO system_settings (key, value, updated_at) VALUES ('college_name', $1, NOW())
           ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
          [String(college_name).trim()]
        );
      }

      if (current_term && String(current_term).trim()) {
        await query(
          `INSERT INTO system_settings (key, value, updated_at) VALUES ('current_term', $1, NOW())
           ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
          [String(current_term).trim()]
        );
      }

      if (req.file) {
        const ext = path.extname(req.file.originalname).toLowerCase();
        if (!['.png', '.jpg', '.jpeg'].includes(ext)) {
          fs.unlinkSync(req.file.path);
          return res.status(400).json({ error: 'โลโก้วิทยาลัยรองรับเฉพาะไฟล์ PNG หรือ JPG เท่านั้น' });
        }
        const logoUrl = `/api/v1/public/logo/${req.file.filename}`;
        await query(
          `INSERT INTO system_settings (key, value, updated_at) VALUES ('college_logo_url', $1, NOW())
           ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
          [logoUrl]
        );
      }

      const result = await query('SELECT key, value FROM system_settings');
      const settings = { ...DEFAULT_BRANDING };
      for (const row of result.rows) {
        settings[row.key] = row.value;
      }
      res.json({ message: 'บันทึกการตั้งค่าวิทยาลัยเรียบร้อยแล้ว', settings });
    } catch (err) {
      console.error('Update settings error:', err);
      res.status(500).json({ error: 'ไม่สามารถบันทึกการตั้งค่าได้' });
    }
  }
);

// GET /api/v1/departments
router.get('/departments', authenticate, async (_req, res) => {
  const result = await query('SELECT id, code, name FROM departments ORDER BY code');
  res.json({ departments: result.rows });
});

// GET /api/v1/courses/my [Teacher] — Courses & enrolled students
router.get('/courses/my', authenticate, requireRole('teacher'), async (req, res) => {
  try {
    const { term } = req.query;
    const params = [req.user.id];
    let termCond = '';
    if (term && term !== 'all') {
      params.push(term);
      termCond = `AND c.term = $${params.length}`;
    }

    const coursesRes = await query(
      `SELECT DISTINCT c.id, c.course_code, c.course_name, c.credits,
              c.total_periods, c.min_attendance_pct, c.term
       FROM courses c
       JOIN course_enrollments ce ON ce.course_id = c.id
       WHERE ce.teacher_id = $1 ${termCond}
       ORDER BY c.course_code`,
      params
    );

    const enrollmentsRes = await query(
      `SELECT ce.id AS enrollment_id, ce.course_id, ce.attended_periods,
              ce.excused_periods, ce.absent_periods, ce.attendance_pct,
              c.course_code, c.course_name, c.total_periods, c.min_attendance_pct, c.term,
              stu.id AS student_id, stu.username AS student_code,
              stu.full_name AS student_name, stu.class_group,
              d.name AS department_name,
              kr.id AS khor_ror_id, kr.request_code, kr.status AS khor_ror_status
       FROM course_enrollments ce
       JOIN courses c ON c.id = ce.course_id
       JOIN users stu ON stu.id = ce.student_id
       LEFT JOIN departments d ON d.id = stu.department_id
       LEFT JOIN khor_ror_requests kr ON kr.enrollment_id = ce.id AND kr.status != 'rejected'
       WHERE ce.teacher_id = $1 ${termCond}
       ORDER BY ce.attendance_pct ASC, stu.username ASC`,
      params
    );

    res.json({
      courses: coursesRes.rows,
      enrollments: enrollmentsRes.rows,
    });
  } catch (err) {
    console.error('courses/my error:', err);
    res.status(500).json({ error: 'ไม่สามารถดึงข้อมูลรายวิชาได้' });
  }
});

// PATCH /api/v1/enrollments/:id/attendance [Teacher]
router.patch('/enrollments/:id/attendance', authenticate, requireRole('teacher'), async (req, res) => {
  try {
    const { attended_periods, excused_periods, absent_periods } = req.body || {};
    const check = await query(
      `SELECT ce.*, c.total_periods
       FROM course_enrollments ce
       JOIN courses c ON c.id = ce.course_id
       WHERE ce.id = $1 AND ce.teacher_id = $2`,
      [req.params.id, req.user.id]
    );
    if (check.rows.length === 0) {
      return res.status(404).json({ error: 'ไม่พบข้อมูลการลงทะเบียนในรายวิชาของคุณ' });
    }

    const total = Number(check.rows[0].total_periods) || 40;
    const att = Math.max(0, parseInt(attended_periods, 10) || 0);
    const exc = Math.max(0, parseInt(excused_periods, 10) || 0);
    const abs = Math.max(0, parseInt(absent_periods, 10) || 0);
    const pct = Math.min(100, Math.max(0, Number((((att + exc) / total) * 100).toFixed(2))));

    const upd = await query(
      `UPDATE course_enrollments
       SET attended_periods = $1, excused_periods = $2, absent_periods = $3,
           attendance_pct = $4, updated_at = NOW()
       WHERE id = $5
       RETURNING *`,
      [att, exc, abs, pct, req.params.id]
    );

    res.json({ message: 'อัปเดตเวลาเรียนเรียบร้อยแล้ว', enrollment: upd.rows[0] });
  } catch (err) {
    console.error('update attendance error:', err);
    res.status(500).json({ error: 'ไม่สามารถอัปเดตเวลาเรียนได้' });
  }
});

// GET /api/v1/student/enrollments [Student]
router.get('/student/enrollments', authenticate, requireRole('student'), async (req, res) => {
  try {
    const resRows = await query(
      `SELECT ce.id AS enrollment_id, ce.attended_periods, ce.excused_periods,
              ce.absent_periods, ce.attendance_pct,
              c.course_code, c.course_name, c.credits, c.total_periods, c.min_attendance_pct, c.term,
              t.full_name AS teacher_name,
              kr.id AS khor_ror_id, kr.request_code, kr.status AS khor_ror_status
       FROM course_enrollments ce
       JOIN courses c ON c.id = ce.course_id
       JOIN users t ON t.id = ce.teacher_id
       LEFT JOIN khor_ror_requests kr ON kr.enrollment_id = ce.id AND kr.status != 'rejected'
       WHERE ce.student_id = $1
       ORDER BY ce.attendance_pct ASC`,
      [req.user.id]
    );
    res.json({ enrollments: resRows.rows });
  } catch (err) {
    res.status(500).json({ error: 'ไม่สามารถดึงข้อมูลเวลาเรียนได้' });
  }
});

// GET /api/v1/advisor/students [Advisor]
router.get('/advisor/students', authenticate, requireRole('advisor'), async (req, res) => {
  try {
    const { term } = req.query;
    const params = [req.user.id];
    let termCond = '';
    if (term && term !== 'all') {
      params.push(term);
      termCond = `AND c.term = $${params.length}`;
    }

    const studentsRes = await query(
      `SELECT u.id, u.username, u.full_name, u.class_group, u.phone_number,
              u.parent_name, u.parent_phone,
              d.name AS department_name,
              (SELECT json_agg(json_build_object(
                 'course_code', c.course_code,
                 'course_name', c.course_name,
                 'term', c.term,
                 'attendance_pct', ce.attendance_pct,
                 'absent_periods', ce.absent_periods,
                 'khor_ror_status', kr.status,
                 'request_code', kr.request_code
               ))
               FROM course_enrollments ce
               JOIN courses c ON c.id = ce.course_id
               LEFT JOIN khor_ror_requests kr ON kr.enrollment_id = ce.id AND kr.status != 'rejected'
               WHERE ce.student_id = u.id ${termCond}) AS courses,
              (SELECT json_build_object(
                 'channel', cl.channel, 'outcome', cl.outcome, 'notes', cl.notes, 'created_at', cl.created_at
               )
               FROM counseling_logs cl
               WHERE cl.student_id = u.id
               ORDER BY cl.created_at DESC LIMIT 1) AS latest_counseling
       FROM users u
       LEFT JOIN departments d ON d.id = u.department_id
       WHERE u.advisor_id = $1 AND u.role = 'student'
       ORDER BY u.username`,
      params
    );

    res.json({ students: studentsRes.rows });
  } catch (err) {
    console.error('advisor/students error:', err);
    res.status(500).json({ error: 'ไม่สามารถดึงข้อมูลนักศึกษาในที่ปรึกษาได้' });
  }
});

// GET /api/v1/advisor/students/:studentId/counseling [Advisor]
router.get('/advisor/students/:studentId/counseling', authenticate, requireRole('advisor'), async (req, res) => {
  const logs = await query(
    `SELECT cl.*, adv.full_name AS advisor_name
     FROM counseling_logs cl
     JOIN users adv ON adv.id = cl.advisor_id
     WHERE cl.student_id = $1 AND cl.advisor_id = $2
     ORDER BY cl.created_at DESC`,
    [req.params.studentId, req.user.id]
  );
  res.json({ logs: logs.rows });
});

// POST /api/v1/advisor/students/:studentId/counseling [Advisor]
router.post('/advisor/students/:studentId/counseling', authenticate, requireRole('advisor'), async (req, res) => {
  try {
    const { channel, outcome, notes, next_followup_date } = req.body || {};
    if (!notes || !notes.trim()) {
      return res.status(400).json({ error: 'กรุณากรอกรายละเอียดการให้คำปรึกษา' });
    }
    const stuCheck = await query(
      `SELECT id FROM users WHERE id = $1 AND advisor_id = $2`,
      [req.params.studentId, req.user.id]
    );
    if (stuCheck.rows.length === 0) {
      return res.status(403).json({ error: 'นักศึกษาไม่ได้อยู่ในความดูแลของคุณ' });
    }

    const ins = await query(
      `INSERT INTO counseling_logs (advisor_id, student_id, channel, outcome, notes, next_followup_date)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [req.user.id, req.params.studentId, channel || 'call', outcome || 'understood', notes.trim(), next_followup_date || null]
    );

    res.status(201).json({ message: 'บันทึกการให้คำปรึกษาเรียบร้อยแล้ว', log: ins.rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'ไม่สามารถบันทึกการให้คำปรึกษาได้' });
  }
});

// GET /api/v1/notifications
router.get('/notifications', authenticate, async (req, res) => {
  const resRows = await query(
    `SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 30`,
    [req.user.id]
  );
  res.json({ notifications: resRows.rows });
});

// PATCH /api/v1/notifications/read-all
router.patch('/notifications/read-all', authenticate, async (req, res) => {
  await query(`UPDATE notifications SET is_read = TRUE WHERE user_id = $1`, [req.user.id]);
  res.json({ message: 'อ่านการแจ้งเตือนทั้งหมดแล้ว' });
});

// GET /api/v1/files/:filename — Authenticated safe file download (prevents public exposure & path traversal)
router.get('/files/:filename', authenticate, (req, res) => {
  const safeName = path.basename(req.params.filename);
  const fullPath = path.join(uploadDir, safeName);
  if (!fs.existsSync(fullPath)) {
    return res.status(404).json({ error: 'ไม่พบไฟล์เอกสาร' });
  }
  res.sendFile(fullPath);
});

// GET /api/v1/admin/users [Academic] — ดึงรายชื่อผู้ใช้ (รองรับค้นหา กรอง และแบ่งหน้า)
router.get('/admin/users', authenticate, requireRole('academic'), async (req, res) => {
  try {
    const { search, role, page, limit } = req.query;
    const conditions = [];
    const params = [];

    if (role && role !== 'all') {
      params.push(role);
      conditions.push(`u.role = $${params.length}`);
    }
    if (search && String(search).trim()) {
      params.push(`%${String(search).trim()}%`);
      const idx = params.length;
      conditions.push(`(u.username ILIKE $${idx} OR u.full_name ILIKE $${idx} OR COALESCE(u.class_group, '') ILIKE $${idx})`);
    }
    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const countRes = await query(`SELECT COUNT(*)::int AS total FROM users u ${whereSql}`, params);
    const total = countRes.rows[0].total;

    const queryParams = [...params];
    let paginationSql = '';
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = limit ? Math.min(100, Math.max(1, parseInt(limit, 10) || 10)) : null;
    if (limitNum) {
      const offset = (pageNum - 1) * limitNum;
      queryParams.push(limitNum, offset);
      paginationSql = `LIMIT $${queryParams.length - 1} OFFSET $${queryParams.length}`;
    }

    const [usersRes, advisorsRes] = await Promise.all([
      query(
        `SELECT u.id, u.username, u.full_name, u.email, u.role, u.phone_number,
                u.class_group, u.parent_name, u.parent_phone, u.department_id, u.advisor_id, u.created_at,
                d.code AS department_code, d.name AS department_name,
                adv.full_name AS advisor_name
         FROM users u
         LEFT JOIN departments d ON d.id = u.department_id
         LEFT JOIN users adv ON adv.id = u.advisor_id
         ${whereSql}
         ORDER BY u.role, u.username
         ${paginationSql}`,
        queryParams
      ),
      query(`SELECT id, full_name FROM users WHERE role = 'advisor' ORDER BY full_name`),
    ]);

    res.json({
      users: usersRes.rows,
      advisors: advisorsRes.rows,
      total,
      page: limitNum ? pageNum : 1,
      limit: limitNum || total,
      totalPages: limitNum ? Math.max(1, Math.ceil(total / limitNum)) : 1,
    });
  } catch (err) {
    console.error('admin/users error:', err);
    res.status(500).json({ error: 'ไม่สามารถดึงรายชื่อผู้ใช้งานได้' });
  }
});

// POST /api/v1/admin/users [Academic] — เพิ่มสมาชิกใหม่เข้าระบบ
router.post('/admin/users', authenticate, requireRole('academic'), async (req, res) => {
  try {
    const {
      username, password, full_name, email, role,
      phone_number, class_group, parent_name, parent_phone,
      department_id, advisor_id
    } = req.body || {};

    if (!username || !password || !full_name || !role) {
      return res.status(400).json({ error: 'กรุณากรอกรหัสประจำตัว, รหัสผ่าน, ชื่อ-นามสกุล และบทบาทให้ครบถ้วน' });
    }
    if (!['student', 'teacher', 'advisor', 'academic'].includes(role)) {
      return res.status(400).json({ error: 'บทบาทผู้ใช้งานไม่ถูกต้อง' });
    }

    const dup = await query('SELECT id FROM users WHERE username = $1', [String(username).trim()]);
    if (dup.rows.length > 0) {
      return res.status(400).json({ error: 'รหัสประจำตัว / Username นี้มีอยู่ในระบบแล้ว' });
    }

    const passwordHash = await bcrypt.hash(String(password), 10);
    const ins = await query(
      `INSERT INTO users (
         username, password_hash, full_name, email, role,
         phone_number, class_group, parent_name, parent_phone,
         department_id, advisor_id
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING id, username, full_name, role`,
      [
        String(username).trim(),
        passwordHash,
        full_name.trim(),
        email || null,
        role,
        phone_number || null,
        role === 'student' ? (class_group || null) : null,
        role === 'student' ? (parent_name || null) : null,
        role === 'student' ? (parent_phone || null) : null,
        department_id || null,
        role === 'student' ? (advisor_id || null) : null,
      ]
    );

    res.status(201).json({ message: 'เพิ่มบัญชีผู้ใช้งานใหม่เรียบร้อยแล้ว', user: ins.rows[0] });
  } catch (err) {
    console.error('Create user error:', err);
    res.status(500).json({ error: 'เกิดข้อผิดพลาดในการเพิ่มผู้ใช้งาน' });
  }
});

// PATCH /api/v1/admin/users/:id [Academic] — แก้ไขข้อมูลผู้ใช้งาน
router.patch('/admin/users/:id', authenticate, requireRole('academic'), async (req, res) => {
  try {
    const { id } = req.params;
    const {
      full_name, email, role, phone_number,
      class_group, parent_name, parent_phone,
      department_id, advisor_id, password,
    } = req.body || {};

    if (!full_name || !String(full_name).trim() || !role) {
      return res.status(400).json({ error: 'กรุณากรอกชื่อ-นามสกุล และบทบาทให้ครบถ้วน' });
    }
    if (!['student', 'teacher', 'advisor', 'academic'].includes(role)) {
      return res.status(400).json({ error: 'บทบาทผู้ใช้งานไม่ถูกต้อง' });
    }
    if (id === req.user.id && role !== 'academic') {
      return res.status(400).json({ error: 'ไม่สามารถเปลี่ยนบทบาทของบัญชีที่กำลังใช้งานอยู่ได้' });
    }

    let passwordHash = null;
    if (password && String(password).trim()) {
      if (String(password).trim().length < 6) {
        return res.status(400).json({ error: 'รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร' });
      }
      passwordHash = await bcrypt.hash(String(password).trim(), 10);
    }

    const upd = await query(
      `UPDATE users
       SET full_name = $1,
           email = $2,
           role = $3,
           phone_number = $4,
           class_group = $5,
           parent_name = $6,
           parent_phone = $7,
           department_id = $8,
           advisor_id = $9,
           password_hash = COALESCE($10, password_hash)
       WHERE id = $11
       RETURNING id, username, full_name, role`,
      [
        String(full_name).trim(),
        email ? String(email).trim() : null,
        role,
        phone_number ? String(phone_number).trim() : null,
        role === 'student' ? (class_group ? String(class_group).trim() : null) : null,
        role === 'student' ? (parent_name ? String(parent_name).trim() : null) : null,
        role === 'student' ? (parent_phone ? String(parent_phone).trim() : null) : null,
        department_id || null,
        role === 'student' ? (advisor_id || null) : null,
        passwordHash,
        id,
      ]
    );

    if (upd.rows.length === 0) {
      return res.status(404).json({ error: 'ไม่พบผู้ใช้งานที่ต้องการแก้ไข' });
    }

    res.json({ message: 'แก้ไขข้อมูลผู้ใช้งานเรียบร้อยแล้ว', user: upd.rows[0] });
  } catch (err) {
    console.error('Update user error:', err);
    res.status(500).json({ error: 'เกิดข้อผิดพลาดในการแก้ไขข้อมูลผู้ใช้งาน' });
  }
});

// DELETE /api/v1/admin/users/:id [Academic] — ลบบัญชีผู้ใช้งาน
router.delete('/admin/users/:id', authenticate, requireRole('academic'), async (req, res) => {
  try {
    const { id } = req.params;
    if (id === req.user.id) {
      return res.status(400).json({ error: 'ไม่สามารถลบบัญชีของตนเองที่กำลังใช้งานอยู่ได้' });
    }
    const del = await query('DELETE FROM users WHERE id = $1 RETURNING id, username, full_name', [id]);
    if (del.rows.length === 0) {
      return res.status(404).json({ error: 'ไม่พบผู้ใช้งานที่ต้องการลบ' });
    }
    res.json({ message: `ลบบัญชี "${del.rows[0].full_name}" เรียบร้อยแล้ว` });
  } catch (err) {
    console.error('Delete user error:', err);
    res.status(500).json({ error: 'เกิดข้อผิดพลาดในการลบบัญชีผู้ใช้งาน' });
  }
});

module.exports = router;