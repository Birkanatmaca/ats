package middleware

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestPathIDsRejectsMalformedIdentifiers(t *testing.T) {
	mux := http.NewServeMux()
	ok := func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusNoContent) }
	mux.HandleFunc("GET /api/v1/students/{id}", ok)
	mux.HandleFunc("GET /api/v1/students/search", ok)
	mux.HandleFunc("GET /api/v1/guardian/students/{studentId}/schedule", ok)
	mux.HandleFunc("GET /api/v1/files/{key...}", ok)
	mux.HandleFunc("GET /api/v1/imports/students/{jobId}", ok)
	handler := PathIDs(mux)

	cases := map[string]int{
		"/api/v1/students/2f1c7c0e-8d0b-4a57-9a3e-0d6c1f2b3a4d":                   http.StatusNoContent,
		"/api/v1/students/search":                                                 http.StatusNoContent,
		"/api/v1/students/abc":                                                    http.StatusBadRequest,
		"/api/v1/students/1'%20OR%20'1'='1":                                       http.StatusBadRequest,
		"/api/v1/guardian/students/not-a-uuid/schedule":                           http.StatusBadRequest,
		"/api/v1/guardian/students/2F1C7C0E-8D0B-4A57-9A3E-0D6C1F2B3A4D/schedule": http.StatusNoContent,
		"/api/v1/files/tenant/x/y.pdf":                                            http.StatusNoContent,
		"/api/v1/imports/students/job-1":                                          http.StatusNoContent,
		"/api/v1/unknown":                                                         http.StatusNotFound,
	}
	for path, want := range cases {
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
		if rec.Code != want {
			t.Errorf("%s: status = %d, want %d", path, rec.Code, want)
		}
	}
}
