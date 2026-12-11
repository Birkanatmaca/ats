package middleware

import (
	"context"
	"net/http"
	"strings"
	"time"

	"ots/backend/internal/domain/identity"
	platformauth "ots/backend/internal/platform/auth"
	"ots/backend/internal/platform/httpx"
)

// SessionChecker, token'ın iptal edilmemiş bir oturuma ve aktif bir hesaba ait olduğunu doğrular.
type SessionChecker interface {
	SessionValid(ctx context.Context, userID string, sessionID string, issuedAt time.Time) bool
}

// JWTAuth token'ı doğrular. checker verilirse çıkış yapılmış, şifresi değişmiş ya da pasife alınmış
// hesapların token'ları süresi dolmadan da reddedilir.
func JWTAuth(jwtIssuer *platformauth.JWT, checker SessionChecker) Middleware {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if isPublicPath(r.URL.Path) {
				next.ServeHTTP(w, r)
				return
			}

			token := bearerToken(r.Header.Get("Authorization"))
			if token == "" {
				httpx.WriteError(w, http.StatusUnauthorized, "UNAUTHENTICATED", "Geçerli oturum tokenı bulunamadı.", nil)
				return
			}

			claims, err := jwtIssuer.ParseAccess(token)
			if err != nil {
				httpx.WriteError(w, http.StatusUnauthorized, "UNAUTHENTICATED", "Geçerli oturum tokenı bulunamadı.", nil)
				return
			}

			principal := platformauth.PrincipalFromClaims(claims)
			if principal.UserID == "" || principal.TenantID == "" || principal.Role == "" {
				httpx.WriteError(w, http.StatusUnauthorized, "UNAUTHENTICATED", "Token içinde geçersiz kullanıcı bilgisi.", nil)
				return
			}

			if checker != nil {
				if claims.IssuedAt == nil || !checker.SessionValid(r.Context(), principal.UserID, principal.SessionID, claims.IssuedAt.Time) {
					httpx.WriteError(w, http.StatusUnauthorized, "UNAUTHENTICATED", "Oturum sonlandırılmış. Lütfen yeniden giriş yapın.", nil)
					return
				}
			}

			// Geçici şifreyle giriş yapan hesap, şifresini değiştirene kadar başka hiçbir uca erişemez.
			// Böylece ele geçirilmiş bir geçici şifre, ekrandaki yönlendirme atlanarak kullanılamaz.
			if principal.MustChangePassword && !allowedBeforePasswordChange(r.URL.Path) {
				httpx.WriteError(w, http.StatusForbidden, "PASSWORD_CHANGE_REQUIRED", "Devam etmek için önce şifrenizi değiştirin.", nil)
				return
			}

			// Rolü için iki adımlı doğrulama zorunlu olan hesap, kurulumu bitirene kadar yalnızca
			// kurulum uçlarına erişebilir. Sıra önce şifrededir: geçici şifreli hesap yukarıdaki
			// denetimden geçip şifresini değiştirir, kurulum ondan sonra istenir.
			if principal.MustSetupTwoFactor && !principal.MustChangePassword && !allowedBeforeTwoFactorSetup(r.URL.Path) {
				httpx.WriteError(w, http.StatusForbidden, "TWO_FACTOR_SETUP_REQUIRED", "Devam etmek için önce iki adımlı doğrulamayı kurun.", nil)
				return
			}

			next.ServeHTTP(w, r.WithContext(identity.WithPrincipal(r.Context(), principal)))
		})
	}
}

func isPublicPath(path string) bool {
	switch path {
	case "/healthz", "/api/v1/system/status", "/api/v1/auth/login", "/api/v1/auth/refresh",
		"/api/v1/auth/password/forgot", "/api/v1/auth/password/reset", "/api/v1/auth/2fa/verify", "/api/v1/auth/2fa/resend":
		return true
	default:
		return strings.HasPrefix(path, "/api/v1/files/public/")
	}
}

func allowedBeforePasswordChange(path string) bool {
	switch path {
	case "/api/v1/me", "/api/v1/auth/logout", "/api/v1/auth/logout-all", "/api/v1/auth/password/first-login":
		return true
	default:
		return false
	}
}

func allowedBeforeTwoFactorSetup(path string) bool {
	switch path {
	case "/api/v1/me", "/api/v1/auth/logout", "/api/v1/auth/logout-all",
		"/api/v1/auth/2fa", "/api/v1/auth/2fa/setup", "/api/v1/auth/2fa/enable", "/api/v1/auth/2fa/send-code":
		return true
	default:
		return false
	}
}

func bearerToken(value string) string {
	value = strings.TrimSpace(value)
	if value == "" {
		return ""
	}
	const prefix = "Bearer "
	if len(value) > len(prefix) && strings.EqualFold(value[:len(prefix)], prefix) {
		return strings.TrimSpace(value[len(prefix):])
	}
	return value
}
