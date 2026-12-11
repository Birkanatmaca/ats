-- İki adımlı doğrulama (TOTP).
-- Gizli anahtar uygulama tarafında şifrelenmiş olarak saklanır (AES-256-GCM); veritabanı dökümü tek
-- başına kod üretmeye yetmez. Yedek kodların yalnızca özeti tutulur.

CREATE TABLE IF NOT EXISTS user_two_factor (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    secret_sealed TEXT NOT NULL,
    -- NULL: kurulum başladı ama kullanıcı ilk kodu girerek onaylamadı; girişte henüz sorulmaz.
    confirmed_at TIMESTAMPTZ,
    -- Son kabul edilen zaman dilimi: aynı kod ikinci kez kullanılamaz.
    last_used_step BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS user_two_factor_recovery_codes (
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    code_hash TEXT NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, code_hash)
);

-- Rolü gereği 2FA zorunlu olsa da istenmeyen hesaplar: yalnızca ortak kullanılan tanıtım (demo)
-- hesapları için elle açılır (deploy/staging/demo-accounts.sql). Uygulamadan değiştirilemez.
ALTER TABLE users ADD COLUMN IF NOT EXISTS two_factor_exempt BOOLEAN NOT NULL DEFAULT false;
