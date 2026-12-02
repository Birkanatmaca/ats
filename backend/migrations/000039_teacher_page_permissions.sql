-- Müdürün öğretmenlere devrettiği sayfa yetkileri (ör. tahsilat, veliler).
-- Satır varsa öğretmen o sayfanın uçlarını müdür yetkisiyle kullanır.
CREATE TABLE IF NOT EXISTS teacher_page_permissions (
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    page TEXT NOT NULL CHECK (page IN ('students', 'guardians', 'billing', 'schedule', 'life', 'announcements')),
    granted_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, user_id, page)
);
