const express = require('express');
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');
const { query } = require('../db/pool');
const { authenticate, requireRole } = require('../middleware/auth');
const { uploadDir } = require('../middleware/upload');

const router = express.Router();

// GET /api/v1/departments
router.get('/departments', authenticate, async (_req, res) => {
  const result = await query('SELECT id, code, name FROM departments ORDER BY code');
  res.json({ departments: result.rows });
});

// GET /api/v1/courses/my [Teacher] — Courses & enrolled students
router.get('/courses/my', authenticate, requireRole('teacher'), async (req, res) => {
  try {
    const coursesRes = await query(
      `SELECT DISTINCT c.id, c.course_code, c.course_name, c.credits,
              c.total_periods, c.min_attendance_pct, c.term
       FROM courses c
       JOIN course_enrollments ce ON ce.course_id = c.id
       WHERE ce.teacher_id = $1
       ORDER BY c.course_code`,
      [req.user.id]
    );

    const enrollmentsRes = await query(
      `SELECT ce.id AS enrollment_id, ce.course_id, ce.attended_periods,
              ce.excused_periods, ce.absent_periods, ce.attendance_pct,
              c.course_code, c.course_name, c.total_periods, c.min_attendance_pct,
              stu.id AS student_id, stu.username AS student_code,
              stu.full_name AS student_name, stu.class_group,
              d.name AS department_name,
              kr.id AS khor_ror_id, kr.request_code, kr.status AS khor_ror_status
       FROM course_enrollments ce
       JOIN courses c ON c.id = ce.course_id
       JOIN users stu ON stu.id = ce.student_id
       LEFT JOIN departments d ON d.id = stu.department_id
       LEFT JOIN khor_ror_requests kr ON kr.enrollment_id = ce.id AND kr.status != 'rejected'
       WHERE ce.teacher_id = $1
       ORDER BY ce.attendance_pct ASC, stu.username ASC`,
      [req.user.id]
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
    const studentsRes = await query(
      `SELECT u.id, u.username, u.full_name, u.class_group, u.phone_number,
              u.parent_name, u.parent_phone,
              d.name AS department_name,
              (SELECT json_agg(json_build_object(
                 'course_code', c.course_code,
                 'course_name', c.course_name,
                 'attendance_pct', ce.attendance_pct,
                 'absent_periods', ce.absent_periods,
                 'khor_ror_status', kr.status,
                 'request_code', kr.request_code
               ))
               FROM course_enrollments ce
               JOIN courses c ON c.id = ce.course_id
               LEFT JOIN khor_ror_requests kr ON kr.enrollment_id = ce.id AND kr.status != 'rejected'
               WHERE ce.student_id = u.id) AS courses,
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
      [req.user.id]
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

// GET /api/v1/admin/users [Academic] — ดึงรายชื่อผู้ใช้และครูที่ปรึกษาทั้งหมด
router.get('/admin/users', authenticate, requireRole('academic'), async (_req, res) => {
  try {
    const usersRes = await query(
      `SELECT u.id, u.username, u.full_name, u.email, u.role, u.phone_number,
              u.class_group, u.parent_name, u.parent_phone, u.created_at,
              d.code AS department_code, d.name AS department_name,
              adv.full_name AS advisor_name
       FROM users u
       LEFT JOIN departments d ON d.id = u.department_id
       LEFT JOIN users adv ON adv.id = u.advisor_id
       ORDER BY u.role, u.username`
    );
    res.json({ users: usersRes.rows });
  } catch (err) {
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

module.exports = router;