package middleware

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"ots/backend/internal/domain/identity"
	"ots/backend/internal/domain/school"
)

func TestSuspendedModulesBlocksPathsAndRoles(t *testing.T) {
	school.SetSuspendedModules([]string{"guidance", "transport"})
	t.Cleanup(func() { school.SetSuspendedModules(nil) })

	handler := SuspendedModules()(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))

	cases := []struct {
		name string
		path string
		role identity.Role
		want int
	}{
		{"rehberlik ucu müdüre de kapalı", "/api/v1/guidance/notes", identity.RolePrincipal, http.StatusForbidden},
		{"servis ucu kapalı", "/api/v1/services/routes", identity.RolePrincipal, http.StatusForbidden},
		{"veli servis ucu kapalı", "/api/v1/guardian/students/s1/service/live", identity.RoleGuardian, http.StatusForbidden},
		{"veli rehberlik ucu kapalı", "/api/v1/guardian/students/s1/guidance-updates", identity.RoleGuardian, http.StatusForbidden},
		{"şoför hiçbir uca erişemez", "/api/v1/me", identity.RoleDriver, http.StatusForbidden},
		{"rehber hiçbir uca erişemez", "/api/v1/academic/exams", identity.RoleGuidance, http.StatusForbidden},
		{"öğretmen etkilenmez", "/api/v1/academic/exams", identity.RoleTeacher, http.StatusOK},
		{"veli diğer uçlarda etkilenmez", "/api/v1/guardian/students/s1/homework", identity.RoleGuardian, http.StatusOK},
		{"giriş ucu açık", "/api/v1/auth/login", "", http.StatusOK},
	}
	for _, tc := range cases {
		req := httptest.NewRequest(http.MethodGet, tc.path, nil)
		if tc.role != "" {
			req = req.WithContext(identity.WithPrincipal(req.Context(), identity.Principal{UserID: "u", TenantID: "t", Role: tc.role}))
		}
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, req)
		if rec.Code != tc.want {
			t.Errorf("%s: %s → %d, beklenen %d", tc.name, tc.path, rec.Code, tc.want)
		}
	}

	// Askı kalkınca her şey geri açılır.
	school.SetSuspendedModules([]string{"none"})
	req := httptest.NewRequest(http.MethodGet, "/api/v1/guidance/notes", nil)
	req = req.WithContext(identity.WithPrincipal(req.Context(), identity.Principal{UserID: "u", TenantID: "t", Role: identity.RoleGuidance}))
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("askı kalkınca rehberlik açılmalıydı: %d", rec.Code)
	}
}
