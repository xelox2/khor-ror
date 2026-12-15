require('dotenv').config();
const express = require('express');
const path = require('path');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');

const { pool } = require('./db/pool');
const { initDatabase } = require('./db/init');
const { seedDatabase } = require('./db/seed');

const authRoutes = require('./routes/auth');
const khorRorRoutes = require('./routes/khorRor');
const portalRoutes = require('./routes/portal');

const app = express();
const PORT = Number(process.env.PORT || 3000);

// Trust proxy when deployed behind Render / Railway / Nginx
app.set('trust proxy', 1);

// Security Headers (CSP configured for Tailwind CDN & Google Fonts)
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'", "https://cdn.tailwindcss.com"],
        scriptSrcAttr: ["'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        fontSrc: ["'self'", "https://fonts.gstatic.com"],
        imgSrc: ["'self'", "data:", "blob:"],
        connectSrc: ["'self'"],
      },
    },
  })
);

app.use(
  cors({
    origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : true,
    credentials: true,
  })
);

app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));
app.use(cookieParser());

// Global API rate limit
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'คำขอมากเกินไป กรุณาลองใหม่ภายหลัง' },
});
app.use('/api/v1', apiLimiter);

// Health Check Endpoint
app.get('/api/v1/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', database: 'connected', term: process.env.APP_TERM || '2/2567' });
  } catch (err) {
    res.status(503).json({ status: 'error', database: 'disconnected' });
  }
});

// REST API v1
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/khor-ror', khorRorRoutes);
app.use('/api/v1', portalRoutes);

// Static Frontend
app.use(express.static(path.join(__dirname, '../public')));

app.get('/', (_req, res) => {
  res.sendFile(path.join(__dirname, '../public/login.html'));
});

app.get('/app', (_req, res) => {
  res.sendFile(path.join(__dirname, '../public/app.html'));
});

// Global Error Handler (including Multer file size/type errors)
app.use((err, _req, res, _next) => {
  console.error('[Server Error]', err.message);
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ error: `ไฟล์มีขนาดใหญ่เกิน ${process.env.MAX_FILE_SIZE_MB || 10}MB` });
  }
  res.status(400).json({ error: err.message || 'เกิดข้อผิดพลาดในการประมวลผล' });
});

async function start() {
  try {
    if (process.env.AUTO_INIT_DB === 'true') {
      await initDatabase();
      await seedDatabase();
    }
    app.listen(PORT, () => {
      console.log(`========================================================`);
      console.log(`  Khor-Ror Management System running on port ${PORT}`);
      console.log(`  Open: http://localhost:${PORT}`);
      console.log(`========================================================`);
    });
  } catch (err) {
    console.error('[Startup Error]', err);
    process.exit(1);
  }
}

start();
