package middleware

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"ots/backend/internal/domain/identity"
	platformauth "ots/backend/internal/platform/auth"
)

func TestIsPublicPathIncludesPasswordResetRoutes(t *testing.T) {
	public := []string{
		"/api/v1/auth/password/forgot",
		"/api/v1/auth/password/reset",
	}
	for _, path := range public {
		if !isPublicPath(path) {
			t.Fatalf("expected public path %q", path)
		}
	}
}

func TestIsPublicPathRejectsProtectedRoutes(t *testing.T) {
	if isPublicPath("/api/v1/guidance/notes") {
		t.Fatal("expected guidance notes to require auth")
	}
}

// Geçici şifreyle açılan ve rolü için 2FA zorunlu olan hesap önce şifresini değiştirir, sonra 2FA kurar;
// iki aşamada da başka hiçbir uca erişemez.
func TestFirstLoginThenTwoFactorSetupOrder(t *testing.T) {
	issuer := platformauth.NewJWT("order-test-secret", time.Hour, 24*time.Hour)
	handler := JWTAuth(issuer, nil)(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusNoContent)
	}))
	status := func(principal identity.Principal, path string) int {
		pair, err := issuer.IssuePair(principal, "refresh", time.Now())
		if err != nil {
			t.Fatal(err)
		}
		req := httptest.NewRequest(http.MethodPost, path, nil)
		req.Header.Set("Authorization", "Bearer "+pair.AccessToken)
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, req)
		return rec.Code
	}
	base := identity.Principal{UserID: "u", TenantID: "t", Role: identity.RolePrincipal, SessionID: "s"}

	temporary := base
	temporary.MustChangePassword = true
	temporary.MustSetupTwoFactor = true
	for path, want := range map[string]int{
		"/api/v1/auth/password/first-login": http.StatusNoContent,
		"/api/v1/auth/2fa/setup":            http.StatusForbidden,
		"/api/v1/students":                  http.StatusForbidden,
	} {
		if got := status(temporary, path); got != want {
			t.Fatalf("temporary password session %s: status = %d, want %d", path, got, want)
		}
	}

	needsSetup := base
	needsSetup.MustSetupTwoFactor = true
	for path, want := range map[string]int{
		"/api/v1/auth/2fa":                  http.StatusNoContent,
		"/api/v1/auth/2fa/setup":            http.StatusNoContent,
		"/api/v1/auth/2fa/enable":           http.StatusNoContent,
		"/api/v1/auth/logout":               http.StatusNoContent,
		"/api/v1/auth/2fa/disable":          http.StatusForbidden,
		"/api/v1/auth/password/first-login": http.StatusForbidden,
		"/api/v1/students":                  http.StatusForbidden,
		"/api/v1/users/x/two-factor/reset":  http.StatusForbidden,
	} {
		if got := status(needsSetup, path); got != want {
			t.Fatalf("setup-only session %s: status = %d, want %d", path, got, want)
		}
	}

	if got := status(base, "/api/v1/students"); got != http.StatusNoContent {
		t.Fatalf("ready session blocked: status = %d", got)
	}
}
