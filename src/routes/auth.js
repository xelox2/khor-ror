const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const { query } = require('../db/pool');
const { authenticate, JWT_SECRET } = require('../middleware/auth');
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

module.exports = router;
