package postgres

import (
	"context"
	"encoding/json"
	"strings"

	superadmindomain "ots/backend/internal/domain/superadmin"
	"ots/backend/internal/platform/mailer"
)

// MailDelivery yönetim panelinde kaydedilen SMTP ayarlarını, şifresiyle birlikte döner.
// enabled false ise e-posta gönderimi kapalıdır ya da ayarlar eksiktir.
func (s *Store) MailDelivery(ctx context.Context) (mailer.Config, bool, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT key, value FROM platform_settings WHERE key IN ('mail_config', 'mail_provider_key')`)
	if err != nil {
		return mailer.Config{}, false, err
	}
	defer rows.Close()
	values := map[string]string{}
	for rows.Next() {
		var key, value string
		if err := rows.Scan(&key, &value); err != nil {
			return mailer.Config{}, false, err
		}
		values[key] = value
	}
	if err := rows.Err(); err != nil {
		return mailer.Config{}, false, err
	}
	settings := superadmindomain.DefaultMailSettings()
	if raw := strings.TrimSpace(values["mail_config"]); raw != "" {
		_ = json.Unmarshal([]byte(raw), &settings)
	}
	cfg := mailer.Config{
		Host:      strings.TrimSpace(settings.Host),
		Port:      settings.Port,
		Username:  strings.TrimSpace(settings.Username),
		Password:  strings.TrimSpace(values["mail_provider_key"]),
		FromName:  strings.TrimSpace(settings.FromName),
		FromEmail: strings.TrimSpace(settings.FromEmail),
		UseTLS:    settings.UseTLS,
	}
	if cfg.FromName == "" {
		cfg.FromName = "OGTA"
	}
	return cfg, settings.Enabled && cfg.Host != "" && cfg.FromEmail != "", nil
}
