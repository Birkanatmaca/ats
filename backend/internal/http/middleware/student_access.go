package middleware

import (
	"net/http"
	"strings"

	"ots/backend/internal/domain/identity"
	"ots/backend/internal/platform/httpx"
)

// StudentAccess, öğrenci rolünü varsayılan-engelle mantığıyla sınırlar.
//
// Mevcut uçların çoğu "kimliği doğrulanmış her kullanıcı" varsayımıyla yazıldı
// (öğrenci listesi, gözlemler, sınıflar vb.). Öğrenci hesabının bu uçlara
// ulaşmaması için yalnızca aşağıdaki izin listesi geçirilir; yeni eklenen her uç
// açıkça listeye alınmadıkça öğrenciye kapalıdır.
func StudentAccess() Middleware {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			principal, ok := identity.PrincipalFromContext(r.Context())
			if !ok || principal.Role != identity.RoleStudent || studentMayAccess(r.Method, r.URL.Path) {
				next.ServeHTTP(w, r)
				return
			}
			httpx.WriteError(w, http.StatusForbidden, "FORBIDDEN", "Bu işlem için yetkiniz yok.", nil)
		})
	}
}

func studentMayAccess(method, path string) bool {
	// "/api/v1/x/../y" gibi yollarla izin listesinin aşılmasını engelle.
	if strings.Contains(path, "..") || strings.Contains(path, "//") {
		return false
	}
	read := method == http.MethodGet || method == http.MethodHead

	switch {
	case method == http.MethodOptions:
		return true
	case strings.HasPrefix(path, "/api/v1/auth/"):
		return true
	case strings.HasPrefix(path, "/api/v1/student/"):
		return true
	case path == "/api/v1/me", path == "/api/v1/tenants/current":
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
	default:
		return false
	}
}
