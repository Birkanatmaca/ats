-- Güvenlik sıkılaştırması.

-- 1) Oturum iptali: bu andan önce üretilmiş token'lar geçersiz sayılır.
--    Çıkışta, şifre değişiminde ve şifre sıfırlamada güncellenir.
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS sessions_valid_after TIMESTAMPTZ;

-- 2) Önceki migration'ların oluşturduğu, şifreleri depoda yazılı deneme hesapları kapatılır.
--    Şifre özeti hiçbir şifreyle eşleşmeyen bir değere çekilir; hesabı yeniden kullanmak için
--    yönetici şifre sıfırlamalıdır (deploy/staging/demo-accounts.sql demo hesaplarına bunu yapar).
UPDATE users
SET password_hash = 'disabled$seed', sessions_valid_after = now(), updated_at = now()
WHERE lower(email) LIKE '%@priente.k12.tr'
   OR lower(email) LIKE '%@atlas.k12.tr';

-- 3) Süper admin yalnızca hâlâ depodaki varsayılan şifreyi kullanıyorsa kapatılır.
--    Yeni kurulumda ilk şifre SUPERADMIN_INITIAL_PASSWORD ortam değişkeniyle verilir.
UPDATE users
SET password_hash = 'disabled$seed', must_change_password = true, sessions_valid_after = now(), updated_at = now()
WHERE email = 'superadmin@ots.local'
  AND password_hash = 'sha256$ots-default-superadmin$0e38f4b8c4c9795fcadf90a458054a897b0e430dacf62144c4e4a246276b058b';

-- 4) Cihaz bazlı oturumlar: her giriş bir oturum satırıdır. Çıkış yalnızca o satırı kapatır;
--    yenileme token'ı her kullanımda değişir (refresh_id), eskisi yeniden kullanılırsa oturum kapanır.
CREATE TABLE IF NOT EXISTS auth_sessions (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    refresh_id TEXT NOT NULL,
    prev_refresh_id TEXT NOT NULL DEFAULT '',
    rotated_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_used_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    revoked_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_user ON auth_sessions (user_id, revoked_at);
