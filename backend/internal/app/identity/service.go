package identity

import (
	"context"
	"errors"
	"github.com/google/uuid"
	"net/mail"
	schooldomain "ots/backend/internal/domain/school"
	"strings"
	"sync"
	"time"

	domain "ots/backend/internal/domain/identity"
	identitydomain "ots/backend/internal/domain/identity"
	platformauth "ots/backend/internal/platform/auth"
)

var ErrInvalidCredentials = errors.New("invalid credentials")

// ErrModuleSuspended: hesabın rolü, askıya alınmış bir modüle bağlı.
var ErrModuleSuspended = errors.New("module suspended")
var ErrWeakPassword = identitydomain.ErrWeakPassword
var ErrCurrentPasswordRequired = errors.New("current password required")
var ErrInvalidCurrentPassword = errors.New("invalid current password")
var ErrUserNotFound = identitydomain.ErrUserNotFound
var ErrInvalidRefreshToken = errors.New("invalid refresh token")
var ErrInvalidResetToken = identitydomain.ErrInvalidResetToken

// ErrPasswordReused: yeni şifre mevcut şifreyle aynı.
var ErrPasswordReused = errors.New("new password equals current password")

// ErrInvalidEmail: şifre sıfırlama isteğindeki e-posta boş ya da biçimce geçersiz.
var ErrInvalidEmail = errors.New("invalid email")

type Repository interface {
	Authenticate(ctx context.Context, email string, password string) (domain.Principal, bool, error)
	SetPassword(ctx context.Context, userID string, newPassword string) (domain.Principal, bool, error)
	GetUserPrincipal(ctx context.Context, userID string) (domain.Principal, bool, error)
	RequestPasswordReset(ctx context.Context, email string) (string, error)
	ResetPasswordWithToken(ctx context.Context, token string, newPassword string) error
	RecordAuthenticationAudit(ctx context.Context, principal domain.Principal, action string, metadata string)
	// VerifyUserPassword verilen şifrenin kullanıcının mevcut şifresi olduğunu doğrular.
	VerifyUserPassword(ctx context.Context, userID string, password string) (bool, error)
	// SessionsValidAfter, kullanıcının bu andan önce üretilmiş token'larının geçersiz olduğu zamanı döner (yoksa sıfır değer).
	SessionsValidAfter(ctx context.Context, userID string) (time.Time, error)
	// RevokeSessions kullanıcının mevcut tüm oturumlarını geçersiz kılar.
	RevokeSessions(ctx context.Context, userID string) error
	// CreateSession yeni bir cihaz oturumu kaydeder.
	CreateSession(ctx context.Context, sessionID, userID, refreshID string) error
	// RotateSession yenileme kimliğini değiştirir. Sunulan kimlik güncel olansa nextRefreshID yazılır ve döner.
	// Bir önceki kimlik kısa bir süre (grace) içinde sunulursa güncel kimlik döner (aynı anda iki yenileme isteği).
	// Daha eski bir kimlik sunulursa token çalınmış sayılır: oturum kapatılır ve ok=false döner.
	RotateSession(ctx context.Context, sessionID, userID, presentedRefreshID, nextRefreshID string, grace time.Duration) (refreshID string, ok bool, err error)
	// SessionActive oturumun kapatılmamış olduğunu söyler.
	SessionActive(ctx context.Context, sessionID string) (bool, error)
	// RevokeSession tek bir cihaz oturumunu kapatır.
	RevokeSession(ctx context.Context, sessionID, userID string) error
}

type Service struct {
	repo  Repository
	jwt   *platformauth.JWT
	clock func() time.Time

	sessionMu    sync.Mutex
	sessionCache map[string]sessionState

	// İki adımlı doğrulama (bkz. two_factor.go). twoFactor nil ise özellik kapalıdır.
	twoFactor         TwoFactorStore
	twoFactorKey      []byte
	twoFactorRequired map[domain.Role]bool
	// sendTwoFactorCode doğrulama kodunu e-postayla yollar; twoFactorMailReady gönderimin
	// yapılandırılmış olup olmadığını söyler. İkisi de nil ise e-posta yöntemi sunulmaz.
	sendTwoFactorCode  func(ctx context.Context, email string, code string) error
	twoFactorMailReady func(ctx context.Context) bool

	// sendPasswordReset sıfırlama bağlantısını kullanıcıya e-postayla yollar (nil ise gönderim kapalı).
	sendPasswordReset func(ctx context.Context, email string, token string) error
}

// SetPasswordResetSender şifre sıfırlama e-postalarının gönderimini açar.
func (s *Service) SetPasswordResetSender(send func(ctx context.Context, email string, token string) error) {
	s.sendPasswordReset = send
}

// sessionState, her istekte veritabanına gitmemek için kısa süre önbelleklenen oturum durumudur.
type sessionState struct {
	userID     string
	active     bool
	validAfter time.Time
	checkedAt  time.Time
}

// sessionCacheTTL: hesabı pasife alma ya da başkasının şifresini sıfırlama en geç bu süre içinde
// açık oturumlara yansır. Kullanıcının kendi çıkışı ve şifre değişimi anında yansır.
const sessionCacheTTL = 5 * time.Second

func NewService(repo Repository, jwt *platformauth.JWT, clock func() time.Time) *Service {
	if clock == nil {
		clock = time.Now
	}
	return &Service{repo: repo, jwt: jwt, clock: clock, sessionCache: map[string]sessionState{}}
}

func (s *Service) Login(ctx context.Context, input domain.LoginInput) (domain.AuthSession, error) {
	email := strings.ToLower(strings.TrimSpace(input.Email))
	if email == "" || strings.TrimSpace(input.Password) == "" {
		return domain.AuthSession{}, ErrInvalidCredentials
	}

	principal, ok, err := s.repo.Authenticate(ctx, email, input.Password)
	if err != nil {
		return domain.AuthSession{}, err
	}
	if !ok {
		return domain.AuthSession{}, ErrInvalidCredentials
	}
	// Giriş kapıları ayrıdır: süper admin yalnızca yönetim kapısından, diğer roller yalnızca
	// okul kapısından girer. Yanlış kapıda hesabın varlığı sızmasın diye aynı hata döner.
	adminPortal := strings.TrimSpace(input.Portal) == domain.LoginPortalAdmin
	if adminPortal != (principal.Role == domain.RoleSuperAdmin) {
		s.repo.RecordAuthenticationAudit(ctx, principal, "auth.login_wrong_portal", "{}")
		return domain.AuthSession{}, ErrInvalidCredentials
	}
	// Rehberlik ve şoför gibi tek modüle bağlı roller, modül askıdayken giremez.
	if schooldomain.IsRoleSuspended(string(principal.Role)) {
		s.repo.RecordAuthenticationAudit(ctx, principal, "auth.login_suspended_module", "{}")
		return domain.AuthSession{}, ErrModuleSuspended
	}
	if err := s.applyTwoFactor(ctx, &principal); err != nil {
		return domain.AuthSession{}, err
	}
	// İki adımlı doğrulama kuruluysa oturum henüz açılmaz; kod adımı için kısa ömürlü ara token döner.
	if principal.TwoFactorEnabled {
		challenge, err := s.jwt.IssueTwoFactorChallenge(principal.UserID, s.clock().UTC())
		if err != nil {
			return domain.AuthSession{}, err
		}
		s.repo.RecordAuthenticationAudit(ctx, principal, "auth.login_two_factor_challenge", "{}")
		session := domain.AuthSession{TwoFactorRequired: true, ChallengeToken: challenge, TwoFactorMethod: domain.TwoFactorMethodTOTP}
		if record, err := s.twoFactor.TwoFactorRecord(ctx, principal.UserID); err == nil && record.Method == domain.TwoFactorMethodEmail {
			session.TwoFactorMethod = domain.TwoFactorMethodEmail
			session.TwoFactorEmail = maskEmail(record.Email)
			// Gönderim başarısız olsa da giriş adımı açılır: kullanıcı yeniden isteyebilir ya da yedek kod girer.
			_ = s.deliverTwoFactorEmailCode(ctx, principal.UserID, record, false)
		}
		return session, nil
	}
	s.repo.RecordAuthenticationAudit(ctx, principal, "auth.login", "{}")

	return s.startSession(ctx, principal)
}

func (s *Service) Refresh(ctx context.Context, input domain.RefreshInput) (domain.AuthSession, error) {
	token := strings.TrimSpace(input.RefreshToken)
	if token == "" {
		return domain.AuthSession{}, ErrInvalidRefreshToken
	}

	claims, err := s.jwt.ParseRefresh(token)
	if err != nil {
		return domain.AuthSession{}, ErrInvalidRefreshToken
	}

	principal, ok, err := s.repo.GetUserPrincipal(ctx, claims.Subject)
	if err != nil {
		return domain.AuthSession{}, err
	}
	if !ok || schooldomain.IsRoleSuspended(string(principal.Role)) {
		return domain.AuthSession{}, ErrInvalidRefreshToken
	}
	// Oturum kimliği taşımayan (eski sürümden kalma) token'lar kabul edilmez.
	if claims.SessionID == "" || claims.ID == "" || claims.IssuedAt == nil {
		return domain.AuthSession{}, ErrInvalidRefreshToken
	}
	// Tüm cihazlardan çıkış ya da şifre değişiminden önce üretilmiş yenileme token'ı kullanılamaz.
	if !s.SessionValid(ctx, principal.UserID, claims.SessionID, claims.IssuedAt.Time) {
		return domain.AuthSession{}, ErrInvalidRefreshToken
	}
	// Yenileme token'ı tek kullanımlıktır: her yenilemede kimliği değişir.
	refreshID, ok, err := s.repo.RotateSession(ctx, claims.SessionID, principal.UserID, claims.ID, uuid.NewString(), refreshGrace)
	if err != nil {
		return domain.AuthSession{}, err
	}
	if !ok {
		s.forgetSession(claims.SessionID)
		return domain.AuthSession{}, ErrInvalidRefreshToken
	}
	principal.SessionID = claims.SessionID
	if err := s.applyTwoFactor(ctx, &principal); err != nil {
		return domain.AuthSession{}, err
	}
	return s.issueSession(principal, refreshID)
}

// CheckCurrentPassword hassas işlemlerden önce kullanıcının mevcut şifresini doğrular.
func (s *Service) CheckCurrentPassword(ctx context.Context, userID string, password string) error {
	if strings.TrimSpace(password) == "" {
		return ErrCurrentPasswordRequired
	}
	ok, err := s.repo.VerifyUserPassword(ctx, userID, password)
	if err != nil {
		return err
	}
	if !ok {
		return ErrInvalidCurrentPassword
	}
	return nil
}

// refreshGrace: aynı cihazdan neredeyse aynı anda gelen iki yenileme isteği (ör. iki sekme) oturumu düşürmesin.
const refreshGrace = 60 * time.Second

// Logout yalnızca isteği yapan cihazın oturumunu kapatır; diğer cihazlar açık kalır.
func (s *Service) Logout(ctx context.Context) error {
	principal, ok := domain.PrincipalFromContext(ctx)
	if !ok || principal.UserID == "" || principal.SessionID == "" {
		return nil
	}
	if err := s.repo.RevokeSession(ctx, principal.SessionID, principal.UserID); err != nil {
		return err
	}
	s.forgetSession(principal.SessionID)
	return nil
}

// LogoutAll kullanıcının tüm cihazlardaki oturumlarını kapatır.
func (s *Service) LogoutAll(ctx context.Context) error {
	principal, ok := domain.PrincipalFromContext(ctx)
	if !ok || principal.UserID == "" {
		return nil
	}
	if err := s.repo.RevokeSessions(ctx, principal.UserID); err != nil {
		return err
	}
	s.forgetUser(principal.UserID)
	return nil
}

// SessionValid, token'ın hâlâ geçerli bir oturuma ait olup olmadığını söyler: hesap aktif olmalı, cihaz
// oturumu kapatılmamış olmalı ve token son "tüm cihazlardan çıkış"/şifre değişiminden sonra üretilmiş
// olmalıdır. Oturum kimliği taşımayan eski token'lar ve veritabanı hatası reddedilir.
func (s *Service) SessionValid(ctx context.Context, userID string, sessionID string, issuedAt time.Time) bool {
	if sessionID == "" {
		return false
	}
	now := s.clock()
	s.sessionMu.Lock()
	state, cached := s.sessionCache[sessionID]
	s.sessionMu.Unlock()
	if cached && state.userID != userID {
		return false
	}
	if !cached || now.Sub(state.checkedAt) > sessionCacheTTL {
		_, active, err := s.repo.GetUserPrincipal(ctx, userID)
		if err != nil {
			return false
		}
		if active {
			if active, err = s.repo.SessionActive(ctx, sessionID); err != nil {
				return false
			}
		}
		validAfter, err := s.repo.SessionsValidAfter(ctx, userID)
		if err != nil {
			return false
		}
		state = sessionState{userID: userID, active: active, validAfter: validAfter, checkedAt: now}
		s.sessionMu.Lock()
		if len(s.sessionCache) > 20000 {
			s.sessionCache = map[string]sessionState{}
		}
		s.sessionCache[sessionID] = state
		s.sessionMu.Unlock()
	}
	if !state.active {
		return false
	}
	// Token'daki zaman saniye hassasiyetindedir.
	return state.validAfter.IsZero() || issuedAt.Unix() >= state.validAfter.Unix()
}

func (s *Service) forgetSession(sessionID string) {
	s.sessionMu.Lock()
	delete(s.sessionCache, sessionID)
	s.sessionMu.Unlock()
}

func (s *Service) forgetUser(userID string) {
	s.sessionMu.Lock()
	for sessionID, state := range s.sessionCache {
		if state.userID == userID {
			delete(s.sessionCache, sessionID)
		}
	}
	s.sessionMu.Unlock()
}

func (s *Service) GetPrincipal(ctx context.Context, userID string) (domain.Principal, bool, error) {
	return s.repo.GetUserPrincipal(ctx, userID)
}

func (s *Service) ChangePassword(ctx context.Context, principal domain.Principal, input domain.PasswordChangeInput) (domain.AuthSession, error) {
	password := strings.TrimSpace(input.NewPassword)
	if len(password) < 8 {
		return domain.AuthSession{}, ErrWeakPassword
	}
	// Zorunlu ilk giriş dışında şifre değiştirmek için mevcut şifre gerekir; aksi halde açık bir
	// oturumu ele geçiren kişi şifreyi de değiştirip hesabı kalıcı olarak alabilir.
	// Zorunluluk token'dan değil veritabanından okunur.
	current, found, err := s.repo.GetUserPrincipal(ctx, principal.UserID)
	if err != nil {
		return domain.AuthSession{}, err
	}
	if !found {
		return domain.AuthSession{}, ErrUserNotFound
	}
	if !current.MustChangePassword {
		if err := s.CheckCurrentPassword(ctx, principal.UserID, input.CurrentPassword); err != nil {
			return domain.AuthSession{}, err
		}
	}
	// Yeni şifre mevcut (ilk girişte geçici) şifreyle aynı olamaz; aksi halde zorunlu değişim
	// geçici şifre yeniden girilerek atlatılabilir.
	same, err := s.repo.VerifyUserPassword(ctx, principal.UserID, password)
	if err != nil {
		return domain.AuthSession{}, err
	}
	if same {
		return domain.AuthSession{}, ErrPasswordReused
	}

	updated, ok, err := s.repo.SetPassword(ctx, principal.UserID, password)
	if err != nil {
		return domain.AuthSession{}, err
	}
	if !ok {
		return domain.AuthSession{}, ErrUserNotFound
	}
	if err := s.applyTwoFactor(ctx, &updated); err != nil {
		return domain.AuthSession{}, err
	}

	return s.startSession(ctx, updated)
}

func (s *Service) ForgotPassword(ctx context.Context, input domain.PasswordForgotInput) (domain.PasswordForgotResult, error) {
	email := strings.ToLower(strings.TrimSpace(input.Email))
	if email == "" {
		return domain.PasswordForgotResult{}, ErrInvalidEmail
	}
	// Biçimce geçersiz adres 400 döner; geçerli biçimdeki her adres için yanıt aynıdır (hesap ifşa edilmez).
	if parsed, err := mail.ParseAddress(email); err != nil || parsed.Address != email {
		return domain.PasswordForgotResult{}, ErrInvalidEmail
	}
	token, err := s.repo.RequestPasswordReset(ctx, email)
	if err != nil {
		return domain.PasswordForgotResult{}, err
	}
	result := domain.PasswordForgotResult{
		Message: "Şifre sıfırlama talimatı gönderildi. E-posta kutunuzu kontrol edin.",
	}
	if token != "" {
		result.ResetToken = token
		// Gönderim arka planda yapılır: yanıt süresi hesabın var olup olmadığını ele vermez ve
		// yavaş bir posta sunucusu isteği bekletmez. Hata kullanıcıya gösterilmez, kayda düşer.
		if send := s.sendPasswordReset; send != nil {
			go func() {
				sendCtx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
				defer cancel()
				_ = send(sendCtx, email, token)
			}()
		}
	}
	return result, nil
}

func (s *Service) ResetPassword(ctx context.Context, input domain.PasswordResetInput) error {
	// Bağlantı (token) yoksa şifre gücünden önce bağlantının geçersiz olduğu söylenir.
	if strings.TrimSpace(input.Token) == "" {
		return ErrInvalidResetToken
	}
	password := strings.TrimSpace(input.NewPassword)
	if len(password) < 8 {
		return ErrWeakPassword
	}
	if err := s.repo.ResetPasswordWithToken(ctx, strings.TrimSpace(input.Token), password); err != nil {
		return err
	}
	return nil
}

// startSession yeni bir cihaz oturumu açar (giriş ve şifre değişimi sonrası).
func (s *Service) startSession(ctx context.Context, principal domain.Principal) (domain.AuthSession, error) {
	principal.SessionID = uuid.NewString()
	refreshID := uuid.NewString()
	if err := s.repo.CreateSession(ctx, principal.SessionID, principal.UserID, refreshID); err != nil {
		return domain.AuthSession{}, err
	}
	return s.issueSession(principal, refreshID)
}

func (s *Service) issueSession(principal domain.Principal, refreshID string) (domain.AuthSession, error) {
	pair, err := s.jwt.IssuePair(principal, refreshID, s.clock().UTC())
	if err != nil {
		return domain.AuthSession{}, err
	}
	return domain.AuthSession{
		AccessToken:      pair.AccessToken,
		RefreshToken:     pair.RefreshToken,
		Principal:        principal,
		ExpiresAt:        pair.AccessExpiresAt.Format(time.RFC3339),
		RefreshExpiresAt: pair.RefreshExpiresAt.Format(time.RFC3339),
	}, nil
}
