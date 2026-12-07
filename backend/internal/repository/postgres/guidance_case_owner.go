package postgres

import (
	"context"
	"strings"

	"github.com/google/uuid"
)

// IsGuidanceStaff, kullanıcı bu kurumda etkin üyeliği olan bir rehber öğretmen mi?
// Rehberlik vakasının sorumlusu yalnızca rehber öğretmen olabilir.
func (s *Store) IsGuidanceStaff(ctx context.Context, tenantID, userID string) bool {
	userID = strings.TrimSpace(userID)
	if _, err := uuid.Parse(userID); err != nil {
		return false
	}
	if _, err := uuid.Parse(strings.TrimSpace(tenantID)); err != nil {
		return false
	}
	var exists bool
	err := s.db.QueryRowContext(ctx, `
SELECT EXISTS (
	SELECT 1
	FROM users u
	JOIN tenant_memberships tm ON tm.user_id = u.id AND tm.tenant_id = $1::uuid AND tm.status = 'active'
	JOIN user_roles ur ON ur.user_id = u.id AND ur.tenant_id = tm.tenant_id
	JOIN roles r ON r.id = ur.role_id AND r.code = 'guidance'
	WHERE u.id = $2::uuid AND u.is_active
)`, tenantID, userID).Scan(&exists)
	return err == nil && exists
}
