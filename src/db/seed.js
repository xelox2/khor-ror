require('dotenv').config();
const bcrypt = require('bcryptjs');
const { pool } = require('./pool');

async function seedDatabase() {
  const existing = await pool.query('SELECT COUNT(*)::int AS cnt FROM users');
  if (existing.rows[0].cnt > 0) {
    console.log('[DB] Database already seeded. Skipping seed.');
    return;
  }

  console.log('[DB] Seeding initial institutional data...');
  const passwordHash = await bcrypt.hash('Pass@1234', 10);

  // 1. Departments
  const deptRes = await pool.query(`
    INSERT INTO departments (code, name) VALUES
      ('CPE', 'วิศวกรรมคอมพิวเตอร์'),
      ('IT', 'เทคโนโลยีสารสนเทศ'),
      ('EE', 'ช่างไฟฟ้ากำลัง'),
      ('ACC', 'การบัญชีและบริหารธุรกิจ')
    RETURNING id, code;
  `);
  const dept = Object.fromEntries(deptRes.rows.map((r) => [r.code, r.id]));

  // 2. Staff Users (Academic, Advisor, Teachers)
  const staffRes = await pool.query(`
    INSERT INTO users (username, password_hash, full_name, email, role, phone_number, department_id) VALUES
      ('academic01', $1, 'ดร. ภาวดี ศรีสุข', 'pawadee@institution.ac.th', 'academic', '02-123-4567', $2),
      ('advisor01', $1, 'อ. สุภาพร มณีรัตน์', 'supaporn@institution.ac.th', 'advisor', '081-234-5678', $3),
      ('teacher01', $1, 'อ. สมศักดิ์ กิติรัตน์', 'somsak@institution.ac.th', 'teacher', '089-111-2233', $2),
      ('teacher02', $1, 'ผศ. ปทุมวดี จันทร์เพ็ญ', 'patumwadee@institution.ac.th', 'teacher', '089-222-3344', $3)
    RETURNING id, username;
  `, [passwordHash, dept.CPE, dept.IT]);
  const staff = Object.fromEntries(staffRes.rows.map((r) => [r.username, r.id]));

  // 3. Students
  const studentRes = await pool.query(`
    INSERT INTO users (
      username, password_hash, full_name, email, role,
      phone_number, parent_name, parent_phone, class_group, advisor_id, department_id
    ) VALUES
      ('65301020042', $1, 'นายณัฐวุฒิ สิทธิชัย', 'nattawut@student.ac.th', 'student',
       '089-445-1234', 'นายสมชาย สิทธิชัย (บิดา)', '081-998-7766', 'ปวส.2/1', $2, $3),
      ('65309010024', $1, 'นายชานนท์ วงศ์เจริญ', 'chanon@student.ac.th', 'student',
       '082-334-9090', 'นายวิชัย วงศ์เจริญ (บิดา)', '081-332-1111', 'ปวส.2/1', $2, $3),
      ('66209010041', $1, 'นางสาวนภัสสร รักษ์ดี', 'napatsorn@student.ac.th', 'student',
       '094-112-3345', 'นางวิไล รักษ์ดี (มารดา)', '089-223-9988', 'ปวช.2/1', $2, $4),
      ('65309020015', $1, 'นายกิตติคุณ ธนะภูมิ', 'kittikhun@student.ac.th', 'student',
       '080-112-9988', 'นายชาญ ธนะภูมิ (บิดา)', '087-009-8877', 'ปวส.2/2', $2, $5),
      ('65209040012', $1, 'นางสาววริศรา นามดวง', 'warisara@student.ac.th', 'student',
       '086-778-9900', 'นางสุดา นามดวง (มารดา)', '084-555-4321', 'ปวช.3/1', $2, $6),
      ('66209010030', $1, 'นางสาวกานดา วิไลศิลป์', 'kanda@student.ac.th', 'student',
       '081-456-7890', 'นางเพ็ญ วิไลศิลป์ (มารดา)', '082-998-0011', 'ปวส.2/1', $2, $4)
    RETURNING id, username;
  `, [passwordHash, staff.advisor01, dept.CPE, dept.IT, dept.EE, dept.ACC]);
  const stu = Object.fromEntries(studentRes.rows.map((r) => [r.username, r.id]));

  // 4. Courses
  const courseRes = await pool.query(`
    INSERT INTO courses (course_code, course_name, credits, total_periods, min_attendance_pct, term, department_id) VALUES
      ('ว30101', 'วิทยาการคำนวณ', 3.0, 40, 80, '2/2567', $1),
      ('IT204', 'ระบบจัดการฐานข้อมูล', 3.0, 40, 80, '2/2567', $2),
      ('EN201', 'ภาษาอังกฤษเพื่อการสื่อสาร', 2.0, 40, 80, '2/2567', $2),
      ('EE302', 'การควบคุมมอเตอร์ไฟฟ้า', 3.0, 40, 80, '2/2567', $3),
      ('AC201', 'การบัญชีต้นทุน 1', 3.0, 40, 80, '2/2567', $4)
    RETURNING id, course_code;
  `, [dept.CPE, dept.IT, dept.EE, dept.ACC]);
  const crs = Object.fromEntries(courseRes.rows.map((r) => [r.course_code, r.id]));

  // 5. Course Enrollments
  const enrollRes = await pool.query(`
    INSERT INTO course_enrollments (
      course_id, student_id, teacher_id, attended_periods, excused_periods, absent_periods, attendance_pct
    ) VALUES
      -- Nattawut: ว30101 (72.5% - approved ขร.), EN201 (70.0% - remedial in progress), IT204 (92.5% - normal)
      ($1, $6, $12, 27, 2, 11, 72.50),
      ($3, $6, $13, 26, 2, 12, 70.00),
      ($2, $6, $12, 35, 2, 3, 92.50),
      -- Chanon: ว30101 (65.0% - pending academic)
      ($1, $7, $12, 24, 2, 14, 65.00),
      -- Napatsorn: IT204 (72.5% - pending academic)
      ($2, $8, $13, 27, 2, 11, 72.50),
      -- Kittikhun: EE302 (55.0% - not yet proposed, teacher can propose!)
      ($4, $9, $12, 22, 0, 18, 55.00),
      -- Warisara: AC201 (77.5% - completed/cleared)
      ($5, $10, $13, 30, 1, 9, 77.50),
      -- Kanda: ว30101 (95.0% - normal)
      ($1, $11, $12, 38, 0, 2, 95.00),
      -- Chanon: IT204 (82.5% - warning zone)
      ($2, $7, $12, 31, 2, 7, 82.50)
    RETURNING id, course_id, student_id;
  `, [
    crs['ว30101'], crs['IT204'], crs['EN201'], crs['EE302'], crs['AC201'],
    stu['65301020042'], stu['65309010024'], stu['66209010041'],
    stu['65309020015'], stu['65209040012'], stu['66209010030'],
    staff.teacher01, staff.teacher02
  ]);

  const eNattawutW30101 = enrollRes.rows[0].id;
  const eNattawutEN201 = enrollRes.rows[1].id;
  const eChanonW30101 = enrollRes.rows[3].id;
  const eNapatsornIT204 = enrollRes.rows[4].id;
  const eWarisaraAC201 = enrollRes.rows[6].id;

  // 6. Khor-Ror Requests across different lifecycle stages
  const krRes = await pool.query(`
    INSERT INTO khor_ror_requests (
      request_code, enrollment_id, student_id, teacher_id,
      reported_attendance_pct, missed_periods, teacher_remarks,
      status, approved_by, approved_at, academic_notes
    ) VALUES
      ('KR-2567-001', $1, $6, $10, 72.50, 11, 'ขาดเรียนเกิน 20% โดยไม่ยื่นใบล่วงหน้า', 'approved', $12, NOW() - INTERVAL '3 days', 'ตรวจสอบสถิติเวลาเรียนถูกต้อง อนุมัติติด ขร. และแจ้งนักเรียนยื่นคำร้องแก้ไข'),
      ('KR-2567-002', $2, $6, $11, 70.00, 12, 'ขาดเรียนสะสม 12 คาบ ไม่ครบเกณฑ์ 80%', 'remedial_in_progress', $12, NOW() - INTERVAL '5 days', 'อนุมัติติด ขร. นักเรียนยื่นคำร้องแล้ว'),
      ('KR-2567-003', $3, $7, $10, 65.00, 14, 'ขาดเรียนต่อเนื่อง 3 สัปดาห์ ไม่ส่งโครงงานประจำบท', 'pending_academic', NULL, NULL, NULL),
      ('KR-2567-004', $4, $8, $11, 72.50, 11, 'ตัวแทนสถาบันแข่งขันทักษะวิชาชีพ แต่ยังไม่ได้แนบหนังสือรับรอง', 'pending_academic', NULL, NULL, NULL),
      ('KR-2567-005', $5, $9, $11, 77.50, 9, 'ขาดเกิน 1 คาบ มีใบรับรองแพทย์และส่งงานชดเชยครบถ้วน', 'completed', $12, NOW() - INTERVAL '7 days', 'อนุมัติปลด ขร. คืนสิทธิ์สอบเรียบร้อย')
    RETURNING id, request_code;
  `, [
    eNattawutW30101, eNattawutEN201, eChanonW30101, eNapatsornIT204, eWarisaraAC201,
    stu['65301020042'], stu['65309010024'], stu['66209010041'], stu['65209040012'],
    staff.teacher01, staff.teacher02, staff.academic01
  ]);
  const kr = Object.fromEntries(krRes.rows.map((r) => [r.request_code, r.id]));

  // 7. Remedial Petitions
  await pool.query(`
    INSERT INTO remedial_petitions (
      khor_ror_id, reason_category, student_reason, task_assigned, task_due_date,
      teacher_evaluation, evaluation_notes, completed_at
    ) VALUES
      ($1, 'medical', 'เข้ารับการรักษาอาการไข้เลือดออกและพักฟื้นตามแพทย์สั่ง ระหว่างวันที่ 12-24 ม.ค. 2568',
       'จัดทำบันทึกสรุปบทสนทนาภาษาอังกฤษ 5 หัวข้อ พร้อมแบบฝึกหัดท้ายบท', CURRENT_DATE + INTERVAL '7 days',
       'in_progress', NULL, NULL),
      ($2, 'medical', 'ลาป่วยรักษาตัวมีใบรับรองแพทย์ และส่งแบบฝึกหัดบัญชีต้นทุนครบทุกบท',
       'ทำแบบฝึกหัดทบทวนงบต้นทุนการผลิต 3 ชุด', CURRENT_DATE - INTERVAL '2 days',
       'passed', 'ส่งงานครบถ้วน ถูกต้องตามเกณฑ์ สมควรคืนสิทธิ์สอบ', NOW() - INTERVAL '1 day');
  `, [kr['KR-2567-002'], kr['KR-2567-005']]);

  // 8. Notifications
  await pool.query(`
    INSERT INTO notifications (user_id, title, message, type, related_khor_ror_id) VALUES
      ($1, 'แจ้งเตือนติด ขร. วิชา ว30101 วิทยาการคำนวณ', 'ฝ่ายวิชาการอนุมัติสถานะ ขร. อย่างเป็นทางการ (เวลาเรียน 72.5%) โปรดยื่นคำร้องขอแก้ ขร. ภายใน 15 วันทำการ', 'danger', $4),
      ($1, 'อาจารย์มอบหมายงานแก้ ขร. วิชา EN201', 'ผศ. ปทุมวดี มอบหมายงาน: จัดทำบันทึกสรุปบทสนทนาภาษาอังกฤษ 5 หัวข้อ', 'warning', $5),
      ($2, 'แจ้งเตือนนักศึกษาในที่ปรึกษาติด ขร.', 'นายณัฐวุฒิ สิทธิชัย (65301020042) ติด ขร. วิชา ว30101 อย่างเป็นทางการ โปรดติดตามและให้คำปรึกษา', 'warning', $4),
      ($3, 'มีคำร้องเสนอติด ขร. รอตรวจสอบ 2 รายการ', 'มีรายการเสนอติด ขร. ใหม่ (KR-2567-003, KR-2567-004) รอฝ่ายวิชาการพิจารณา', 'info', NULL);
  `, [stu['65301020042'], staff.advisor01, staff.academic01, kr['KR-2567-001'], kr['KR-2567-002']]);

  // 9. Counseling Logs
  await pool.query(`
    INSERT INTO counseling_logs (advisor_id, student_id, channel, outcome, notes, next_followup_date) VALUES
      ($1, $2, 'call', 'medical_reason', 'โทรแจ้งผู้ปกครองเรื่องเวลาเรียนขาดเกิน 20% บิดารับทราบและจะนำใบรับรองแพทย์มายื่นประกอบคำร้องแก้ ขร.', CURRENT_DATE + INTERVAL '5 days'),
      ($1, $3, 'in_person', 'understood', 'เรียกพบที่ห้องที่ปรึกษา กำชับเรื่องการเข้าเรียนตรงเวลาและเร่งส่งงานค้างอาจารย์ผู้สอน', CURRENT_DATE + INTERVAL '3 days');
  `, [staff.advisor01, stu['65301020042'], stu['65309010024']]);

  console.log('[DB] Seed completed successfully.');
}

if (require.main === module) {
  seedDatabase()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[DB] Seed failed:', err);
      process.exit(1);
    });
}

module.exports = { seedDatabase };
