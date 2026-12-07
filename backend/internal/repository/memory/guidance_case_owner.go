package memory

import (
	"context"
	"strings"

	"ots/backend/internal/domain/identity"
)

// IsGuidanceStaff, kullanıcı bu kurumda etkin bir rehber öğretmen mi?
func (s *Store) IsGuidanceStaff(_ context.Context, tenantID, userID string) bool {
	userID = strings.TrimSpace(userID)
	s.mu.RLock()
	defer s.mu.RUnlock()
	for _, user := range s.users {
		if user.ID == userID && user.TenantID == tenantID && user.Role == identity.RoleGuidance {
			return user.Status == "" || user.Status == "active"
		}
	}
	return false
}
