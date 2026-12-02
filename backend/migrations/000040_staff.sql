-- Personel hesapları (temizlik, yemekhane, servis, güvenlik…) ve müdürün verdiği görevler.
-- Hesabın kendisi users/user_roles'ta "staff" rolüyle durur; burada görev alanı ve görevler saklanır.
CREATE TABLE IF NOT EXISTS staff_profiles (
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    tag TEXT NOT NULL DEFAULT 'other'
        CHECK (tag IN ('cleaning', 'cafeteria', 'transport', 'security', 'office', 'maintenance', 'health', 'other')),
    title TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, user_id)
);

CREATE TABLE IF NOT EXISTS staff_tasks (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    assignee_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    due_date DATE,
    repeat TEXT NOT NULL DEFAULT '' CHECK (repeat IN ('', 'daily', 'weekly')),
    status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'done')),
    completed_at TIMESTAMPTZ,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_staff_tasks_assignee ON staff_tasks (tenant_id, assignee_id, status);

-- Personel de öğretmen gibi müdürden sayfa yetkisi alabilir; tablo adı tarihsel olarak "teacher" kalır.
