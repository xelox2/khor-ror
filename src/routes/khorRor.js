const express = require('express');
const { query } = require('../db/pool');
const { authenticate, requireRole } = require('../middleware/auth');
const { upload } = require('../middleware/upload');
const { createNotification, logAudit } = require('../services/notificationService');

const router = express.Router();

// Helper to generate next request_code e.g. KR-2567-006
async function generateRequestCode(term = '2/2567') {
  const year = (term.split('/')[1] || '2567').replace(/[^0-9]/g, '');
  const res = await query(
    `SELECT COUNT(*)::int AS cnt FROM khor_ror_requests`
  );
  const seq = String(res.rows[0].cnt + 1).padStart(3, '0');
  const rand = Math.floor(10 + Math.random() * 89);
  return `KR-${year}-${seq}${rand}`;
}

// GET /api/v1/khor-ror/summary-stats
router.get('/summary-stats', authenticate, async (req, res) => {
  try {
    const { role, id: userId } = req.user;
    const { term } = req.query;
    let whereClause = 'WHERE 1=1';
    const params = [];

    if (role === 'student') {
      params.push(userId);
      whereClause += ` AND kr.student_id = $${params.length}`;
    } else if (role === 'teacher') {
      params.push(userId);
      whereClause += ` AND kr.teacher_id = $${params.length}`;
    } else if (role === 'advisor') {
      params.push(userId);
      whereClause += ` AND stu.advisor_id = $${params.length}`;
    }

    if (term && term !== 'all') {
      params.push(term);
      whereClause += ` AND c.term = $${params.length}`;
    }

    const statusRes = await query(
      `SELECT kr.status, COUNT(*)::int AS count
       FROM khor_ror_requests kr
       JOIN course_enrollments ce ON ce.id = kr.enrollment_id
       JOIN courses c ON c.id = ce.course_id
       JOIN users stu ON stu.id = kr.student_id
       ${whereClause}
       GROUP BY kr.status`,
      params
    );

    const counts = {
      pending_academic: 0,
      approved: 0,
      remedial_in_progress: 0,
      completed: 0,
      rejected: 0,
      total: 0,
    };
    for (const row of statusRes.rows) {
      counts[row.status] = row.count;
      counts.total += row.count;
    }

    const deptParams = [];
    let deptTermCond = '';
    if (term && term !== 'all') {
      deptParams.push(term);
      deptTermCond = `AND c.term = $${deptParams.length}`;
    }

    const deptRes = await query(
      `SELECT d.code, d.name,
              COUNT(kr_f.id)::int AS total,
              COUNT(kr_f.id) FILTER (WHERE kr_f.status = 'pending_academic')::int AS pending,
              COUNT(kr_f.id) FILTER (WHERE kr_f.status IN ('approved', 'remedial_in_progress'))::int AS in_progress,
              COUNT(kr_f.id) FILTER (WHERE kr_f.status = 'completed')::int AS completed
       FROM departments d
       LEFT JOIN users stu ON stu.department_id = d.id AND stu.role = 'student'
       LEFT JOIN (
         SELECT kr.id, kr.student_id, kr.status
         FROM khor_ror_requests kr
         JOIN course_enrollments ce ON ce.id = kr.enrollment_id
         JOIN courses c ON c.id = ce.course_id
         WHERE 1=1 ${deptTermCond}
       ) kr_f ON kr_f.student_id = stu.id
       GROUP BY d.id, d.code, d.name
       ORDER BY total DESC`,
      deptParams
    );

    const distRes = await query(
      `SELECT
         COUNT(*) FILTER (WHERE ce.attendance_pct < 60)::int AS critical_under_60,
         COUNT(*) FILTER (WHERE ce.attendance_pct >= 60 AND ce.attendance_pct < 75)::int AS mid_60_74,
         COUNT(*) FILTER (WHERE ce.attendance_pct >= 75 AND ce.attendance_pct < 80)::int AS borderline_75_79
       FROM khor_ror_requests kr
       JOIN course_enrollments ce ON ce.id = kr.enrollment_id
       JOIN courses c ON c.id = ce.course_id
       JOIN users stu ON stu.id = kr.student_id
       ${whereClause}`,
      params
    );

    res.json({
      counts,
      by_department: deptRes.rows,
      attendance_distribution: distRes.rows[0],
    });
  } catch (err) {
    console.error('summary-stats error:', err);
    res.status(500).json({ error: 'ไม่สามารถโหลดข้อมูลสถิติได้' });
  }
});

// GET /api/v1/khor-ror
router.get('/', authenticate, async (req, res) => {
  try {
    const { status, term, department, search, page, limit } = req.query;
    const { role, id: userId } = req.user;

    const conditions = [];
    const params = [];

    if (role === 'student') {
      params.push(userId);
      conditions.push(`kr.student_id = $${params.length}`);
    } else if (role === 'teacher') {
      params.push(userId);
      conditions.push(`kr.teacher_id = $${params.length}`);
    } else if (role === 'advisor') {
      params.push(userId);
      conditions.push(`stu.advisor_id = $${params.length}`);
    }

    if (status && status !== 'all') {
      params.push(status);
      conditions.push(`kr.status = $${params.length}`);
    }
    if (term && term !== 'all') {
      params.push(term);
      conditions.push(`c.term = $${params.length}`);
    }
    if (department && department !== 'all') {
      params.push(department);
      conditions.push(`d.code = $${params.length}`);
    }
    if (search) {
      params.push(`%${search.trim()}%`);
      const idx = params.length;
      conditions.push(
        `(kr.request_code ILIKE $${idx} OR stu.full_name ILIKE $${idx} OR stu.username ILIKE $${idx} OR c.course_code ILIKE $${idx} OR c.course_name ILIKE $${idx})`
      );
    }

    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const countRes = await query(
      `SELECT COUNT(*)::int AS total
       FROM khor_ror_requests kr
       JOIN course_enrollments ce ON ce.id = kr.enrollment_id
       JOIN courses c ON c.id = ce.course_id
       JOIN users stu ON stu.id = kr.student_id
       LEFT JOIN departments d ON d.id = stu.department_id
       ${whereSql}`,
      params
    );
    const total = countRes.rows[0].total;

    let paginationSql = '';
    const queryParams = [...params];
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = limit ? Math.min(100, Math.max(1, parseInt(limit, 10) || 10)) : null;
    if (limitNum) {
      const offset = (pageNum - 1) * limitNum;
      queryParams.push(limitNum, offset);
      paginationSql = `LIMIT $${queryParams.length - 1} OFFSET $${queryParams.length}`;
    }

    const result = await query(
      `SELECT
         kr.id, kr.request_code, kr.enrollment_id, kr.student_id, kr.teacher_id,
         ce.attendance_pct AS reported_attendance_pct, ce.absent_periods AS missed_periods, kr.teacher_remarks,
         kr.status, kr.approved_by, kr.approved_at, kr.academic_notes,
         kr.created_at, kr.updated_at,
         stu.username AS student_code, stu.full_name AS student_name,
         stu.class_group, stu.phone_number AS student_phone,
         stu.parent_name, stu.parent_phone,
         d.code AS department_code, d.name AS department_name,
         t.full_name AS teacher_name,
         app.full_name AS approver_name,
         c.course_code, c.course_name, c.credits, c.total_periods, c.min_attendance_pct, c.term,
         rp.id AS petition_id, rp.reason_category, rp.student_reason,
         rp.attachment_url, rp.attachment_name,
         rp.task_assigned, rp.task_due_date,
         rp.submission_url, rp.submission_name, rp.submitted_at,
         rp.teacher_evaluation, rp.evaluation_notes, rp.completed_at
       FROM khor_ror_requests kr
       JOIN course_enrollments ce ON ce.id = kr.enrollment_id
       JOIN courses c ON c.id = ce.course_id
       JOIN users stu ON stu.id = kr.student_id
       LEFT JOIN departments d ON d.id = stu.department_id
       JOIN users t ON t.id = kr.teacher_id
       LEFT JOIN users app ON app.id = kr.approved_by
       LEFT JOIN remedial_petitions rp ON rp.khor_ror_id = kr.id
       ${whereSql}
       ORDER BY kr.created_at DESC
       ${paginationSql}`,
      queryParams
    );

    res.json({
      items: result.rows,
      total,
      page: limitNum ? pageNum : 1,
      limit: limitNum || total,
      totalPages: limitNum ? Math.max(1, Math.ceil(total / limitNum)) : 1,
    });
  } catch (err) {
    console.error('List khor-ror error:', err);
    res.status(500).json({ error: 'ไม่สามารถดึงรายการ ขร. ได้' });
  }
});

// POST /api/v1/khor-ror/propose [Teacher]
// Accepts single { enrollment_id, teacher_remarks } OR batch { proposals: [{ enrollment_id, teacher_remarks }] }
router.post('/propose', authenticate, requireRole('teacher'), async (req, res) => {
  try {
    const proposals = Array.isArray(req.body.proposals)
      ? req.body.proposals
      : [{ enrollment_id: req.body.enrollment_id, teacher_remarks: req.body.teacher_remarks }];

    if (!proposals.length || !proposals[0].enrollment_id) {
      return res.status(400).json({ error: 'กรุณาเลือกรายชื่อนักศึกษาอย่างน้อย 1 รายการ' });
    }

    const created = [];
    const skipped = [];

    for (const item of proposals) {
      const enrRes = await query(
        `SELECT ce.*, c.min_attendance_pct, c.term, c.course_code, c.course_name,
                stu.full_name AS student_name
         FROM course_enrollments ce
         JOIN courses c ON c.id = ce.course_id
         JOIN users stu ON stu.id = ce.student_id
         WHERE ce.id = $1 AND ce.teacher_id = $2`,
        [item.enrollment_id, req.user.id]
      );

      if (enrRes.rows.length === 0) {
        skipped.push({ enrollment_id: item.enrollment_id, reason: 'ไม่พบข้อมูลการลงทะเบียนหรือไม่มีสิทธิ์' });
        continue;
      }

      const enr = enrRes.rows[0];
      if (Number(enr.attendance_pct) >= Number(enr.min_attendance_pct)) {
        skipped.push({
          enrollment_id: item.enrollment_id,
          reason: `${enr.student_name} มีเวลาเรียน ${enr.attendance_pct}% ผ่านเกณฑ์ขั้นต่ำ ${enr.min_attendance_pct}%`,
        });
        continue;
      }

      const dupRes = await query(
        `SELECT id FROM khor_ror_requests
         WHERE enrollment_id = $1 AND status != 'rejected'`,
        [enr.id]
      );
      if (dupRes.rows.length > 0) {
        skipped.push({ enrollment_id: enr.id, reason: `${enr.student_name} มีรายการ ขร. ในระบบอยู่แล้ว` });
        continue;
      }

      const requestCode = await generateRequestCode(enr.term);
      const ins = await query(
        `INSERT INTO khor_ror_requests (
           request_code, enrollment_id, student_id, teacher_id,
           reported_attendance_pct, missed_periods, teacher_remarks, status
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending_academic')
         RETURNING *`,
        [
          requestCode,
          enr.id,
          enr.student_id,
          req.user.id,
          enr.attendance_pct,
          enr.absent_periods,
          item.teacher_remarks || 'ขาดเรียนเกินเกณฑ์ที่กำหนด (เวลาเรียนไม่ถึง 80%)',
        ]
      );

      created.push(ins.rows[0]);

      await logAudit({
        actorId: req.user.id,
        action: 'KHOR_ROR_PROPOSED',
        entityType: 'khor_ror_request',
        entityId: ins.rows[0].id,
        details: { request_code: requestCode, course_code: enr.course_code },
        ipAddress: req.ip,
      });
    }

    // Notify all academic approvers if any created
    if (created.length > 0) {
      const academics = await query(`SELECT id FROM users WHERE role = 'academic'`);
      for (const ac of academics.rows) {
        await createNotification({
          userId: ac.id,
          title: `มีรายการเสนอติด ขร. ใหม่ ${created.length} รายการ`,
          message: `${req.user.full_name} ส่งเรื่องเสนอรายชื่อนักเรียนติด ขร. จำนวน ${created.length} คน รอฝ่ายวิชาการตรวจสอบ`,
          type: 'warning',
          relatedKhorRorId: created[0].id,
        });
      }
    }

    res.status(201).json({
      message: `ส่งเสนอรายชื่อติด ขร. สำเร็จ ${created.length} รายการ`,
      created,
      skipped,
    });
  } catch (err) {
    console.error('Propose error:', err);
    res.status(500).json({ error: 'เกิดข้อผิดพลาดในการส่งเสนอติด ขร.' });
  }
});

// GET /api/v1/khor-ror/:id
router.get('/:id', authenticate, async (req, res) => {
  try {
    const result = await query(
      `SELECT
         kr.*,
         ce.attendance_pct AS reported_attendance_pct,
         ce.absent_periods AS missed_periods,
         stu.username AS student_code, stu.full_name AS student_name, stu.class_group,
         stu.advisor_id, stu.phone_number AS student_phone,
         d.code AS department_code, d.name AS department_name,
         t.full_name AS teacher_name,
         app.full_name AS approver_name,
         c.course_code, c.course_name, c.credits, c.total_periods, c.min_attendance_pct, c.term,
         ce.attended_periods, ce.excused_periods, ce.absent_periods, ce.attendance_pct,
         rp.id AS petition_id, rp.reason_category, rp.student_reason,
         rp.attachment_url, rp.attachment_name,
         rp.task_assigned, rp.task_due_date,
         rp.submission_url, rp.submission_name, rp.submitted_at,
         rp.teacher_evaluation, rp.evaluation_notes, rp.completed_at
       FROM khor_ror_requests kr
       JOIN course_enrollments ce ON ce.id = kr.enrollment_id
       JOIN courses c ON c.id = ce.course_id
       JOIN users stu ON stu.id = kr.student_id
       LEFT JOIN departments d ON d.id = stu.department_id
       JOIN users t ON t.id = kr.teacher_id
       LEFT JOIN users app ON app.id = kr.approved_by
       LEFT JOIN remedial_petitions rp ON rp.khor_ror_id = kr.id
       WHERE kr.id = $1`,
      [req.params.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'ไม่พบรายการ ขร. ที่ระบุ' });
    }

    const record = result.rows[0];
    // Object-level RBAC check (IDOR protection)
    if (
      (req.user.role === 'student' && record.student_id !== req.user.id) ||
      (req.user.role === 'teacher' && record.teacher_id !== req.user.id) ||
      (req.user.role === 'advisor' && record.advisor_id !== req.user.id)
    ) {
      return res.status(403).json({ error: 'คุณไม่มีสิทธิ์เข้าถึงข้อมูลรายการนี้' });
    }

    const audits = await query(
      `SELECT a.action, a.details, a.created_at, u.full_name AS actor_name, u.role AS actor_role
       FROM audit_logs a
       LEFT JOIN users u ON u.id = a.actor_id
       WHERE a.entity_id = $1
       ORDER BY a.created_at DESC`,
      [record.id]
    );

    res.json({ item: record, audit_trail: audits.rows });
  } catch (err) {
    console.error('Get khor-ror detail error:', err);
    res.status(500).json({ error: 'ไม่สามารถดึงรายละเอียดรายการ ขร. ได้' });
  }
});

// PATCH /api/v1/khor-ror/:id/academic-review [Academic]
router.patch('/:id/academic-review', authenticate, requireRole('academic'), async (req, res) => {
  try {
    const { decision, academic_notes } = req.body || {};
    if (!['approved', 'rejected'].includes(decision)) {
      return res.status(400).json({ error: 'กรุณาระบุผลการพิจารณาเป็น approved หรือ rejected' });
    }

    const existing = await query(
      `SELECT kr.*, ce.attendance_pct AS reported_attendance_pct,
              stu.advisor_id, stu.full_name AS student_name, c.course_code, c.course_name
       FROM khor_ror_requests kr
       JOIN users stu ON stu.id = kr.student_id
       JOIN course_enrollments ce ON ce.id = kr.enrollment_id
       JOIN courses c ON c.id = ce.course_id
       WHERE kr.id = $1`,
      [req.params.id]
    );
    if (existing.rows.length === 0) {
      return res.status(404).json({ error: 'ไม่พบรายการ ขร.' });
    }

    const kr = existing.rows[0];
    if (kr.status !== 'pending_academic') {
      return res.status(400).json({ error: 'รายการนี้ไม่ได้อยู่ในสถานะรอฝ่ายวิชาการตรวจสอบ' });
    }

    const updated = await query(
      `UPDATE khor_ror_requests
       SET status = $1, approved_by = $2, approved_at = NOW(),
           academic_notes = $3, updated_at = NOW()
       WHERE id = $4
       RETURNING *`,
      [decision, req.user.id, academic_notes || null, kr.id]
    );

    // Notification Engine
    if (decision === 'approved') {
      await createNotification({
        userId: kr.student_id,
        title: `ประกาศติด ขร. อย่างเป็นทางการ: ${kr.course_code} ${kr.course_name}`,
        message: `ฝ่ายวิชาการอนุมัติสถานะติด ขร. (เวลาเรียน ${kr.reported_attendance_pct}%) กรุณายื่นคำร้องขอแก้ ขร. ออนไลน์พร้อมแนบหลักฐานภายใน 15 วันทำการ`,
        type: 'danger',
        relatedKhorRorId: kr.id,
      });
      if (kr.advisor_id) {
        await createNotification({
          userId: kr.advisor_id,
          title: `แจ้งเตือนนักศึกษาในที่ปรึกษาติด ขร. (${kr.student_name})`,
          message: `${kr.student_name} ติด ขร. อย่างเป็นทางการในรายวิชา ${kr.course_code} ${kr.course_name} โปรดติดตามและให้คำปรึกษา`,
          type: 'warning',
          relatedKhorRorId: kr.id,
        });
      }
    } else {
      await createNotification({
        userId: kr.teacher_id,
        title: `ฝ่ายวิชาการส่งกลับรายการเสนอ ขร. (${kr.request_code})`,
        message: `รายการของ ${kr.student_name} วิชา ${kr.course_code} ถูกส่งกลับแก้ไข: ${academic_notes || 'หลักฐานไม่ครบถ้วน'}`,
        type: 'info',
        relatedKhorRorId: kr.id,
      });
    }

    await logAudit({
      actorId: req.user.id,
      action: decision === 'approved' ? 'ACADEMIC_APPROVED_KR' : 'ACADEMIC_REJECTED_KR',
      entityType: 'khor_ror_request',
      entityId: kr.id,
      details: { decision, academic_notes },
      ipAddress: req.ip,
    });

    res.json({
      message: decision === 'approved'
        ? 'อนุมัติติด ขร. เป็นทางการ และส่งแจ้งเตือนถึงนักเรียนและครูที่ปรึกษาแล้ว'
        : 'ปฏิเสธ/ส่งกลับรายการเสนอ ขร. เรียบร้อยแล้ว',
      item: updated.rows[0],
    });
  } catch (err) {
    console.error('academic-review error:', err);
    res.status(500).json({ error: 'เกิดข้อผิดพลาดในการบันทึกผลพิจารณา' });
  }
});

// POST /api/v1/khor-ror/:id/petition [Student]
router.post(
  '/:id/petition',
  authenticate,
  requireRole('student'),
  upload.single('attachment'),
  async (req, res) => {
    try {
      const { student_reason, reason_category } = req.body || {};
      if (!student_reason || !student_reason.trim()) {
        return res.status(400).json({ error: 'กรุณาระบุเหตุผลความจำเป็นในการขาดเรียน' });
      }

      const krRes = await query(
        `SELECT kr.*, c.course_code, c.course_name
         FROM khor_ror_requests kr
         JOIN course_enrollments ce ON ce.id = kr.enrollment_id
         JOIN courses c ON c.id = ce.course_id
         WHERE kr.id = $1 AND kr.student_id = $2`,
        [req.params.id, req.user.id]
      );

      if (krRes.rows.length === 0) {
        return res.status(404).json({ error: 'ไม่พบรายการ ขร. ของคุณ' });
      }

      const kr = krRes.rows[0];
      if (kr.status !== 'approved') {
        return res.status(400).json({ error: 'สามารถยื่นคำร้องได้เฉพาะรายวิชาที่ติด ขร. เป็นทางการแล้วเท่านั้น' });
      }

      const attachmentUrl = req.file ? `/api/v1/files/${req.file.filename}` : null;
      const attachmentName = req.file ? req.file.originalname : null;

      const petRes = await query(
        `INSERT INTO remedial_petitions (
           khor_ror_id, reason_category, student_reason, attachment_url, attachment_name
         ) VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (khor_ror_id) DO UPDATE SET
           reason_category = EXCLUDED.reason_category,
           student_reason = EXCLUDED.student_reason,
           attachment_url = COALESCE(EXCLUDED.attachment_url, remedial_petitions.attachment_url),
           attachment_name = COALESCE(EXCLUDED.attachment_name, remedial_petitions.attachment_name),
           updated_at = NOW()
         RETURNING *`,
        [kr.id, reason_category || 'medical', student_reason.trim(), attachmentUrl, attachmentName]
      );

      await query(
        `UPDATE khor_ror_requests SET status = 'remedial_in_progress', updated_at = NOW() WHERE id = $1`,
        [kr.id]
      );

      await createNotification({
        userId: kr.teacher_id,
        title: `นักศึกษายื่นคำร้องขอแก้ ขร. (${kr.course_code})`,
        message: `${req.user.full_name} ยื่นคำร้องขอแก้ ขร. ในรายวิชา ${kr.course_code} ${kr.course_name} กรุณาตรวจสอบและมอบหมายงานชดเชย`,
        type: 'info',
        relatedKhorRorId: kr.id,
      });

      await logAudit({
        actorId: req.user.id,
        action: 'STUDENT_SUBMITTED_PETITION',
        entityType: 'khor_ror_request',
        entityId: kr.id,
        details: { reason_category, has_file: Boolean(req.file) },
        ipAddress: req.ip,
      });

      res.status(201).json({
        message: 'ยื่นคำร้องขอแก้ ขร. เรียบร้อยแล้ว ระบบแจ้งเตือนไปยังอาจารย์ผู้สอนแล้ว',
        petition: petRes.rows[0],
      });
    } catch (err) {
      console.error('petition error:', err);
      res.status(500).json({ error: err.message || 'ไม่สามารถยื่นคำร้องได้' });
    }
  }
);

// PATCH /api/v1/khor-ror/:id/assign-task [Teacher]
router.patch('/:id/assign-task', authenticate, requireRole('teacher'), async (req, res) => {
  try {
    const { task_assigned, task_due_date } = req.body || {};
    if (!task_assigned || !task_assigned.trim()) {
      return res.status(400).json({ error: 'กรุณาระบุภาระงานหรือเงื่อนไขการแก้ ขร.' });
    }

    const krRes = await query(
      `SELECT kr.*, c.course_code, c.course_name
       FROM khor_ror_requests kr
       JOIN course_enrollments ce ON ce.id = kr.enrollment_id
       JOIN courses c ON c.id = ce.course_id
       WHERE kr.id = $1 AND kr.teacher_id = $2`,
      [req.params.id, req.user.id]
    );
    if (krRes.rows.length === 0) {
      return res.status(404).json({ error: 'ไม่พบรายการ ขร. ในรายวิชาที่คุณสอน' });
    }

    const kr = krRes.rows[0];
    const petRes = await query(
      `UPDATE remedial_petitions
       SET task_assigned = $1, task_due_date = $2, updated_at = NOW()
       WHERE khor_ror_id = $3
       RETURNING *`,
      [task_assigned.trim(), task_due_date || null, kr.id]
    );

    if (petRes.rows.length === 0) {
      return res.status(400).json({ error: 'นักศึกษายังไม่ได้ยื่นคำร้องขอแก้ ขร.' });
    }

    await createNotification({
      userId: kr.student_id,
      title: `อาจารย์มอบหมายงานแก้ ขร. วิชา ${kr.course_code}`,
      message: `${req.user.full_name} มอบหมายงาน: ${task_assigned.trim()}`,
      type: 'warning',
      relatedKhorRorId: kr.id,
    });

    await logAudit({
      actorId: req.user.id,
      action: 'TEACHER_ASSIGNED_TASK',
      entityType: 'khor_ror_request',
      entityId: kr.id,
      details: { task_assigned, task_due_date },
      ipAddress: req.ip,
    });

    res.json({ message: 'มอบหมายงานแก้ ขร. เรียบร้อยแล้ว', petition: petRes.rows[0] });
  } catch (err) {
    console.error('assign-task error:', err);
    res.status(500).json({ error: 'ไม่สามารถมอบหมายงานได้' });
  }
});

// POST /api/v1/khor-ror/:id/submit-work [Student]
router.post(
  '/:id/submit-work',
  authenticate,
  requireRole('student'),
  upload.single('work_file'),
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'กรุณาแนบไฟล์ผลงานแก้ ขร.' });
      }

      const krRes = await query(
        `SELECT kr.*, c.course_code
         FROM khor_ror_requests kr
         JOIN course_enrollments ce ON ce.id = kr.enrollment_id
         JOIN courses c ON c.id = ce.course_id
         WHERE kr.id = $1 AND kr.student_id = $2`,
        [req.params.id, req.user.id]
      );
      if (krRes.rows.length === 0) {
        return res.status(404).json({ error: 'ไม่พบรายการ ขร. ของคุณ' });
      }

      const kr = krRes.rows[0];
      const submissionUrl = `/api/v1/files/${req.file.filename}`;
      const petRes = await query(
        `UPDATE remedial_petitions
         SET submission_url = $1, submission_name = $2, submitted_at = NOW(),
             teacher_evaluation = 'in_progress', updated_at = NOW()
         WHERE khor_ror_id = $3
         RETURNING *`,
        [submissionUrl, req.file.originalname, kr.id]
      );

      await createNotification({
        userId: kr.teacher_id,
        title: `นักศึกษาส่งงานแก้ ขร. แล้ว (${kr.course_code})`,
        message: `${req.user.full_name} อัปโหลดไฟล์งาน "${req.file.originalname}" กรุณาตรวจสอบและประเมินผล`,
        type: 'info',
        relatedKhorRorId: kr.id,
      });

      await logAudit({
        actorId: req.user.id,
        action: 'STUDENT_SUBMITTED_WORK',
        entityType: 'khor_ror_request',
        entityId: kr.id,
        details: { filename: req.file.originalname },
        ipAddress: req.ip,
      });

      res.json({ message: 'ส่งงานชดเชยเรียบร้อยแล้ว รออาจารย์ผู้สอนตรวจประเมิน', petition: petRes.rows[0] });
    } catch (err) {
      console.error('submit-work error:', err);
      res.status(500).json({ error: err.message || 'ไม่สามารถอัปโหลดงานได้' });
    }
  }
);

// PATCH /api/v1/khor-ror/:id/evaluate [Teacher]
router.patch('/:id/evaluate', authenticate, requireRole('teacher'), async (req, res) => {
  try {
    const { teacher_evaluation, evaluation_notes } = req.body || {};
    if (!['passed', 'failed'].includes(teacher_evaluation)) {
      return res.status(400).json({ error: 'กรุณาระบุผลการประเมินเป็น passed หรือ failed' });
    }

    const krRes = await query(
      `SELECT kr.*, stu.full_name AS student_name, c.course_code, c.course_name
       FROM khor_ror_requests kr
       JOIN users stu ON stu.id = kr.student_id
       JOIN course_enrollments ce ON ce.id = kr.enrollment_id
       JOIN courses c ON c.id = ce.course_id
       WHERE kr.id = $1 AND kr.teacher_id = $2`,
      [req.params.id, req.user.id]
    );
    if (krRes.rows.length === 0) {
      return res.status(404).json({ error: 'ไม่พบรายการ ขร. ในรายวิชาที่คุณสอน' });
    }

    const kr = krRes.rows[0];
    const petRes = await query(
      `UPDATE remedial_petitions
       SET teacher_evaluation = $1, evaluation_notes = $2,
           completed_at = CASE WHEN $1 = 'passed' THEN NOW() ELSE NULL END,
           updated_at = NOW()
       WHERE khor_ror_id = $3
       RETURNING *`,
      [teacher_evaluation, evaluation_notes || null, kr.id]
    );

    if (petRes.rows.length === 0) {
      return res.status(400).json({ error: 'ยังไม่มีคำร้องขอแก้ ขร. สำหรับรายการนี้' });
    }

    if (teacher_evaluation === 'passed') {
      await createNotification({
        userId: kr.student_id,
        title: `ผ่านการประเมินงานแก้ ขร. (${kr.course_code})`,
        message: `${req.user.full_name} ประเมินงานแก้ ขร. ผ่านเกณฑ์แล้ว อยู่ระหว่างรอฝ่ายวิชาการปลดสถานะ ขร. ในทะเบียนกลาง`,
        type: 'success',
        relatedKhorRorId: kr.id,
      });
      const academics = await query(`SELECT id FROM users WHERE role = 'academic'`);
      for (const ac of academics.rows) {
        await createNotification({
          userId: ac.id,
          title: `รอปลดสถานะ ขร. (${kr.request_code})`,
          message: `${kr.student_name} ผ่านการแก้ ขร. วิชา ${kr.course_code} จากอาจารย์ผู้สอนแล้ว รอฝ่ายวิชาการอนุมัติปลด ขร.`,
          type: 'info',
          relatedKhorRorId: kr.id,
        });
      }
    } else {
      await createNotification({
        userId: kr.student_id,
        title: `ส่งกลับแก้ไขงานแก้ ขร. (${kr.course_code})`,
        message: `${req.user.full_name} แจ้งให้ปรับปรุงงานแก้ ขร.: ${evaluation_notes || 'กรุณาติดต่ออาจารย์ผู้สอน'}`,
        type: 'warning',
        relatedKhorRorId: kr.id,
      });
    }

    await logAudit({
      actorId: req.user.id,
      action: 'TEACHER_EVALUATED_REMEDIAL',
      entityType: 'khor_ror_request',
      entityId: kr.id,
      details: { teacher_evaluation, evaluation_notes },
      ipAddress: req.ip,
    });

    res.json({
      message: teacher_evaluation === 'passed'
        ? 'บันทึกผลผ่านเกณฑ์แล้ว ส่งต่อฝ่ายวิชาการเพื่อปลดสถานะ ขร.'
        : 'บันทึกผลส่งกลับแก้ไขและแจ้งเตือนนักศึกษาแล้ว',
      petition: petRes.rows[0],
    });
  } catch (err) {
    console.error('evaluate error:', err);
    res.status(500).json({ error: 'ไม่สามารถบันทึกผลการประเมินได้' });
  }
});

// PATCH /api/v1/khor-ror/:id/finalize [Academic]
router.patch('/:id/finalize', authenticate, requireRole('academic'), async (req, res) => {
  try {
    const { academic_notes } = req.body || {};
    const krRes = await query(
      `SELECT kr.*, stu.advisor_id, stu.full_name AS student_name, c.course_code, c.course_name,
              rp.teacher_evaluation
       FROM khor_ror_requests kr
       JOIN users stu ON stu.id = kr.student_id
       JOIN course_enrollments ce ON ce.id = kr.enrollment_id
       JOIN courses c ON c.id = ce.course_id
       LEFT JOIN remedial_petitions rp ON rp.khor_ror_id = kr.id
       WHERE kr.id = $1`,
      [req.params.id]
    );
    if (krRes.rows.length === 0) {
      return res.status(404).json({ error: 'ไม่พบรายการ ขร.' });
    }

    const kr = krRes.rows[0];
    if (kr.teacher_evaluation !== 'passed') {
      return res.status(400).json({ error: 'ไม่สามารถปลด ขร. ได้ เนื่องจากอาจารย์ผู้สอนยังไม่ได้ประเมินผล "ผ่าน"' });
    }

    const upd = await query(
      `UPDATE khor_ror_requests
       SET status = 'completed',
           academic_notes = COALESCE($1, academic_notes),
           updated_at = NOW()
       WHERE id = $2
       RETURNING *`,
      [academic_notes || 'อนุมัติปลด ขร. และคืนสิทธิ์สอบในระบบทะเบียนกลางเรียบร้อย', kr.id]
    );

    await createNotification({
      userId: kr.student_id,
      title: `ปลดสถานะ ขร. สำเร็จ! คืนสิทธิ์สอบวิชา ${kr.course_code}`,
      message: `ฝ่ายวิชาการอนุมัติปลด ขร. ในรายวิชา ${kr.course_code} ${kr.course_name} เรียบร้อยแล้ว คุณมีสิทธิ์เข้าสอบตามปกติ`,
      type: 'success',
      relatedKhorRorId: kr.id,
    });
    if (kr.advisor_id) {
      await createNotification({
        userId: kr.advisor_id,
        title: `ปลด ขร. สำเร็จ: ${kr.student_name} (${kr.course_code})`,
        message: `${kr.student_name} ได้รับการปลด ขร. และคืนสิทธิ์สอบเรียบร้อยแล้ว`,
        type: 'success',
        relatedKhorRorId: kr.id,
      });
    }

    await logAudit({
      actorId: req.user.id,
      action: 'ACADEMIC_FINALIZED_CLEARANCE',
      entityType: 'khor_ror_request',
      entityId: kr.id,
      details: { academic_notes },
      ipAddress: req.ip,
    });

    res.json({ message: 'ปลดสถานะ ขร. และคืนสิทธิ์สอบในระบบทะเบียนกลางเรียบร้อยแล้ว', item: upd.rows[0] });
  } catch (err) {
    console.error('finalize error:', err);
    res.status(500).json({ error: 'ไม่สามารถปลดสถานะ ขร. ได้' });
  }
});

module.exports = router;