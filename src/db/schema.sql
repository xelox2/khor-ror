-- Khor-Ror Management System PostgreSQL Schema
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

DO $$ BEGIN
    CREATE TYPE user_role AS ENUM ('student', 'teacher', 'academic', 'advisor');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE khor_ror_status AS ENUM (
        'pending_academic',
        'approved',
        'remedial_in_progress',
        'completed',
        'rejected'
    );
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE remedial_evaluation AS ENUM ('in_progress', 'passed', 'failed');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- 1. Departments
CREATE TABLE IF NOT EXISTS departments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(20) UNIQUE NOT NULL,
    name VARCHAR(120) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 2. Users
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username VARCHAR(50) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(120) NOT NULL,
    email VARCHAR(120),
    role user_role NOT NULL,
    phone_number VARCHAR(20),
    parent_name VARCHAR(120),
    parent_phone VARCHAR(20),
    class_group VARCHAR(50),
    avatar_url TEXT,
    advisor_id UUID REFERENCES users(id) ON DELETE SET NULL,
    department_id UUID REFERENCES departments(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_advisor ON users(advisor_id);
CREATE INDEX IF NOT EXISTS idx_users_department ON users(department_id);

-- 3. Courses
CREATE TABLE IF NOT EXISTS courses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    course_code VARCHAR(20) NOT NULL,
    course_name VARCHAR(150) NOT NULL,
    credits DECIMAL(3,1) NOT NULL DEFAULT 3.0,
    total_periods INT NOT NULL DEFAULT 40,
    min_attendance_pct INT NOT NULL DEFAULT 80,
    term VARCHAR(10) NOT NULL DEFAULT '2/2567',
    department_id UUID REFERENCES departments(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE (course_code, term)
);

-- 4. Course Enrollments
CREATE TABLE IF NOT EXISTS course_enrollments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    course_id UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    teacher_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    attended_periods INT NOT NULL DEFAULT 0,
    excused_periods INT NOT NULL DEFAULT 0,
    absent_periods INT NOT NULL DEFAULT 0,
    attendance_pct DECIMAL(5,2) NOT NULL DEFAULT 100.00,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE (course_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_enrollments_student ON course_enrollments(student_id);
CREATE INDEX IF NOT EXISTS idx_enrollments_teacher ON course_enrollments(teacher_id);

-- 5. Khor-Ror Requests
CREATE TABLE IF NOT EXISTS khor_ror_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    request_code VARCHAR(30) UNIQUE NOT NULL,
    enrollment_id UUID NOT NULL REFERENCES course_enrollments(id) ON DELETE CASCADE,
    student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    teacher_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reported_attendance_pct DECIMAL(5,2) NOT NULL,
    missed_periods INT NOT NULL,
    teacher_remarks TEXT,
    status khor_ror_status NOT NULL DEFAULT 'pending_academic',
    approved_by UUID REFERENCES users(id) ON DELETE SET NULL,
    approved_at TIMESTAMP WITH TIME ZONE,
    academic_notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_kr_status ON khor_ror_requests(status);
CREATE INDEX IF NOT EXISTS idx_kr_student ON khor_ror_requests(student_id);
CREATE INDEX IF NOT EXISTS idx_kr_teacher ON khor_ror_requests(teacher_id);

-- 6. Remedial Petitions
CREATE TABLE IF NOT EXISTS remedial_petitions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    khor_ror_id UUID UNIQUE NOT NULL REFERENCES khor_ror_requests(id) ON DELETE CASCADE,
    reason_category VARCHAR(50) NOT NULL DEFAULT 'medical',
    student_reason TEXT NOT NULL,
    attachment_url TEXT,
    attachment_name VARCHAR(255),
    task_assigned TEXT,
    task_due_date DATE,
    submission_url TEXT,
    submission_name VARCHAR(255),
    submitted_at TIMESTAMP WITH TIME ZONE,
    teacher_evaluation remedial_evaluation NOT NULL DEFAULT 'in_progress',
    evaluation_notes TEXT,
    completed_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 7. Notifications (Notification Engine)
CREATE TABLE IF NOT EXISTS notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(200) NOT NULL,
    message TEXT NOT NULL,
    type VARCHAR(30) NOT NULL DEFAULT 'info',
    related_khor_ror_id UUID REFERENCES khor_ror_requests(id) ON DELETE SET NULL,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read);

-- 8. Advisor Counseling Logs
CREATE TABLE IF NOT EXISTS counseling_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    advisor_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    channel VARCHAR(50) NOT NULL,
    outcome VARCHAR(50) NOT NULL,
    notes TEXT NOT NULL,
    next_followup_date DATE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 9. Audit Logs
CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
    action VARCHAR(80) NOT NULL,
    entity_type VARCHAR(50) NOT NULL,
    entity_id UUID,
    details JSONB DEFAULT '{}'::jsonb,
    ip_address VARCHAR(64),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 10. System Settings (Branding & Term)
CREATE TABLE IF NOT EXISTS system_settings (
    key VARCHAR(64) PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

INSERT INTO system_settings (key, value) VALUES
    ('college_name', 'วิทยาลัยอาชีวศึกษาฉะเชิงเทรา'),
    ('college_logo_url', '/images/college-logo.png'),
    ('current_term', '2/2567')
ON CONFLICT (key) DO NOTHING;
