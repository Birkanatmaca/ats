package middleware

import (
	"context"
	"net/http"

	"ots/backend/internal/domain/delegation"
	"ots/backend/internal/domain/identity"
)

type DelegationLoader interface {
	ListTeacherPages(ctx context.Context, tenantID, userID string) ([]string, error)
}

// DelegatedAccess, müdürün sayfa yetkisi verdiği öğretmenin ya da personelin o sayfanın uçlarını müdür
// yetkisiyle kullanmasını sağlar. Yalnızca öğretmen ve personel rollerinde, yalnızca devredilebilir
// yollarda devreye girer; kimlik (UserID) değişmez, istek "devredilmiş" olarak işaretlenir.
// JWTAuth'tan sonra, rol denetimi yapan her şeyden önce çalışmalıdır.
func DelegatedAccess(loader DelegationLoader) Middleware {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			principal, ok := identity.PrincipalFromContext(r.Context())
			delegable := principal.Role == identity.RoleTeacher || principal.Role == identity.RoleStaff
			if loader == nil || !ok || !delegable || !delegation.CouldGrant(r.Method, r.URL.Path) {
				next.ServeHTTP(w, r)
				return
			}
			pages, err := loader.ListTeacherPages(r.Context(), principal.TenantID, principal.UserID)
			if err != nil || !delegation.Grants(pages, r.Method, r.URL.Path) {
				next.ServeHTTP(w, r)
				return
			}
			ctx := delegation.WithInfo(r.Context(), delegation.Info{OriginalRole: string(principal.Role), Pages: pages})
			principal.Role = identity.RolePrincipal
			principal.Delegated = true
			next.ServeHTTP(w, r.WithContext(identity.WithPrincipal(ctx, principal)))
		})
	}
}
