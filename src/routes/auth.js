const express = require('express');
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const { query } = require('../db/pool');
const { authenticate, JWT_SECRET } = require('../middleware/auth');
const { upload, uploadDir } = require('../middleware/upload');
const { logAudit } = require('../services/notificationService');

const router = express.Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'พยายามเข้าสู่ระบบบ่อยเกินไป กรุณารอ 15 นาทีแล้วลองใหม่' },
});

// POST /api/v1/auth/login
router.post('/login', loginLimiter, async (req, res) => {
  try {
    const { username, password } = req.body || {};
    if (!username || !password) {
      return res.status(400).json({ error: 'กรุณากรอกรหัสประจำตัวและรหัสผ่าน' });
    }

    const result = await query(
      `SELECT u.*, d.code AS department_code, d.name AS department_name,
              adv.full_name AS advisor_name
       FROM users u
       LEFT JOIN departments d ON d.id = u.department_id
       LEFT JOIN users adv ON adv.id = u.advisor_id
       WHERE u.username = $1`,
      [String(username).trim()]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'รหัสประจำตัวหรือรหัสผ่านไม่ถูกต้อง' });
    }

    const user = result.rows[0];
    const valid = await bcrypt.compare(String(password), user.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'รหัสประจำตัวหรือรหัสผ่านไม่ถูกต้อง' });
    }

    const expiresIn = process.env.JWT_EXPIRES_IN || '8h';
    const token = jwt.sign(
      { sub: user.id, role: user.role, username: user.username },
      JWT_SECRET,
      { expiresIn }
    );

    const isProd = process.env.NODE_ENV === 'production';
    res.cookie('kr_token', token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isProd,
      maxAge: 8 * 60 * 60 * 1000,
    });

    await logAudit({
      actorId: user.id,
      action: 'AUTH_LOGIN',
      entityType: 'user',
      entityId: user.id,
      details: { role: user.role },
      ipAddress: req.ip,
    });

    res.json({
      message: 'เข้าสู่ระบบสำเร็จ',
      token,
      user: {
        id: user.id,
        username: user.username,
        full_name: user.full_name,
        email: user.email,
        role: user.role,
        phone_number: user.phone_number,
        class_group: user.class_group,
        avatar_url: user.avatar_url || null,
        department_id: user.department_id,
        department_code: user.department_code,
        department_name: user.department_name,
        advisor_name: user.advisor_name,
      },
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'เกิดข้อผิดพลาดภายในระบบ' });
  }
});

// POST /api/v1/auth/logout
router.post('/logout', (_req, res) => {
  res.clearCookie('kr_token', { httpOnly: true, sameSite: 'lax' });
  res.json({ message: 'ออกจากระบบเรียบร้อยแล้ว' });
});

// GET /api/v1/auth/me
router.get('/me', authenticate, async (req, res) => {
  try {
    const unreadRes = await query(
      'SELECT COUNT(*)::int AS unread FROM notifications WHERE user_id = $1 AND is_read = FALSE',
      [req.user.id]
    );
    res.json({
      user: req.user,
      unread_notifications: unreadRes.rows[0].unread,
      term: process.env.APP_TERM || '2/2567',
    });
  } catch (err) {
    res.status(500).json({ error: 'ไม่สามารถดึงข้อมูลผู้ใช้ได้' });
  }
});

// GET /api/v1/auth/avatar/:filename — แสดงรูปโปรไฟล์ผู้ใช้
router.get('/avatar/:filename', (req, res) => {
  const safeName = path.basename(req.params.filename);
  const fullPath = path.join(uploadDir, safeName);
  if (!fs.existsSync(fullPath)) {
    return res.status(404).end();
  }
  res.sendFile(fullPath);
});

// PATCH /api/v1/auth/profile — แก้ไขข้อมูลส่วนตัว รูปโปรไฟล์ และรหัสผ่าน
router.patch('/profile', authenticate, upload.single('avatar'), async (req, res) => {
  try {
    const {
      full_name, email, phone_number,
      parent_name, parent_phone,
      current_password, new_password,
    } = req.body || {};

    if (!full_name || !String(full_name).trim()) {
      if (req.file && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
      return res.status(400).json({ error: 'กรุณากรอกชื่อ-นามสกุล' });
    }

    await query('ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT').catch(() => {});

    let newAvatarUrl = null;
    if (req.file) {
      const ext = path.extname(req.file.originalname).toLowerCase();
      if (!['.png', '.jpg', '.jpeg'].includes(ext)) {
        fs.unlinkSync(req.file.path);
        return res.status(400).json({ error: 'รูปโปรไฟล์รองรับเฉพาะไฟล์ PNG หรือ JPG เท่านั้น' });
      }
      newAvatarUrl = `/api/v1/auth/avatar/${req.file.filename}`;
    }

    const userRes = await query('SELECT id, password_hash, role FROM users WHERE id = $1', [req.user.id]);
    if (userRes.rows.length === 0) {
      return res.status(404).json({ error: 'ไม่พบข้อมูลผู้ใช้งาน' });
    }
    const currentUser = userRes.rows[0];

    let newPasswordHash = null;
    if (new_password) {
      if (!current_password) {
        return res.status(400).json({ error: 'กรุณากรอกรหัสผ่านเดิมเพื่อยืนยันการเปลี่ยนรหัสผ่าน' });
      }
      if (String(new_password).length < 6) {
        return res.status(400).json({ error: 'รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร' });
      }
      const valid = await bcrypt.compare(String(current_password), currentUser.password_hash);
      if (!valid) {
        return res.status(400).json({ error: 'รหัสผ่านเดิมไม่ถูกต้อง' });
      }
      newPasswordHash = await bcrypt.hash(String(new_password), 10);
    }

    const isStudent = currentUser.role === 'student';
    await query(
      `UPDATE users
       SET full_name = $1,
           email = $2,
           phone_number = $3,
           parent_name = CASE WHEN $4 THEN $5 ELSE parent_name END,
           parent_phone = CASE WHEN $4 THEN $6 ELSE parent_phone END,
           password_hash = COALESCE($7, password_hash),
           avatar_url = COALESCE($8, avatar_url)
       WHERE id = $9`,
      [
        String(full_name).trim(),
        email ? String(email).trim() : null,
        phone_number ? String(phone_number).trim() : null,
        isStudent,
        isStudent && parent_name ? String(parent_name).trim() : null,
        isStudent && parent_phone ? String(parent_phone).trim() : null,
        newPasswordHash,
        newAvatarUrl,
        req.user.id,
      ]
    );

    const updatedRes = await query(
      `SELECT u.id, u.username, u.full_name, u.email, u.role, u.phone_number,
              u.class_group, u.parent_name, u.parent_phone, u.avatar_url, u.department_id, u.advisor_id,
              d.code AS department_code, d.name AS department_name,
              adv.full_name AS advisor_name
       FROM users u
       LEFT JOIN departments d ON d.id = u.department_id
       LEFT JOIN users adv ON adv.id = u.advisor_id
       WHERE u.id = $1`,
      [req.user.id]
    );

    await logAudit({
      actorId: req.user.id,
      action: 'AUTH_PROFILE_UPDATE',
      entityType: 'user',
      entityId: req.user.id,
      details: { password_changed: Boolean(newPasswordHash), avatar_updated: Boolean(newAvatarUrl) },
      ipAddress: req.ip,
    });

    res.json({
      message: newPasswordHash ? 'อัปเดตโปรไฟล์และเปลี่ยนรหัสผ่านเรียบร้อยแล้ว' : 'อัปเดตข้อมูลโปรไฟล์เรียบร้อยแล้ว',
      user: updatedRes.rows[0],
    });
  } catch (err) {
    console.error('Update profile error:', err);
    res.status(500).json({ error: 'ไม่สามารถอัปเดตข้อมูลโปรไฟล์ได้' });
  }
});

module.exports = router;
