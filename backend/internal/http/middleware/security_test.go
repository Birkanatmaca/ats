package middleware

import (
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestBodyLimitRejectsOversizedBody(t *testing.T) {
	handler := BodyLimit(16, 64)(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if _, err := io.ReadAll(r.Body); err != nil {
			w.WriteHeader(http.StatusRequestEntityTooLarge)
			return
		}
		w.WriteHeader(http.StatusOK)
	}))
	cases := []struct {
		path string
		size int
		want int
	}{
		{"/api/v1/auth/login", 10, http.StatusOK},
		{"/api/v1/auth/login", 40, http.StatusRequestEntityTooLarge},
		{"/api/v1/files/upload", 40, http.StatusOK},
		{"/api/v1/files/upload", 100, http.StatusRequestEntityTooLarge},
	}
	for _, tc := range cases {
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, tc.path, strings.NewReader(strings.Repeat("a", tc.size))))
		if rec.Code != tc.want {
			t.Errorf("%s with %d bytes: got %d, want %d", tc.path, tc.size, rec.Code, tc.want)
		}
	}
}

func TestSecurityHeaders(t *testing.T) {
	handler := SecurityHeaders()(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {}))
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/v1/me", nil))
	for name, want := range map[string]string{"X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Cache-Control": "no-store"} {
		if got := rec.Header().Get(name); got != want {
			t.Errorf("%s = %q, want %q", name, got, want)
		}
	}
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/v1/files/public/x.png", nil))
	if rec.Header().Get("Cache-Control") != "" {
		t.Error("file responses must stay cacheable")
	}
}
