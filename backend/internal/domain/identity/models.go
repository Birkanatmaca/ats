package identity

import (
	"context"
	"errors"
)

type Role string

const (
	RoleSuperAdmin  Role = "super_admin"
	RoleSystemAdmin Role = "system_admin"
	RolePrincipal   Role = "principal"
	RoleGuidance    Role = "guidance"
	RoleTeacher     Role = "teacher"
	RoleDriver      Role = "driver"
	// RoleStaff: öğretmen dışındaki okul personeli (temizlik, yemekhane, güvenlik…).
	RoleStaff    Role = "staff"
	RoleGuardian Role = "guardian"
	RoleStudent  Role = "student"
)

type Principal struct {
	UserID             string `json:"userId"`
	TenantID           string `json:"tenantId"`
	Role               Role   `json:"role"`
	Name               string `json:"name"`
	Email              string `json:"email,omitempty"`
	MustChangePassword bool   `json:"mustChangePassword"`
	// Delegated: istek, müdürün öğretmene devrettiği bir sayfa yetkisiyle müdür rolünde yürütülüyor.
	// Token'da taşınmaz; her istekte DelegatedAccess ara katmanı belirler.
	Delegated bool `json:"-"`
	// SessionID: token'ın ait olduğu cihaz oturumu. Çıkışta yalnızca bu oturum kapatılır.
	SessionID string `json:"-"`
}

// LoginPortalAdmin, platform yönetimi giriş kapısıdır (web: /securityadmin).
const LoginPortalAdmin = "admin"

type LoginInput struct {
	Email    string `json:"email"`
	Password string `json:"password"`
	// Portal girişin yapıldığı kapıdır. Süper admin yalnızca "admin" kapısından,
	// diğer tüm roller yalnızca okul kapısından (boş değer) giriş yapabilir.
	Portal string `json:"portal,omitempty"`
}

type PasswordChangeInput struct {
	NewPassword string `json:"newPassword"`
	// CurrentPassword, hesap "ilk girişte şifre değiştir" durumunda değilse zorunludur.
	CurrentPassword string `json:"currentPassword,omitempty"`
}

type PasswordForgotInput struct {
	Email string `json:"email"`
}

type PasswordResetInput struct {
	Token       string `json:"token"`
	NewPassword string `json:"newPassword"`
}

type PasswordForgotResult struct {
	Message string `json:"message"`
	// Dev/demo ortamında sıfırlama bağlantısı önizlemesi (production'da e-posta ile gider).
	ResetToken string `json:"resetToken,omitempty"`
}

var ErrInvalidResetToken = errors.New("invalid reset token")
var ErrWeakPassword = errors.New("weak password")
var ErrUserNotFound = errors.New("user not found")

type AuthSession struct {
	AccessToken      string    `json:"accessToken"`
	RefreshToken     string    `json:"refreshToken"`
	Principal        Principal `json:"principal"`
	ExpiresAt        string    `json:"expiresAt"`
	RefreshExpiresAt string    `json:"refreshExpiresAt,omitempty"`
}

type RefreshInput struct {
	RefreshToken string `json:"refreshToken"`
}

type contextKey string

const principalContextKey contextKey = "principal"

func WithPrincipal(ctx context.Context, principal Principal) context.Context {
	return context.WithValue(ctx, principalContextKey, principal)
}

func PrincipalFromContext(ctx context.Context) (Principal, bool) {
	principal, ok := ctx.Value(principalContextKey).(Principal)
	return principal, ok
}
