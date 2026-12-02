package postgres

import (
	"context"

	"ots/backend/internal/domain/delegation"
)

// ListTeacherPages, öğretmene devredilmiş sayfa anahtarlarını döndürür.
// Kullanıcı aktif bir öğretmen ya da personel değilse liste boştur: hesabı pasife alınan ya da rolü
// değişen kişinin eski yetkileri kendiliğinden geçersiz kalır.
func (s *Store) ListTeacherPages(ctx context.Context, tenantID, userID string) ([]string, error) {
	rows, err := s.db.QueryContext(ctx, `
SELECT p.page
FROM teacher_page_permissions p
WHERE p.tenant_id = $1 AND p.user_id = $2
  AND EXISTS (
    SELECT 1
    FROM user_roles ur
    JOIN roles r ON r.id = ur.role_id
    JOIN tenant_memberships tm ON tm.user_id = ur.user_id AND tm.tenant_id = ur.tenant_id AND tm.status = 'active'
    WHERE ur.tenant_id = p.tenant_id AND ur.user_id = p.user_id AND r.code IN ('teacher', 'staff')
  )`,
		tenantID, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var pages []string
	for rows.Next() {
		var page string
		if err := rows.Scan(&page); err != nil {
			return nil, err
		}
		pages = append(pages, page)
	}
	return delegation.Normalize(pages), rows.Err()
}

// SetTeacherPages öğretmenin yetkilerini verilen listeyle değiştirir.
func (s *Store) SetTeacherPages(ctx context.Context, tenantID, userID, grantedBy string, pages []string) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()

	if _, err := tx.ExecContext(ctx, `DELETE FROM teacher_page_permissions WHERE tenant_id = $1 AND user_id = $2`, tenantID, userID); err != nil {
		return err
	}
	for _, page := range delegation.Normalize(pages) {
		if _, err := tx.ExecContext(ctx, `
INSERT INTO teacher_page_permissions (tenant_id, user_id, page, granted_by)
VALUES ($1, $2, $3, NULLIF($4, '')::uuid)`,
			tenantID, userID, page, grantedBy); err != nil {
			return err
		}
	}
	return tx.Commit()
}
