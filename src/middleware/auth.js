const jwt = require('jsonwebtoken');
const { query } = require('../db/pool');

const JWT_SECRET = process.env.JWT_SECRET || 'dev_fallback_secret_change_in_prod';

function extractToken(req) {
  if (req.cookies && req.cookies.kr_token) {
    return req.cookies.kr_token;
  }
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

async function authenticate(req, res, next) {
  try {
    const token = extractToken(req);
    if (!token) {
      return res.status(401).json({ error: 'กรุณาเข้าสู่ระบบก่อนใช้งาน (Unauthorized)' });
    }

    const decoded = jwt.verify(token, JWT_SECRET);
    await query('ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT').catch(() => {});
    const result = await query(
      `SELECT u.id, u.username, u.full_name, u.email, u.role, u.phone_number,
              u.class_group, u.parent_name, u.parent_phone, u.avatar_url,
              u.advisor_id, u.department_id,
              d.code AS department_code, d.name AS department_name,
              adv.full_name AS advisor_name
       FROM users u
       LEFT JOIN departments d ON d.id = u.department_id
       LEFT JOIN users adv ON adv.id = u.advisor_id
       WHERE u.id = $1`,
      [decoded.sub]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'ไม่พบข้อมูลผู้ใช้งานในระบบ' });
    }

    req.user = result.rows[0];
    next();
  } catch (err) {
    return res.status(401).json({ error: 'เซสชันหมดอายุหรือไม่ถูกต้อง กรุณาเข้าสู่ระบบใหม่' });
  }
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: 'คุณไม่มีสิทธิ์ในการดำเนินการนี้ (Forbidden)',
        required_roles: allowedRoles,
      });
    }
    next();
  };
}

module.exports = { authenticate, requireRole, JWT_SECRET };
