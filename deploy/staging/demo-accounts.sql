-- OGTA tanıtım (demo) hesapları.
--
-- Okullara gösterilen ortamda Atlas demo okulunun hesaplarını akılda kalır adreslere taşır:
--   mudur@demo.com, ogretmen@demo.com, rehberlik@demo.com, veli@demo.com,
--   ogrenci@demo.com, sofor@demo.com, personel@demo.com  — şifre hepsinde: Par0la.123
--
-- Bir geçiş (migration) DEĞİLDİR: yalnızca tanıtım sunucusunda elle çalıştırılır, böylece
-- bilinen şifreli hesaplar gerçek bir kuruma hiçbir zaman kendiliğinden kurulmaz.
-- Yeniden çalıştırılabilir:
--   docker exec -i ogta-postgres-1 psql -U ots -d ots -v ON_ERROR_STOP=1 < deploy/staging/demo-accounts.sql
BEGIN;

-- Şifre: Par0la.123  (sha256$tuz$sha256(tuz:şifre))
CREATE TEMP TABLE demo_cfg ON COMMIT DROP AS
SELECT
    '00000000-0000-0000-0000-000000010001'::uuid AS tenant_id,
    'sha256$demo2026ogta$93f14ef9d2c2e3fef647795c61eacd97da38444bc7380f472396ec5f94f02c0c'::text AS password_hash;

-- 1) Atlas rol hesapları: @atlas.k12.tr → @demo.com, şifre sabit, ilk girişte şifre değiştirme yok.
UPDATE users u
SET email = split_part(u.email, '@', 1) || '@demo.com',
    password_hash = (SELECT password_hash FROM demo_cfg),
    must_change_password = false,
    is_active = true,
    updated_at = now()
WHERE lower(u.email) IN (
    'mudur@atlas.k12.tr', 'ogretmen@atlas.k12.tr', 'rehberlik@atlas.k12.tr',
    'veli@atlas.k12.tr', 'ogrenci@atlas.k12.tr', 'sofor@atlas.k12.tr'
);

-- Daha önce taşınmış hesaplarda yalnızca şifreyi tazele.
-- two_factor_exempt: tanıtım hesapları ortak kullanılır; biri kendi telefonuyla iki adımlı doğrulama
-- kurarsa diğer herkes dışarıda kalır. Bu yüzden bu hesaplarda 2FA ne zorunludur ne de açılabilir.
UPDATE users u
SET password_hash = (SELECT password_hash FROM demo_cfg), must_change_password = false, two_factor_exempt = true,
    is_active = true, updated_at = now()
WHERE lower(u.email) IN (
    'mudur@demo.com', 'ogretmen@demo.com', 'rehberlik@demo.com',
    'veli@demo.com', 'ogrenci@demo.com', 'sofor@demo.com', 'personel@demo.com'
);

UPDATE guardians SET email = 'veli@demo.com' WHERE lower(email) = 'veli@atlas.k12.tr';

-- Rehber öğretmen yalnızca kapsamına alınan öğrencileri görür; tanıtımda tüm okul açılır.
INSERT INTO user_scopes (tenant_id, user_id, scope_type)
SELECT c.tenant_id, u.id, 'all'
FROM demo_cfg c JOIN users u ON u.email = 'rehberlik@demo.com'
WHERE NOT EXISTS (SELECT 1 FROM user_scopes us WHERE us.tenant_id = c.tenant_id AND us.user_id = u.id AND us.scope_type = 'all');

-- 2) Personel hesabı: temizlik görevlisi, birkaç örnek görevle.
INSERT INTO users (email, password_hash, full_name, is_active, must_change_password)
SELECT 'personel@demo.com', password_hash, 'Hatice Yıldız', true, false FROM demo_cfg
ON CONFLICT (email) DO NOTHING;

INSERT INTO tenant_memberships (tenant_id, user_id, status)
SELECT c.tenant_id, u.id, 'active'
FROM demo_cfg c, users u
WHERE u.email = 'personel@demo.com'
  AND NOT EXISTS (SELECT 1 FROM tenant_memberships tm WHERE tm.tenant_id = c.tenant_id AND tm.user_id = u.id);

INSERT INTO roles (tenant_id, code, name)
SELECT tenant_id, 'staff', 'Personel' FROM demo_cfg
ON CONFLICT (tenant_id, code) DO NOTHING;

INSERT INTO user_roles (tenant_id, user_id, role_id)
SELECT c.tenant_id, u.id, r.id
FROM demo_cfg c
JOIN users u ON u.email = 'personel@demo.com'
JOIN roles r ON r.tenant_id = c.tenant_id AND r.code = 'staff'
WHERE NOT EXISTS (SELECT 1 FROM user_roles ur WHERE ur.tenant_id = c.tenant_id AND ur.user_id = u.id AND ur.role_id = r.id);

INSERT INTO staff_profiles (tenant_id, user_id, tag, title)
SELECT c.tenant_id, u.id, 'cleaning', 'Kat görevlisi'
FROM demo_cfg c JOIN users u ON u.email = 'personel@demo.com'
ON CONFLICT (tenant_id, user_id) DO NOTHING;

INSERT INTO staff_tasks (tenant_id, assignee_id, title, description, due_date, repeat, created_by)
SELECT c.tenant_id, u.id, t.title, t.description, CURRENT_DATE + t.due_in, t.repeat,
       (SELECT id FROM users WHERE email = 'mudur@demo.com')
FROM demo_cfg c
JOIN users u ON u.email = 'personel@demo.com'
CROSS JOIN (VALUES
    ('2. kat koridor ve tuvalet temizliği', 'Öğle arasından önce bitmeli.', 0, 'daily'),
    ('Spor salonu zemini silinecek', '', 1, ''),
    ('Kütüphane camları', 'Hafta sonu etkinliğinden önce.', 3, '')
) AS t(title, description, due_in, repeat)
WHERE NOT EXISTS (SELECT 1 FROM staff_tasks st WHERE st.tenant_id = c.tenant_id AND st.assignee_id = u.id);

-- 3) İlk kurulumdan kalan, artık kullanılmayan Atlas hesapları (müdür ve öğretmenin eş kopyaları)
--    listelerde ikinci bir "Cem Arslan" / "Ayşe Kara" olarak görünmesin.
UPDATE users SET is_active = false, updated_at = now()
WHERE lower(email) IN ('cem.arslan@atlas.k12.tr', 'ayse.kara@atlas.k12.tr');
UPDATE tenant_memberships SET status = 'passive'
WHERE user_id IN (SELECT id FROM users WHERE lower(email) IN ('cem.arslan@atlas.k12.tr', 'ayse.kara@atlas.k12.tr'));

-- 4) Örnek servis aracı tek kişilik kapasiteyle geliyordu; tanıtımda "kapasite aşıldı" görünmesin.
UPDATE service_vehicles SET capacity = 16 WHERE plate = '34 OTS 101' AND capacity < 16;

-- Sonradan eklenen tanıtım hesapları (personel) da iki adımlı doğrulamadan muaftır.
UPDATE users SET two_factor_exempt = true WHERE lower(email) LIKE '%@demo.com';

COMMIT;

SELECT u.email, r.code AS rol
FROM users u
JOIN user_roles ur ON ur.user_id = u.id
JOIN roles r ON r.id = ur.role_id
WHERE u.email LIKE '%@demo.com'
ORDER BY r.code;
