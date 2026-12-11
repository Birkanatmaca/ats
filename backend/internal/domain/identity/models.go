package identity

import (
	"context"
	"errors"
	"time"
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
	// TwoFactorEnabled: hesapta iki adımlı doğrulama kurulu ve onaylı.
	TwoFactorEnabled bool `json:"twoFactorEnabled"`
	// MustSetupTwoFactor: rol için iki adımlı doğrulama zorunlu ama henüz kurulmamış. Kurulana kadar
	// hesap başka hiçbir uca erişemez (bkz. middleware.JWTAuth).
	MustSetupTwoFactor bool `json:"mustSetupTwoFactor"`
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
	// TwoFactorRequired: şifre doğru, ama oturum açılmadı; ChallengeToken ile birlikte doğrulama
	// kodu gönderilmelidir (POST /auth/2fa/verify). Bu durumda token alanları boştur.
	TwoFactorRequired bool   `json:"twoFactorRequired,omitempty"`
	ChallengeToken    string `json:"challengeToken,omitempty"`
	// TwoFactorMethod: kodun nereden geleceği ("totp" ya da "email"). E-postada TwoFactorEmail,
	// kodun gönderildiği adresin maskelenmiş halidir.
	TwoFactorMethod string `json:"twoFactorMethod,omitempty"`
	TwoFactorEmail  string `json:"twoFactorEmail,omitempty"`
}

// İki adımlı doğrulama yöntemleri.
const (
	TwoFactorMethodTOTP  = "totp"
	TwoFactorMethodEmail = "email"
)

// TwoFactorSetupInput kurulumu başlatır. Method boşsa doğrulama uygulaması (totp) seçilir.
// Email yalnızca e-posta yönteminde kullanılır; boşsa hesabın giriş adresi alınır.
type TwoFactorSetupInput struct {
	Method string `json:"method,omitempty"`
	Email  string `json:"email,omitempty"`
}

// TwoFactorChallengeInput giriş sırasında kodun yeniden gönderilmesini ister.
type TwoFactorChallengeInput struct {
	ChallengeToken string `json:"challengeToken"`
}

// TwoFactorVerifyInput girişin ikinci adımıdır. Code 6 haneli kod ya da bir yedek koddur.
type TwoFactorVerifyInput struct {
	ChallengeToken string `json:"challengeToken"`
	Code           string `json:"code"`
}

// TwoFactorCodeInput kurulumu onaylarken ya da 2FA ayarını değiştirirken gönderilir.
type TwoFactorCodeInput struct {
	Code            string `json:"code"`
	CurrentPassword string `json:"currentPassword,omitempty"`
}

// TwoFactorStatus hesabın iki adımlı doğrulama durumudur.
type TwoFactorStatus struct {
	Enabled bool `json:"enabled"`
	// Required: rol için zorunlu; kullanıcı kapatamaz.
	Required          bool `json:"required"`
	RecoveryCodesLeft int  `json:"recoveryCodesLeft"`
	// Method: açık (ya da kurulumu süren) yöntem. Email: e-posta yönteminde maskelenmiş adres.
	Method string `json:"method,omitempty"`
	Email  string `json:"email,omitempty"`
	// EmailAvailable: e-posta gönderimi yapılandırılmış; e-posta yöntemi seçilebilir.
	EmailAvailable bool `json:"emailAvailable"`
}

// TwoFactorSetup kurulum için doğrulama uygulamasına girilecek bilgilerdir.
type TwoFactorSetup struct {
	Method     string `json:"method"`
	Secret     string `json:"secret,omitempty"`
	OtpauthURL string `json:"otpauthUrl,omitempty"`
	// Email: e-posta yönteminde kodun gönderildiği adres (maskelenmiş).
	Email string `json:"email,omitempty"`
}

// TwoFactorEnabledResult kurulum onaylandığında döner. Yedek kodlar yalnızca bu yanıtta görünür.
type TwoFactorEnabledResult struct {
	RecoveryCodes []string    `json:"recoveryCodes"`
	Session       AuthSession `json:"session"`
}

// TwoFactorRecord bir hesabın saklanan iki adımlı doğrulama kaydıdır.
type TwoFactorRecord struct {
	// SecretSealed gizli anahtarın şifrelenmiş hali; boşsa kurulum başlamamıştır.
	SecretSealed string
	// Confirmed: kullanıcı ilk kodu girerek kurulumu onayladı.
	Confirmed bool
	// Exempt: tanıtım (demo) hesapları gibi, rolü zorunlu olsa da 2FA istenmeyen hesaplar.
	Exempt bool
	// Method "totp" ya da "email"; kayıt yoksa boştur.
	Method string
	// Email: e-posta yönteminde kodların gönderildiği adres.
	Email string
	// EmailCodeSentAt: son e-posta kodunun gönderildiği an (yoksa sıfır değer).
	EmailCodeSentAt time.Time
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
