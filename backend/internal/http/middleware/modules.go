package middleware

import (
	"net/http"

	"ots/backend/internal/domain/identity"
	"ots/backend/internal/domain/school"
	"ots/backend/internal/platform/httpx"
)

// SuspendedModules askıya alınmış modüllerin uçlarını ve yalnızca o modül için var olan
// rollerin (rehberlik, şoför) oturumlarını kapatır. JWTAuth'tan sonra çalışmalıdır.
func SuspendedModules() Middleware {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if isPublicPath(r.URL.Path) || r.URL.Path == "/api/v1/auth/logout" || r.URL.Path == "/api/v1/auth/logout-all" {
				next.ServeHTTP(w, r)
				return
			}
			if module := school.PathModule(r.URL.Path); module != "" && school.IsModuleSuspended(module) {
				httpx.WriteError(w, http.StatusForbidden, "MODULE_SUSPENDED", "Bu bölüm şu an askıda.", nil)
				return
			}
			if principal, ok := identity.PrincipalFromContext(r.Context()); ok && school.IsRoleSuspended(string(principal.Role)) {
				httpx.WriteError(w, http.StatusForbidden, "MODULE_SUSPENDED", "Bu hesap türü şu an askıda.", nil)
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}
