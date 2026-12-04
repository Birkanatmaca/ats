package identity

import (
	"context"
	"testing"
	"time"

	domain "ots/backend/internal/domain/identity"
	platformauth "ots/backend/internal/platform/auth"
)

func TestLoginRecordsAuthenticationAudit(t *testing.T) {
	repo := &loginAuditRepo{
		principal: domain.Principal{
			UserID:   "user-1",
			TenantID: "tenant-1",
			Role:     domain.RoleTeacher,
			Name:     "Test Teacher",
			Email:    "teacher@example.test",
		},
	}
	service := NewService(repo, platformauth.NewJWT("test-secret", time.Hour, time.Hour), func() time.Time {
		return time.Date(2026, time.June, 5, 9, 0, 0, 0, time.UTC)
	})

	if _, err := service.Login(context.Background(), domain.LoginInput{Email: "teacher@example.test", Password: "valid-password"}); err != nil {
		t.Fatalf("unexpected login error: %v", err)
	}
	if repo.auditAction != "auth.login" {
		t.Fatalf("expected auth.login audit, got %q", repo.auditAction)
	}
	if repo.auditPrincipal.UserID != repo.principal.UserID {
		t.Fatalf("expected audit principal %q, got %q", repo.principal.UserID, repo.auditPrincipal.UserID)
	}
}

type loginAuditRepo struct {
	principal      domain.Principal
	auditPrincipal domain.Principal
	auditAction    string
}

func (r *loginAuditRepo) Authenticate(context.Context, string, string) (domain.Principal, bool, error) {
	return r.principal, true, nil
}

func (r *loginAuditRepo) SetPassword(context.Context, string, string) (domain.Principal, bool, error) {
	return domain.Principal{}, false, nil
}

func (r *loginAuditRepo) GetUserPrincipal(context.Context, string) (domain.Principal, bool, error) {
	return r.principal, true, nil
}

func (r *loginAuditRepo) RequestPasswordReset(context.Context, string) (string, error) {
	return "", nil
}

func (r *loginAuditRepo) ResetPasswordWithToken(context.Context, string, string) error {
	return nil
}

func (r *loginAuditRepo) RecordAuthenticationAudit(_ context.Context, principal domain.Principal, action string, _ string) {
	r.auditPrincipal = principal
	r.auditAction = action
}

func TestLoginPortalsAreSeparate(t *testing.T) {
	newService := func(role domain.Role) *Service {
		repo := &loginAuditRepo{principal: domain.Principal{UserID: "u", TenantID: "t", Role: role, Email: "user@example.test"}}
		return NewService(repo, platformauth.NewJWT("test-secret", time.Hour, time.Hour), time.Now)
	}
	cases := []struct {
		role   domain.Role
		portal string
		ok     bool
	}{
		{domain.RoleSuperAdmin, domain.LoginPortalAdmin, true},
		{domain.RoleSuperAdmin, "", false},
		{domain.RoleTeacher, "", true},
		{domain.RoleTeacher, domain.LoginPortalAdmin, false},
		{domain.RoleStudent, domain.LoginPortalAdmin, false},
	}
	for _, tc := range cases {
		_, err := newService(tc.role).Login(context.Background(), domain.LoginInput{Email: "user@example.test", Password: "valid-password", Portal: tc.portal})
		if tc.ok && err != nil {
			t.Fatalf("role %s portal %q: unexpected error %v", tc.role, tc.portal, err)
		}
		if !tc.ok && err != ErrInvalidCredentials {
			t.Fatalf("role %s portal %q: err = %v, want ErrInvalidCredentials", tc.role, tc.portal, err)
		}
	}
}

func (r *loginAuditRepo) SessionsValidAfter(context.Context, string) (time.Time, error) {
	return time.Time{}, nil
}

func (r *loginAuditRepo) RevokeSessions(context.Context, string) error {
	return nil
}

func (r *loginAuditRepo) CreateSession(context.Context, string, string, string) error { return nil }

func (r *loginAuditRepo) RotateSession(_ context.Context, _, _, _, next string, _ time.Duration) (string, bool, error) {
	return next, true, nil
}

func (r *loginAuditRepo) SessionActive(context.Context, string) (bool, error) { return true, nil }

func (r *loginAuditRepo) RevokeSession(context.Context, string, string) error { return nil }

func (r *loginAuditRepo) VerifyUserPassword(context.Context, string, string) (bool, error) {
	return true, nil
}
