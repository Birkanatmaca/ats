package middleware

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"ots/backend/internal/domain/identity"
)

func TestStudentMayAccessAllowlist(t *testing.T) {
	cases := []struct {
		method string
		path   string
		want   bool
	}{
		{http.MethodGet, "/api/v1/student/me", true},
		{http.MethodPost, "/api/v1/student/homework/hw-1/submit", true},
		{http.MethodGet, "/api/v1/me", true},
		{http.MethodGet, "/api/v1/announcements", true},
		{http.MethodGet, "/api/v1/announcements/a1", true},
		{http.MethodPatch, "/api/v1/announcements/a1/read", true},
		{http.MethodPatch, "/api/v1/notifications/n1/read", true},
		{http.MethodPost, "/api/v1/auth/logout", true},

		{http.MethodGet, "/api/v1/students", false},
		{http.MethodGet, "/api/v1/observations", false},
		{http.MethodGet, "/api/v1/classes", false},
		{http.MethodGet, "/api/v1/homework/assignments", false},
		{http.MethodPost, "/api/v1/announcements", false},
		{http.MethodPost, "/api/v1/announcements/a1/publish", false},
		{http.MethodDelete, "/api/v1/announcements/a1", false},
		{http.MethodGet, "/api/v1/guardian/me/students", false},
		{http.MethodGet, "/api/v1/principal/student-accounts", false},
		{http.MethodPost, "/api/v1/ai/messages", false},
		{http.MethodGet, "/api/v1/files/some/key", false},
		{http.MethodGet, "/api/v1/student/../students", false},
		{http.MethodGet, "/api/v1/studentx", false},
	}
	for _, tc := range cases {
		if got := studentMayAccess(tc.method, tc.path); got != tc.want {
			t.Errorf("studentMayAccess(%s %s) = %v, want %v", tc.method, tc.path, got, tc.want)
		}
	}
}

func TestStudentAccessOnlyRestrictsStudents(t *testing.T) {
	next := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusOK) })
	handler := StudentAccess()(next)

	call := func(role identity.Role, path string) int {
		req := httptest.NewRequest(http.MethodGet, path, nil)
		req = req.WithContext(identity.WithPrincipal(req.Context(), identity.Principal{UserID: "u", TenantID: "t", Role: role}))
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, req)
		return rec.Code
	}

	if code := call(identity.RoleStudent, "/api/v1/students"); code != http.StatusForbidden {
		t.Fatalf("student on /students = %d, want 403", code)
	}
	if code := call(identity.RoleStudent, "/api/v1/student/me"); code != http.StatusOK {
		t.Fatalf("student on /student/me = %d, want 200", code)
	}
	if code := call(identity.RoleTeacher, "/api/v1/students"); code != http.StatusOK {
		t.Fatalf("teacher on /students = %d, want 200", code)
	}
}
