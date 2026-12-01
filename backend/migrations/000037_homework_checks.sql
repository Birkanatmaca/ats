-- Ödev kontrolü: öğretmenin sınıfta her öğrenci için düştüğü kayıt
-- (tamamlandı / yarım / yapılmadı + kısa not). Dijital teslimden bağımsızdır.

CREATE TABLE IF NOT EXISTS homework_checks (
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    assignment_id UUID NOT NULL REFERENCES homework_assignments(id) ON DELETE CASCADE,
    student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    status TEXT NOT NULL CHECK (status IN ('done', 'partial', 'missing')),
    note TEXT NOT NULL DEFAULT '',
    checked_by UUID REFERENCES users(id) ON DELETE SET NULL,
    checked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, assignment_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_homework_checks_tenant_student ON homework_checks (tenant_id, student_id);
