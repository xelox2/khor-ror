# ระบบบริหารจัดการนักเรียนที่มีสิทธิ์หมดสิทธิ์สอบ (Khor-Ror Management System)

ระบบเว็บแอปพลิเคชันแบบ Full-Stack สำหรับจัดการกระบวนการ **เช็คเวลาเรียน → เสนอติด ขร. (แบบ ขร.01) → ฝ่ายวิชาการตรวจสอบ/อนุมัติ → แจ้งเตือนอัตโนมัติ → นักศึกษายื่นคำร้องและส่งงานแก้ ขร. → อาจารย์ประเมินผล → ปลด ขร. คืนสิทธิ์สอบ** พร้อมระบบติดตามและบันทึกการให้คำปรึกษาของครูที่ปรึกษา

---

## 1. Tech Stack & สถาปัตยกรรมระบบ
- **Backend:** Node.js + Express.js (REST API `/api/v1`)
- **Database:** PostgreSQL 16 (รองรับ UUID, ENUM, Foreign Keys, Audit Trail)
- **Database UI (สำหรับดูข้อมูลในเครื่อง):** Adminer (หน้าเว็บจัดการฐานข้อมูลคล้าย phpMyAdmin)
- **Frontend:** HTML5 + Tailwind CSS (Material 3 Institutional Navy Theme) + Vanilla JS
- **Security:** Helmet CSP, CORS, Rate Limiting, bcryptjs Password Hashing, JWT HttpOnly Cookie, RBAC + Ownership Check, Multer File Upload Whitelist

---

## 2. โครงสร้างไฟล์ของโปรเจกต์
- `public/` — ส่วนหน้าบ้าน (Frontend): `login.html`, `app.html`, `js/app.js`, `js/common.js`
- `src/server.js` — จุดเริ่มต้นเซิร์ฟเวอร์ Express และเชื่อมต่อ Route ทั้งหมด
- `src/db/` — ส่วนฐานข้อมูล: `pool.js`, `schema.sql`, `init.js`, `seed.js`
- `src/middleware/` — ตัวกรองสิทธิ์และไฟล์: `auth.js`, `upload.js`
- `src/routes/` — เส้นทาง API: `auth.js`, `khorRor.js`, `portal.js`
- `src/services/notificationService.js` — ระบบสร้างการแจ้งเตือนและ Audit Logs
- `uploads/` — โฟลเดอร์เก็บไฟล์หลักฐานและผลงานที่นักศึกษาอัปโหลด
- `Dockerfile` & `docker-compose.yml` — ตั้งค่ารันระบบทั้งหมดด้วย Docker (App + PostgreSQL + Adminer)
- `render.yaml` — ตั้งค่าสำหรับ Deploy ขึ้น Render.com อัตโนมัติ

---

## 3. วิธีรันใช้งานด้วย Docker (แนะนำ)

### ข้อควรระวังก่อน Build ครั้งแรก
หากในโปรเจกต์ไม่มีไฟล์ `package-lock.json` ให้ตรวจสอบบรรทัดที่ 6 ในไฟล์ `Dockerfile` ว่าใช้คำสั่ง `RUN npm install --omit=dev`

### ขั้นตอนการรัน
1. คัดลอกไฟล์ตั้งค่า `.env.example` เป็น `.env`:
   - Windows (PowerShell): `copy .env.example .env`
   - Mac / Linux: `cp .env.example .env`
2. สั่ง Build และรัน Container ทั้งหมด:
   `docker compose up -d --build`
3. เปิดใช้งานผ่านเบราว์เซอร์:
   - **หน้าเว็บระบบหลัก:** `http://localhost:3000`
   - **หน้าจัดการฐานข้อมูล (Adminer):** `http://localhost:8080`
     - System: `PostgreSQL` | Server: `db` | Username: `postgres` | Password: `postgres_strong_password` | Database: `khor_ror_db`

### คำสั่งจัดการ Docker ที่ใช้บ่อย
- ดูสถานะระบบ: `docker compose ps`
- ดู Log การทำงาน: `docker compose logs -f`
- หยุดทำงานชั่วคราว (ข้อมูลไม่หาย): `docker compose stop`
- เปิดกลับมาใช้งานต่อ: `docker compose start`
- ล้างฐานข้อมูลและรีเซ็ตข้อมูลเริ่มต้นใหม่ทั้งหมด: `docker compose down -v` แล้วรัน `docker compose up -d --build`

---

## 4. วิธีรันแบบ Local (ไม่ใช้ Docker)
1. ติดตั้ง **Node.js (v18 ขึ้นไป)** และ **PostgreSQL 16** บนเครื่อง แล้วสร้างฐานข้อมูลชื่อ `khor_ror_db`
2. คัดลอก `.env.example` เป็น `.env` และแก้ไข `DATABASE_URL` กับ `JWT_SECRET` ให้ตรงกับเครื่อง
3. ติดตั้งแพ็กเกจและรันเซิร์ฟเวอร์:
   `npm install` และ `npm start`
   *(เมื่อ `AUTO_INIT_DB=true` ระบบจะสร้างตารางและข้อมูลตัวอย่างให้อัตโนมัติ)*

---

## 5. บัญชีทดสอบระบบ (รหัสผ่านทุกบัญชี: `Pass@1234`)

| บทบาท (Role) | Username | ชื่อ-นามสกุล | หน้าที่หลักในระบบ |
| :--- | :--- | :--- | :--- |
| **ฝ่ายวิชาการ (`academic`)** | `academic01` | ดร. ภาวดี ศรีสุข | ดูแดชบอร์ดภาพรวม, อนุมัติ/ส่งกลับรายการเสนอ ขร., อนุมัติปลด ขร. คืนสิทธิ์สอบ |
| **อาจารย์ผู้สอน (`teacher`)** | `teacher01`<br>`teacher02` | อ. สมศักดิ์ กิติรัตน์<br>ผศ. ปทุมวดี จันทร์เพ็ญ | เช็ค/แก้ไขเวลาเรียน, เสนอรายชื่อติด ขร., มอบหมายงานและตรวจประเมินงานแก้ ขร. |
| **ครูที่ปรึกษา (`advisor`)** | `advisor01` | อ. สุภาพร มณีรัตน์ | ติดตามเวลาเรียนนักศึกษาในที่ปรึกษา, บันทึกผลการโทรแจ้งผู้ปกครอง/ให้คำปรึกษา |
| **นักศึกษา (`student`)** | `65301020042`<br>`65309010024`<br>`66209010041`<br>`65309020015`<br>`65209040012`<br>`66209010030` | นายณัฐวุฒิ สิทธิชัย<br>นายชานนท์ วงศ์เจริญ<br>นางสาวนภัสสร รักษ์ดี<br>นายกิตติคุณ ธนะภูมิ<br>นางสาววริศรา นามดวง<br>นางสาวกานดา วิไลศิลป์ | ตรวจสอบเวลาเรียนของตนเอง, ยื่นคำร้องขอแก้ ขร. พร้อมแนบหลักฐาน และส่งงานชดเชย |

---

## 6. วิธี Deploy ขึ้นเว็บออนไลน์จริง (Render.com ฟรี)
1. นำโค้ดทั้งหมดอัปโหลดขึ้น **GitHub Repository**
2. เข้าเว็บไซต์ Render.com และล็อกอินด้วยบัญชี GitHub
3. กด **New +** → เลือก **Blueprint** → เชื่อมต่อ Repository → กด **Apply**
4. รอสถานะขึ้นสีเขียวว่า **Live** จะได้รับลิงก์ `https://...onrender.com` สำหรับส่งให้ผู้ใช้งานเข้าผ่านเบราว์เซอร์ได้ทันที