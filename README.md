# ระบบบริหารจัดการนักเรียนที่มีสิทธิ์หมดสิทธิ์สอบ (Khor-Ror Management System)

ระบบเว็บแอปพลิเคชันแบบ Full-Stack พร้อม Deploy สำหรับจัดการกระบวนการ **เสนอติด ขร. → ตรวจสอบ/อนุมัติ → แจ้งเตือน → ยื่นคำร้องแก้ ขร. → ประเมินผล → ปลด ขร. คืนสิทธิ์สอบ**

## Tech Stack
- **Backend**: Node.js + Express.js (REST API `/api/v1`)
- **Database**: PostgreSQL 16 (UUID, ENUM, Foreign Keys, Audit Trail)
- **Security**: Helmet CSP, CORS, Rate Limiting, bcryptjs, JWT HttpOnly Cookie, RBAC + Ownership Check, Multer File Whitelist
- **Frontend**: HTML5 + Tailwind CSS (Material 3 Institutional Navy Theme) + Vanilla JS

## วิธีรันใช้งานแบบเร็วที่สุด (Docker Compose)
```bash
docker compose up --build
```
เปิดเบราว์เซอร์ที่ `http://localhost:3000`

## วิธีรันแบบ Local (ไม่ใช้ Docker)
1. สร้างฐานข้อมูล PostgreSQL ชื่อ `khor_ror_db`
2. คัดลอกไฟล์ตั้งค่า:
   ```bash
   cp .env.example .env
   ```
   แก้ไข `DATABASE_URL` และ `JWT_SECRET` ในไฟล์ `.env`
3. ติดตั้ง Dependencies และรันเซิร์ฟเวอร์:
   ```bash
   npm install
   npm start
   ```
   *(เมื่อ `AUTO_INIT_DB=true` ระบบจะสร้างตารางและข้อมูลตัวอย่างให้อัตโนมัติ)*

## บัญชีทดสอบระบบ (รหัสผ่านทุกบัญชี: `Pass@1234`)
| บทบาท | Username | ชื่อผู้ใช้ |
|---|---|---|
| ฝ่ายวิชาการ (`academic`) | `academic01` | ดร. ภาวดี ศรีสุข |
| อาจารย์ผู้สอน (`teacher`) | `teacher01` | อ. สมศักดิ์ กิติรัตน์ |
| นักศึกษา (`student`) | `65301020042` | นายณัฐวุฒิ สิทธิชัย |
| ครูที่ปรึกษา (`advisor`) | `advisor01` | อ. สุภาพร มณีรัตน์ |

## วิธี Deploy ขึ้น Production (Render.com ฟรี)
1. Push โค้ดขึ้น GitHub Repository
2. เข้า [Render.com](https://render.com) → **New +** → **Blueprint** → เชื่อมต่อ Repository
3. Render จะอ่านไฟล์ `render.yaml` และสร้าง Web Service + PostgreSQL Database พร้อมตั้ง `JWT_SECRET` ให้อัตโนมัติ
