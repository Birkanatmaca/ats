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

// passwordRepo, şifre değişimi testleri için mevcut şifreyi gerçekten karşılaştıran sahte depodur.
type passwordRepo struct {
	loginAuditRepo
	password string
	setTo    string
}

func (r *passwordRepo) VerifyUserPassword(_ context.Context, _ string, password string) (bool, error) {
	return password == r.password, nil
}

func (r *passwordRepo) SetPassword(_ context.Context, _ string, password string) (domain.Principal, bool, error) {
	r.setTo = password
	r.password = password
	return r.principal, true, nil
}

func TestChangePasswordRejectsReusingCurrentPassword(t *testing.T) {
	newService := func(mustChange bool) (*Service, *passwordRepo) {
		repo := &passwordRepo{password: "Gecici123!"}
		repo.principal = domain.Principal{UserID: "u", TenantID: "t", Role: domain.RoleTeacher, MustChangePassword: mustChange}
		return NewService(repo, platformauth.NewJWT("test-secret", time.Hour, time.Hour), time.Now), repo
	}
	ctx := context.Background()

	// İlk girişte geçici şifre yeniden girilemez.
	service, repo := newService(true)
	_, err := service.ChangePassword(ctx, repo.principal, domain.PasswordChangeInput{NewPassword: "Gecici123!"})
	if err != ErrPasswordReused {
		t.Fatalf("first login reuse: err = %v, want ErrPasswordReused", err)
	}
	if repo.setTo != "" {
		t.Fatalf("password must not be changed on reuse")
	}

	// Normal değişimde de mevcut şifre yeni şifre olamaz.
	service, repo = newService(false)
	_, err = service.ChangePassword(ctx, repo.principal, domain.PasswordChangeInput{CurrentPassword: "Gecici123!", NewPassword: "Gecici123!"})
	if err != ErrPasswordReused {
		t.Fatalf("normal reuse: err = %v, want ErrPasswordReused", err)
	}

	// Farklı şifre kabul edilir.
	service, repo = newService(true)
	if _, err := service.ChangePassword(ctx, repo.principal, domain.PasswordChangeInput{NewPassword: "YeniSifre456!"}); err != nil {
		t.Fatalf("new password: unexpected err %v", err)
	}
	if repo.setTo != "YeniSifre456!" {
		t.Fatalf("password not updated, got %q", repo.setTo)
	}
}

func TestForgotPasswordValidatesEmail(t *testing.T) {
	service := NewService(&loginAuditRepo{}, platformauth.NewJWT("test-secret", time.Hour, time.Hour), time.Now)
	for _, email := range []string{"", "   ", "bozuk"} {
		if _, err := service.ForgotPassword(context.Background(), domain.PasswordForgotInput{Email: email}); err != ErrInvalidEmail {
			t.Errorf("email %q: err = %v, want ErrInvalidEmail", email, err)
		}
	}
	if _, err := service.ForgotPassword(context.Background(), domain.PasswordForgotInput{Email: "veli@ornek.com"}); err != nil {
		t.Errorf("valid email: unexpected err %v", err)
	}
}

func TestResetPasswordMissingTokenIsInvalidToken(t *testing.T) {
	service := NewService(&loginAuditRepo{}, platformauth.NewJWT("test-secret", time.Hour, time.Hour), time.Now)
	if err := service.ResetPassword(context.Background(), domain.PasswordResetInput{}); err != ErrInvalidResetToken {
		t.Fatalf("err = %v, want ErrInvalidResetToken", err)
	}
}
