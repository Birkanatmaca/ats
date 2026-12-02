package memory

import (
	"context"

	"ots/backend/internal/domain/delegation"
)

func teacherPagesKey(tenantID, userID string) string {
	return tenantID + "|" + userID
}

func (s *Store) ListTeacherPages(_ context.Context, tenantID, userID string) ([]string, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return append([]string(nil), s.teacherPages[teacherPagesKey(tenantID, userID)]...), nil
}

func (s *Store) SetTeacherPages(_ context.Context, tenantID, userID, _ string, pages []string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.teacherPages == nil {
		s.teacherPages = map[string][]string{}
	}
	s.teacherPages[teacherPagesKey(tenantID, userID)] = delegation.Normalize(pages)
	return nil
}
