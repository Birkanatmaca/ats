package postgres

import (
	"context"
	"database/sql"
	"errors"
	"time"

	"ots/backend/internal/domain/identity"
)

func (s *Store) TwoFactorRecord(ctx context.Context, userID string) (identity.TwoFactorRecord, error) {
	var record identity.TwoFactorRecord
	var sealed, method, email sql.NullString
	var confirmed, codeSent sql.NullTime
	err := s.db.QueryRowContext(ctx, `
SELECT u.two_factor_exempt, tf.secret_sealed, tf.confirmed_at, tf.method, tf.email, tf.email_code_sent_at
FROM users u
LEFT JOIN user_two_factor tf ON tf.user_id = u.id
WHERE u.id::text = $1`, userID).Scan(&record.Exempt, &sealed, &confirmed, &method, &email, &codeSent)
	if errors.Is(err, sql.ErrNoRows) {
		return identity.TwoFactorRecord{}, nil
	}
	if err != nil {
		return identity.TwoFactorRecord{}, err
	}
	record.SecretSealed = sealed.String
	record.Confirmed = sealed.Valid && confirmed.Valid
	record.Method = method.String
	record.Email = email.String
	if codeSent.Valid {
		record.EmailCodeSentAt = codeSent.Time
	}
	return record, nil
}

func (s *Store) SaveTwoFactorPendingEmail(ctx context.Context, userID string, email string) error {
	// Gönderim zamanı korunur: yöntem ya da adres değiştirilerek bekleme süresi atlatılamaz.
	_, err := s.db.ExecContext(ctx, `
INSERT INTO user_two_factor (user_id, secret_sealed, method, email) VALUES ($1::uuid, '', 'email', $2)
ON CONFLICT (user_id) DO UPDATE SET secret_sealed = '', method = 'email', email = EXCLUDED.email,
    email_code_hash = '', email_code_expires_at = NULL, last_used_step = 0, updated_at = now()
WHERE user_two_factor.confirmed_at IS NULL`, userID, email)
	return err
}

func (s *Store) SetTwoFactorEmailCode(ctx context.Context, userID string, codeHash string, expiresAt time.Time, sentAt time.Time) error {
	_, err := s.db.ExecContext(ctx, `
UPDATE user_two_factor SET email_code_hash = $2, email_code_expires_at = $3, email_code_sent_at = $4, updated_at = now()
WHERE user_id::text = $1 AND method = 'email'`, userID, codeHash, expiresAt, sentAt)
	return err
}

func (s *Store) UseTwoFactorEmailCode(ctx context.Context, userID string, codeHash string, now time.Time) (bool, error) {
	result, err := s.db.ExecContext(ctx, `
UPDATE user_two_factor SET email_code_hash = '', email_code_expires_at = NULL, updated_at = now()
WHERE user_id::text = $1 AND method = 'email' AND email_code_hash <> '' AND email_code_hash = $2 AND email_code_expires_at > $3`, userID, codeHash, now)
	if err != nil {
		return false, err
	}
	affected, err := result.RowsAffected()
	return affected > 0, err
}

func (s *Store) SaveTwoFactorPending(ctx context.Context, userID string, secretSealed string) error {
	// Onaylı bir kurulumun üzerine yazılmaz; çağıran bunu önceden denetler, koşul yarışa karşı korur.
	_, err := s.db.ExecContext(ctx, `
INSERT INTO user_two_factor (user_id, secret_sealed) VALUES ($1::uuid, $2)
ON CONFLICT (user_id) DO UPDATE SET secret_sealed = EXCLUDED.secret_sealed, method = 'totp', email = '',
    email_code_hash = '', email_code_expires_at = NULL, last_used_step = 0, updated_at = now()
WHERE user_two_factor.confirmed_at IS NULL`, userID, secretSealed)
	return err
}

func (s *Store) ConfirmTwoFactor(ctx context.Context, userID string, usedStep int64, recoveryHashes []string) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer rollback(tx)
	result, err := tx.ExecContext(ctx, `
UPDATE user_two_factor SET confirmed_at = now(), last_used_step = $2, updated_at = now()
WHERE user_id::text = $1 AND confirmed_at IS NULL`, userID, usedStep)
	if err != nil {
		return err
	}
	if affected, _ := result.RowsAffected(); affected == 0 {
		return errors.New("two factor setup not pending")
	}
	if err := replaceRecoveryCodes(ctx, tx, userID, recoveryHashes); err != nil {
		return err
	}
	return tx.Commit()
}

func (s *Store) MarkTwoFactorStep(ctx context.Context, userID string, step int64) (bool, error) {
	result, err := s.db.ExecContext(ctx, `
UPDATE user_two_factor SET last_used_step = $2, updated_at = now()
WHERE user_id::text = $1 AND confirmed_at IS NOT NULL AND last_used_step < $2`, userID, step)
	if err != nil {
		return false, err
	}
	affected, err := result.RowsAffected()
	return affected > 0, err
}

func (s *Store) UseTwoFactorRecoveryCode(ctx context.Context, userID string, codeHash string) (bool, error) {
	result, err := s.db.ExecContext(ctx, `
UPDATE user_two_factor_recovery_codes SET used_at = now()
WHERE user_id::text = $1 AND code_hash = $2 AND used_at IS NULL`, userID, codeHash)
	if err != nil {
		return false, err
	}
	affected, err := result.RowsAffected()
	return affected > 0, err
}

func (s *Store) ReplaceTwoFactorRecoveryCodes(ctx context.Context, userID string, recoveryHashes []string) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer rollback(tx)
	if err := replaceRecoveryCodes(ctx, tx, userID, recoveryHashes); err != nil {
		return err
	}
	return tx.Commit()
}

func replaceRecoveryCodes(ctx context.Context, tx *sql.Tx, userID string, recoveryHashes []string) error {
	if _, err := tx.ExecContext(ctx, `DELETE FROM user_two_factor_recovery_codes WHERE user_id::text = $1`, userID); err != nil {
		return err
	}
	for _, hash := range recoveryHashes {
		if _, err := tx.ExecContext(ctx, `
INSERT INTO user_two_factor_recovery_codes (user_id, code_hash) VALUES ($1::uuid, $2)`, userID, hash); err != nil {
			return err
		}
	}
	return nil
}

func (s *Store) TwoFactorRecoveryCodesLeft(ctx context.Context, userID string) (int, error) {
	var count int
	err := s.db.QueryRowContext(ctx, `
SELECT count(*) FROM user_two_factor_recovery_codes WHERE user_id::text = $1 AND used_at IS NULL`, userID).Scan(&count)
	return count, err
}

func (s *Store) DeleteTwoFactor(ctx context.Context, userID string) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer rollback(tx)
	if _, err := tx.ExecContext(ctx, `DELETE FROM user_two_factor_recovery_codes WHERE user_id::text = $1`, userID); err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx, `DELETE FROM user_two_factor WHERE user_id::text = $1`, userID); err != nil {
		return err
	}
	return tx.Commit()
}
