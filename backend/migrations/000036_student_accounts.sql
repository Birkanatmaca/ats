-- Öğrenci giriş hesapları: öğrenci kaydı bir kullanıcıya bağlanır ('student' rolü).
-- Ödev teslimleri için değerlendirme izi (kim, ne zaman) eklenir.

ALTER TABLE students
    ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_students_tenant_user
    ON students (tenant_id, user_id) WHERE user_id IS NOT NULL;

ALTER TABLE homework_submissions
    ADD COLUMN IF NOT EXISTS graded_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS graded_by UUID REFERENCES users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_homework_submissions_tenant_student
    ON homework_submissions (tenant_id, student_id);

-- Demo öğrenci hesabı (yalnızca Atlas demo kurumu ve ATL5002 öğrencisi mevcutsa).
-- Belgelenmiş test hesabıdır: ogrenci@atlas.k12.tr / OtsOgrenci!2026
DO $$
DECLARE
    v_tenant  UUID := '00000000-0000-0000-0000-000000010001';
    v_user    UUID := '00000000-0000-0000-0000-000000010115';
    v_student UUID;
    v_role    UUID;
BEGIN
    SELECT id INTO v_student FROM students
    WHERE tenant_id = v_tenant AND student_number = 'ATL5002' AND deleted_at IS NULL;
    IF v_student IS NULL THEN
        RETURN;
    END IF;

    INSERT INTO roles (tenant_id, code, name)
    VALUES (v_tenant, 'student', 'Öğrenci')
    ON CONFLICT (tenant_id, code) DO NOTHING;
    SELECT id INTO v_role FROM roles WHERE tenant_id = v_tenant AND code = 'student';

    INSERT INTO users (id, email, password_hash, full_name, is_active, must_change_password)
    VALUES (
        v_user,
        'ogrenci@atlas.k12.tr',
        'sha256$ots-default-student$353497458c9ccb4d71bd53d97d90c1cab75a973539de37cf5de35af7b322cd92',
        'Efe Demir',
        true,
        false
    )
    ON CONFLICT (email) DO NOTHING;

    IF NOT EXISTS (SELECT 1 FROM users WHERE id = v_user) THEN
        RETURN;
    END IF;

    INSERT INTO tenant_memberships (tenant_id, user_id, status)
    VALUES (v_tenant, v_user, 'active')
    ON CONFLICT (tenant_id, user_id) DO NOTHING;

    INSERT INTO user_roles (tenant_id, user_id, role_id)
    VALUES (v_tenant, v_user, v_role)
    ON CONFLICT DO NOTHING;

    UPDATE students SET user_id = v_user
    WHERE id = v_student AND user_id IS NULL;
END $$;
