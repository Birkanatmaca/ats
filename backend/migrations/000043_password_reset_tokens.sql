-- Şifre sıfırlama kodları artık süreç belleğinde değil veritabanında tutulur: yeniden başlatmada
-- kaybolmaz, birden fazla sunucu örneğinde çalışır. Kodun kendisi saklanmaz, yalnızca SHA-256 özeti.
CREATE TABLE IF NOT EXISTS password_reset_tokens (
    token_hash TEXT PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_user ON password_reset_tokens (user_id);
