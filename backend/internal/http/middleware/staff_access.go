package middleware

import (
	"net/http"
	"strings"

	"ots/backend/internal/domain/identity"
	"ots/backend/internal/platform/httpx"
)

// StaffAccess, personel rolünü varsayılan-engelle mantığıyla sınırlar.
//
// Personel (temizlik, yemekhane, güvenlik…) okul verisine erişmez: yalnızca kendi görevleri,
// profili, bildirimleri ve duyurular açıktır. Müdür sayfa yetkisi verdiyse DelegatedAccess
// isteği daha önce müdür rolüne çevirmiştir ve bu katman onu engellemez.
// DelegatedAccess'ten sonra çalışmalıdır.
func StaffAccess() Middleware {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			principal, ok := identity.PrincipalFromContext(r.Context())
			if !ok || principal.Role != identity.RoleStaff || staffMayAccess(r.Method, r.URL.Path) {
				next.ServeHTTP(w, r)
				return
			}
			httpx.WriteError(w, http.StatusForbidden, "FORBIDDEN", "Bu işlem için yetkiniz yok.", nil)
		})
	}
}

func staffMayAccess(method, path string) bool {
	if strings.Contains(path, "..") || strings.Contains(path, "//") {
		return false
	}
	read := method == http.MethodGet || method == http.MethodHead

	switch {
	case method == http.MethodOptions:
		return true
	case strings.HasPrefix(path, "/api/v1/auth/"):
		return true
	case strings.HasPrefix(path, "/api/v1/staff/"):
		return true
	case path == "/api/v1/me", path == "/api/v1/me/pages", path == "/api/v1/tenants/current":
		return read
	case path == "/api/v1/profile":
		return read || method == http.MethodPatch
	case path == "/api/v1/notifications":
		return read
	case strings.HasPrefix(path, "/api/v1/notifications/"):
		return method == http.MethodPatch || method == http.MethodDelete
	case path == "/api/v1/announcements":
		return read
	case strings.HasPrefix(path, "/api/v1/announcements/"):
		rest := strings.TrimPrefix(path, "/api/v1/announcements/")
		if !strings.Contains(rest, "/") {
			return read
		}
		return method == http.MethodPatch && strings.HasSuffix(rest, "/read") && strings.Count(rest, "/") == 1
	case path == "/api/v1/me/notification-preferences":
		return read || method == http.MethodPatch
	case path == "/api/v1/me/device-tokens":
		return read || method == http.MethodPost || method == http.MethodDelete
	case path == "/api/v1/support/tickets":
		return read || method == http.MethodPost
	default:
		return false
	}
}
