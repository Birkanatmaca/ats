-- İki adımlı doğrulamada e-posta yöntemi: kod, kullanıcının doğruladığı adrese gönderilir.
-- method 'totp' (doğrulama uygulaması) ya da 'email'. E-posta yönteminde secret_sealed boştur.
ALTER TABLE user_two_factor ADD COLUMN IF NOT EXISTS method TEXT NOT NULL DEFAULT 'totp';
ALTER TABLE user_two_factor ADD COLUMN IF NOT EXISTS email TEXT NOT NULL DEFAULT '';
-- Gönderilen son kodun özeti (kodun kendisi saklanmaz), son kullanma ve gönderim zamanı.
ALTER TABLE user_two_factor ADD COLUMN IF NOT EXISTS email_code_hash TEXT NOT NULL DEFAULT '';
ALTER TABLE user_two_factor ADD COLUMN IF NOT EXISTS email_code_expires_at TIMESTAMPTZ;
ALTER TABLE user_two_factor ADD COLUMN IF NOT EXISTS email_code_sent_at TIMESTAMPTZ;
