package identity

import (
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"math/big"
	"net/mail"
	"strings"
	"time"

	domain "ots/backend/internal/domain/identity"
	schooldomain "ots/backend/internal/domain/school"
	"ots/backend/internal/platform/totp"
)

// twoFactorIssuer doğrulama uygulamasında hesabın yanında görünen addır.
const twoFactorIssuer = "OGTA"

const (
	// twoFactorEmailCodeTTL e-postayla gönderilen kodun geçerlilik süresidir.
	twoFactorEmailCodeTTL = 10 * time.Minute
	// twoFactorEmailResendAfter aynı hesaba iki kod gönderimi arasındaki en kısa süredir.
	twoFactorEmailResendAfter = time.Minute
)

var (
	// ErrTwoFactorUnavailable: özellik bu kurulumda yapılandırılmamış.
	ErrTwoFactorUnavailable = errors.New("two factor unavailable")
	// ErrInvalidTwoFactorCode: kod yanlış, süresi geçmiş ya da daha önce kullanılmış.
	ErrInvalidTwoFactorCode = errors.New("invalid two factor code")
	// ErrInvalidTwoFactorChallenge: ara token geçersiz ya da süresi dolmuş; girişe baştan başlanmalı.
	ErrInvalidTwoFactorChallenge = errors.New("invalid two factor challenge")
	ErrTwoFactorAlreadyEnabled   = errors.New("two factor already enabled")
	ErrTwoFactorNotEnabled       = errors.New("two factor not enabled")
	// ErrTwoFactorSetupNotStarted: onaylanacak bir kurulum yok.
	ErrTwoFactorSetupNotStarted = errors.New("two factor setup not started")
	// ErrTwoFactorMandatory: rol için zorunlu olduğundan kapatılamaz.
	ErrTwoFactorMandatory = errors.New("two factor mandatory for role")
	// ErrTwoFactorResetForbidden: bu kullanıcının 2FA'sını sıfırlama yetkisi yok.
	ErrTwoFactorResetForbidden = errors.New("two factor reset forbidden")
	// ErrTwoFactorEmailUnavailable: e-posta gönderimi yapılandırılmamış ya da ileti gönderilemedi.
	ErrTwoFactorEmailUnavailable = errors.New("two factor email unavailable")
	// ErrInvalidTwoFactorEmail: kod gönderilecek adres geçerli değil.
	ErrInvalidTwoFactorEmail = errors.New("invalid two factor email")
	// ErrTwoFactorCodeRecentlySent: az önce kod gönderildi; yenisi için biraz beklenmeli.
	ErrTwoFactorCodeRecentlySent = errors.New("two factor code recently sent")
	// ErrTwoFactorNotEmail: hesap e-posta yöntemini kullanmıyor; gönderilecek kod yok.
	ErrTwoFactorNotEmail = errors.New("two factor method is not email")
)

// TwoFactorStore iki adımlı doğrulama kayıtlarını saklar.
type TwoFactorStore interface {
	TwoFactorRecord(ctx context.Context, userID string) (domain.TwoFactorRecord, error)
	// SaveTwoFactorPending onaylanmamış yeni bir gizli anahtar yazar (varsa önceki onaysız kaydın yerine).
	SaveTwoFactorPending(ctx context.Context, userID string, secretSealed string) error
	// ConfirmTwoFactor kurulumu onaylar, kullanılan zaman dilimini ve yedek kod özetlerini yazar.
	ConfirmTwoFactor(ctx context.Context, userID string, usedStep int64, recoveryHashes []string) error
	// MarkTwoFactorStep zaman dilimini "kullanıldı" olarak işaretler. Aynı ya da daha eski bir dilim
	// daha önce kullanıldıysa false döner (aynı kod ikinci kez kabul edilmez).
	MarkTwoFactorStep(ctx context.Context, userID string, step int64) (bool, error)
	// UseTwoFactorRecoveryCode kullanılmamış bir yedek kodu tüketir.
	UseTwoFactorRecoveryCode(ctx context.Context, userID string, codeHash string) (bool, error)
	ReplaceTwoFactorRecoveryCodes(ctx context.Context, userID string, recoveryHashes []string) error
	TwoFactorRecoveryCodesLeft(ctx context.Context, userID string) (int, error)
	DeleteTwoFactor(ctx context.Context, userID string) error
	// SaveTwoFactorPendingEmail e-posta yöntemiyle onaylanmamış bir kurulum yazar.
	SaveTwoFactorPendingEmail(ctx context.Context, userID string, email string) error
	// SetTwoFactorEmailCode gönderilen kodun özetini, son kullanma ve gönderim zamanını yazar.
	SetTwoFactorEmailCode(ctx context.Context, userID string, codeHash string, expiresAt time.Time, sentAt time.Time) error
	// UseTwoFactorEmailCode özeti eşleşen ve süresi dolmamış kodu tüketir (ikinci kez kabul edilmez).
	UseTwoFactorEmailCode(ctx context.Context, userID string, codeHash string, now time.Time) (bool, error)
}

// SetTwoFactorCodeSender e-posta yöntemini açar. ready, gönderimin o an yapılandırılmış olup
// olmadığını söyler; send kodu verilen adrese yollar.
func (s *Service) SetTwoFactorCodeSender(ready func(ctx context.Context) bool, send func(ctx context.Context, email string, code string) error) {
	s.twoFactorMailReady = ready
	s.sendTwoFactorCode = send
}

func (s *Service) twoFactorEmailAvailable(ctx context.Context) bool {
	return s.sendTwoFactorCode != nil && s.twoFactorMailReady != nil && s.twoFactorMailReady(ctx)
}

// deliverTwoFactorEmailCode yeni bir kod üretip kayıtlı adrese gönderir. Son gönderimin üzerinden
// yeterli süre geçmediyse strict ise hata döner, değilse sessizce atlar (önceki kod hâlâ geçerlidir).
func (s *Service) deliverTwoFactorEmailCode(ctx context.Context, userID string, record domain.TwoFactorRecord, strict bool) error {
	if record.Method != domain.TwoFactorMethodEmail || record.Email == "" {
		return ErrTwoFactorNotEmail
	}
	if !s.twoFactorEmailAvailable(ctx) {
		return ErrTwoFactorEmailUnavailable
	}
	now := s.clock().UTC()
	if !record.EmailCodeSentAt.IsZero() && now.Sub(record.EmailCodeSentAt) < twoFactorEmailResendAfter {
		if strict {
			return ErrTwoFactorCodeRecentlySent
		}
		return nil
	}
	code, err := newEmailCode()
	if err != nil {
		return err
	}
	if err := s.twoFactor.SetTwoFactorEmailCode(ctx, userID, s.emailCodeHash(userID, code), now.Add(twoFactorEmailCodeTTL), now); err != nil {
		return err
	}
	if err := s.sendTwoFactorCode(ctx, record.Email, code); err != nil {
		return ErrTwoFactorEmailUnavailable
	}
	return nil
}

// emailCodeHash kodu hesaba bağlı ve uygulama anahtarıyla özetler; veritabanı dökümünden kod çıkarılamaz.
func (s *Service) emailCodeHash(userID string, code string) string {
	mac := hmac.New(sha256.New, s.twoFactorKey)
	mac.Write([]byte("email-code|" + userID + "|" + totp.NormalizeCode(code)))
	return hex.EncodeToString(mac.Sum(nil))
}

func newEmailCode() (string, error) {
	n, err := rand.Int(rand.Reader, big.NewInt(1000000))
	if err != nil {
		return "", err
	}
	return fmt.Sprintf("%06d", n.Int64()), nil
}

// maskEmail adresi tanınır ama tam okunmaz hale getirir: "birkan@ornek.com" -> "bi****@ornek.com".
func maskEmail(address string) string {
	at := strings.LastIndex(address, "@")
	if at <= 0 {
		return address
	}
	local := []rune(address[:at])
	keep := 2
	if len(local) <= 2 {
		keep = 1
	}
	return string(local[:keep]) + "****" + address[at:]
}

// ResendTwoFactorLoginCode giriş adımında e-posta kodunu yeniden gönderir (ara token ile).
func (s *Service) ResendTwoFactorLoginCode(ctx context.Context, challengeToken string) error {
	if s.twoFactor == nil {
		return ErrTwoFactorUnavailable
	}
	userID, err := s.jwt.ParseTwoFactorChallenge(strings.TrimSpace(challengeToken))
	if err != nil {
		return ErrInvalidTwoFactorChallenge
	}
	record, err := s.twoFactor.TwoFactorRecord(ctx, userID)
	if err != nil {
		return err
	}
	if !record.Confirmed {
		return ErrInvalidTwoFactorChallenge
	}
	return s.deliverTwoFactorEmailCode(ctx, userID, record, true)
}

// SendTwoFactorCode oturumu açık kullanıcıya e-posta kodu gönderir: süren kurulumu onaylamak ya da
// 2FA ayarını değiştirmek (kapatma, yedek kod yenileme) için.
func (s *Service) SendTwoFactorCode(ctx context.Context, principal domain.Principal) error {
	if s.twoFactor == nil {
		return ErrTwoFactorUnavailable
	}
	record, err := s.twoFactor.TwoFactorRecord(ctx, principal.UserID)
	if err != nil {
		return err
	}
	return s.deliverTwoFactorEmailCode(ctx, principal.UserID, record, true)
}

// ConfigureTwoFactor iki adımlı doğrulamayı açar. requiredRoles'taki roller 2FA kurmadan sistemi kullanamaz.
func (s *Service) ConfigureTwoFactor(store TwoFactorStore, appSecret string, requiredRoles ...domain.Role) {
	s.twoFactor = store
	s.twoFactorKey = totp.DeriveKey(appSecret)
	s.twoFactorRequired = map[domain.Role]bool{}
	for _, role := range requiredRoles {
		s.twoFactorRequired[role] = true
	}
}

// applyTwoFactor principal'ın iki adımlı doğrulama alanlarını veritabanındaki duruma göre doldurur.
func (s *Service) applyTwoFactor(ctx context.Context, principal *domain.Principal) error {
	principal.TwoFactorEnabled = false
	principal.MustSetupTwoFactor = false
	if s.twoFactor == nil {
		return nil
	}
	record, err := s.twoFactor.TwoFactorRecord(ctx, principal.UserID)
	if err != nil {
		return err
	}
	principal.TwoFactorEnabled = record.Confirmed
	principal.MustSetupTwoFactor = !record.Confirmed && !record.Exempt && s.twoFactorRequired[principal.Role]
	return nil
}

// VerifyTwoFactorLogin girişin ikinci adımıdır: ara token ve kod doğruysa oturumu açar.
// Dönen kullanıcı kimliği, hatalı denemeleri saymak için hata durumunda da doludur (token geçerliyse).
func (s *Service) VerifyTwoFactorLogin(ctx context.Context, input domain.TwoFactorVerifyInput) (domain.AuthSession, string, error) {
	if s.twoFactor == nil {
		return domain.AuthSession{}, "", ErrTwoFactorUnavailable
	}
	userID, err := s.jwt.ParseTwoFactorChallenge(strings.TrimSpace(input.ChallengeToken))
	if err != nil {
		return domain.AuthSession{}, "", ErrInvalidTwoFactorChallenge
	}
	principal, ok, err := s.repo.GetUserPrincipal(ctx, userID)
	if err != nil {
		return domain.AuthSession{}, userID, err
	}
	if !ok || schooldomain.IsRoleSuspended(string(principal.Role)) {
		return domain.AuthSession{}, userID, ErrInvalidTwoFactorChallenge
	}
	if err := s.checkTwoFactorCode(ctx, userID, input.Code, true); err != nil {
		if errors.Is(err, ErrInvalidTwoFactorCode) {
			s.repo.RecordAuthenticationAudit(ctx, principal, "auth.login_two_factor_failed", "{}")
		}
		// Kurulum bu arada sıfırlandıysa ara token artık bir işe yaramaz.
		if errors.Is(err, ErrTwoFactorNotEnabled) {
			err = ErrInvalidTwoFactorChallenge
		}
		return domain.AuthSession{}, userID, err
	}
	if err := s.applyTwoFactor(ctx, &principal); err != nil {
		return domain.AuthSession{}, userID, err
	}
	s.repo.RecordAuthenticationAudit(ctx, principal, "auth.login", `{"twoFactor":true}`)
	session, err := s.startSession(ctx, principal)
	return session, userID, err
}

// checkTwoFactorCode onaylı kuruluma karşı 6 haneli kodu, allowRecovery ise yedek kodu da dener.
func (s *Service) checkTwoFactorCode(ctx context.Context, userID string, code string, allowRecovery bool) error {
	record, err := s.twoFactor.TwoFactorRecord(ctx, userID)
	if err != nil {
		return err
	}
	if !record.Confirmed {
		return ErrTwoFactorNotEnabled
	}
	if allowRecovery && totp.LooksLikeRecoveryCode(code) {
		used, err := s.twoFactor.UseTwoFactorRecoveryCode(ctx, userID, totp.HashRecoveryCode(code))
		if err != nil {
			return err
		}
		if !used {
			return ErrInvalidTwoFactorCode
		}
		return nil
	}
	if record.Method == domain.TwoFactorMethodEmail {
		return s.checkEmailCode(ctx, userID, code)
	}
	return s.checkTotp(ctx, userID, record, code)
}

func (s *Service) checkEmailCode(ctx context.Context, userID string, code string) error {
	normalized := totp.NormalizeCode(code)
	if len(normalized) != 6 {
		return ErrInvalidTwoFactorCode
	}
	// Sabit süreli karşılaştırma veritabanında yapılamadığı için özet tam eşleşmeyle aranır;
	// özet anahtarlı olduğundan zamanlama farkı kod hakkında bilgi vermez.
	used, err := s.twoFactor.UseTwoFactorEmailCode(ctx, userID, s.emailCodeHash(userID, normalized), s.clock().UTC())
	if err != nil {
		return err
	}
	if !used {
		return ErrInvalidTwoFactorCode
	}
	return nil
}

func (s *Service) checkTotp(ctx context.Context, userID string, record domain.TwoFactorRecord, code string) error {
	secret, err := totp.Open(s.twoFactorKey, record.SecretSealed)
	if err != nil {
		return err
	}
	step, ok := totp.Verify(secret, code, s.clock())
	if !ok {
		return ErrInvalidTwoFactorCode
	}
	fresh, err := s.twoFactor.MarkTwoFactorStep(ctx, userID, step)
	if err != nil {
		return err
	}
	if !fresh {
		return ErrInvalidTwoFactorCode
	}
	return nil
}

func (s *Service) TwoFactorStatus(ctx context.Context, principal domain.Principal) (domain.TwoFactorStatus, error) {
	if s.twoFactor == nil {
		return domain.TwoFactorStatus{}, ErrTwoFactorUnavailable
	}
	record, err := s.twoFactor.TwoFactorRecord(ctx, principal.UserID)
	if err != nil {
		return domain.TwoFactorStatus{}, err
	}
	// Muaf (ortak kullanılan tanıtım) hesaplarında özellik hiç sunulmaz.
	if record.Exempt && !record.Confirmed {
		return domain.TwoFactorStatus{}, ErrTwoFactorUnavailable
	}
	status := domain.TwoFactorStatus{
		Enabled:        record.Confirmed,
		Required:       !record.Exempt && s.twoFactorRequired[principal.Role],
		EmailAvailable: s.twoFactorEmailAvailable(ctx),
	}
	if record.Confirmed {
		status.Method = record.Method
		if record.Method == domain.TwoFactorMethodEmail {
			status.Email = maskEmail(record.Email)
		}
	}
	if record.Confirmed {
		if status.RecoveryCodesLeft, err = s.twoFactor.TwoFactorRecoveryCodesLeft(ctx, principal.UserID); err != nil {
			return domain.TwoFactorStatus{}, err
		}
	}
	return status, nil
}

// BeginTwoFactorSetup kurulumu başlatır: doğrulama uygulaması için yeni bir gizli anahtar üretir,
// e-posta yönteminde verilen adrese kod gönderir. Kurulum, kullanıcı ilk kodu girene kadar etkin olmaz.
func (s *Service) BeginTwoFactorSetup(ctx context.Context, principal domain.Principal, input domain.TwoFactorSetupInput) (domain.TwoFactorSetup, error) {
	if s.twoFactor == nil {
		return domain.TwoFactorSetup{}, ErrTwoFactorUnavailable
	}
	record, err := s.twoFactor.TwoFactorRecord(ctx, principal.UserID)
	if err != nil {
		return domain.TwoFactorSetup{}, err
	}
	if record.Confirmed {
		return domain.TwoFactorSetup{}, ErrTwoFactorAlreadyEnabled
	}
	if record.Exempt {
		return domain.TwoFactorSetup{}, ErrTwoFactorUnavailable
	}
	if strings.TrimSpace(input.Method) == domain.TwoFactorMethodEmail {
		return s.beginTwoFactorEmailSetup(ctx, principal, record, input.Email)
	}
	secret, err := totp.NewSecret()
	if err != nil {
		return domain.TwoFactorSetup{}, err
	}
	sealed, err := totp.Seal(s.twoFactorKey, secret)
	if err != nil {
		return domain.TwoFactorSetup{}, err
	}
	if err := s.twoFactor.SaveTwoFactorPending(ctx, principal.UserID, sealed); err != nil {
		return domain.TwoFactorSetup{}, err
	}
	account := principal.Email
	if account == "" {
		account = principal.Name
	}
	return domain.TwoFactorSetup{Method: domain.TwoFactorMethodTOTP, Secret: secret, OtpauthURL: totp.URL(twoFactorIssuer, account, secret)}, nil
}

func (s *Service) beginTwoFactorEmailSetup(ctx context.Context, principal domain.Principal, record domain.TwoFactorRecord, address string) (domain.TwoFactorSetup, error) {
	if !s.twoFactorEmailAvailable(ctx) {
		return domain.TwoFactorSetup{}, ErrTwoFactorEmailUnavailable
	}
	address = strings.ToLower(strings.TrimSpace(address))
	if address == "" {
		address = strings.ToLower(strings.TrimSpace(principal.Email))
	}
	parsed, err := mail.ParseAddress(address)
	if err != nil || parsed.Address != address || len(address) > 254 || !strings.Contains(address[strings.LastIndex(address, "@")+1:], ".") {
		return domain.TwoFactorSetup{}, ErrInvalidTwoFactorEmail
	}
	// Bekleme süresi adres değişse de geçerlidir; aksi halde bu uç başkalarına posta yağdırmak için kullanılabilir.
	if !record.EmailCodeSentAt.IsZero() && s.clock().UTC().Sub(record.EmailCodeSentAt) < twoFactorEmailResendAfter {
		return domain.TwoFactorSetup{}, ErrTwoFactorCodeRecentlySent
	}
	if err := s.twoFactor.SaveTwoFactorPendingEmail(ctx, principal.UserID, address); err != nil {
		return domain.TwoFactorSetup{}, err
	}
	pending := domain.TwoFactorRecord{Method: domain.TwoFactorMethodEmail, Email: address}
	if err := s.deliverTwoFactorEmailCode(ctx, principal.UserID, pending, true); err != nil {
		return domain.TwoFactorSetup{}, err
	}
	return domain.TwoFactorSetup{Method: domain.TwoFactorMethodEmail, Email: maskEmail(address)}, nil
}

// ConfirmTwoFactorSetup ilk kodla kurulumu onaylar, yedek kodları üretir ve güncel yetkilerle yeni oturum açar.
func (s *Service) ConfirmTwoFactorSetup(ctx context.Context, principal domain.Principal, code string) (domain.TwoFactorEnabledResult, error) {
	if s.twoFactor == nil {
		return domain.TwoFactorEnabledResult{}, ErrTwoFactorUnavailable
	}
	record, err := s.twoFactor.TwoFactorRecord(ctx, principal.UserID)
	if err != nil {
		return domain.TwoFactorEnabledResult{}, err
	}
	if record.Confirmed {
		return domain.TwoFactorEnabledResult{}, ErrTwoFactorAlreadyEnabled
	}
	var step int64
	switch {
	case record.Method == domain.TwoFactorMethodEmail:
		if err := s.checkEmailCode(ctx, principal.UserID, code); err != nil {
			return domain.TwoFactorEnabledResult{}, err
		}
	case record.SecretSealed == "":
		return domain.TwoFactorEnabledResult{}, ErrTwoFactorSetupNotStarted
	default:
		secret, err := totp.Open(s.twoFactorKey, record.SecretSealed)
		if err != nil {
			return domain.TwoFactorEnabledResult{}, err
		}
		verified, ok := totp.Verify(secret, code, s.clock())
		if !ok {
			return domain.TwoFactorEnabledResult{}, ErrInvalidTwoFactorCode
		}
		step = verified
	}
	codes, hashes, err := newRecoveryCodes()
	if err != nil {
		return domain.TwoFactorEnabledResult{}, err
	}
	if err := s.twoFactor.ConfirmTwoFactor(ctx, principal.UserID, step, hashes); err != nil {
		return domain.TwoFactorEnabledResult{}, err
	}
	current, found, err := s.repo.GetUserPrincipal(ctx, principal.UserID)
	if err != nil {
		return domain.TwoFactorEnabledResult{}, err
	}
	if !found {
		return domain.TwoFactorEnabledResult{}, ErrUserNotFound
	}
	if err := s.applyTwoFactor(ctx, &current); err != nil {
		return domain.TwoFactorEnabledResult{}, err
	}
	s.repo.RecordAuthenticationAudit(ctx, current, "auth.two_factor_enabled", "{}")
	// Eski oturumun token'ı "2FA kurulmalı" bilgisini taşır; kapatılıp güncel bilgilerle yenisi açılır.
	if principal.SessionID != "" {
		if err := s.repo.RevokeSession(ctx, principal.SessionID, principal.UserID); err != nil {
			return domain.TwoFactorEnabledResult{}, err
		}
		s.forgetSession(principal.SessionID)
	}
	session, err := s.startSession(ctx, current)
	if err != nil {
		return domain.TwoFactorEnabledResult{}, err
	}
	return domain.TwoFactorEnabledResult{RecoveryCodes: codes, Session: session}, nil
}

// DisableTwoFactor isteğe bağlı kullanan hesapta 2FA'yı kapatır; mevcut şifre ve geçerli bir kod ister.
func (s *Service) DisableTwoFactor(ctx context.Context, principal domain.Principal, input domain.TwoFactorCodeInput) error {
	if s.twoFactor == nil {
		return ErrTwoFactorUnavailable
	}
	record, err := s.twoFactor.TwoFactorRecord(ctx, principal.UserID)
	if err != nil {
		return err
	}
	if !record.Confirmed {
		return ErrTwoFactorNotEnabled
	}
	if !record.Exempt && s.twoFactorRequired[principal.Role] {
		return ErrTwoFactorMandatory
	}
	if err := s.CheckCurrentPassword(ctx, principal.UserID, input.CurrentPassword); err != nil {
		return err
	}
	if err := s.checkTwoFactorCode(ctx, principal.UserID, input.Code, true); err != nil {
		return err
	}
	if err := s.twoFactor.DeleteTwoFactor(ctx, principal.UserID); err != nil {
		return err
	}
	s.repo.RecordAuthenticationAudit(ctx, principal, "auth.two_factor_disabled", "{}")
	return nil
}

// RegenerateTwoFactorRecoveryCodes eski yedek kodları geçersiz kılıp yenilerini üretir.
func (s *Service) RegenerateTwoFactorRecoveryCodes(ctx context.Context, principal domain.Principal, input domain.TwoFactorCodeInput) ([]string, error) {
	if s.twoFactor == nil {
		return nil, ErrTwoFactorUnavailable
	}
	if err := s.CheckCurrentPassword(ctx, principal.UserID, input.CurrentPassword); err != nil {
		return nil, err
	}
	if err := s.checkTwoFactorCode(ctx, principal.UserID, input.Code, false); err != nil {
		return nil, err
	}
	codes, hashes, err := newRecoveryCodes()
	if err != nil {
		return nil, err
	}
	if err := s.twoFactor.ReplaceTwoFactorRecoveryCodes(ctx, principal.UserID, hashes); err != nil {
		return nil, err
	}
	s.repo.RecordAuthenticationAudit(ctx, principal, "auth.two_factor_recovery_codes_regenerated", "{}")
	return codes, nil
}

// ResetUserTwoFactor telefonunu kaybeden kullanıcının 2FA'sını siler ve oturumlarını kapatır.
// Süper admin herkesinkini; müdür ve sistem yöneticisi kendi kurumundaki öğretmen, personel, veli,
// öğrenci gibi hesaplarınkini sıfırlar. Müdürün kendi 2FA'sını yalnızca süper admin sıfırlayabilir.
func (s *Service) ResetUserTwoFactor(ctx context.Context, actor domain.Principal, targetUserID string) error {
	if s.twoFactor == nil {
		return ErrTwoFactorUnavailable
	}
	target, found, err := s.repo.GetUserPrincipal(ctx, targetUserID)
	if err != nil {
		return err
	}
	if !found {
		return ErrUserNotFound
	}
	switch actor.Role {
	case domain.RoleSuperAdmin:
		// Kendi 2FA'sını bu yoldan kaldıramaz; aksi halde zorunluluk tek istekle atlatılır.
		if target.UserID == actor.UserID {
			return ErrTwoFactorResetForbidden
		}
	case domain.RolePrincipal, domain.RoleSystemAdmin:
		if target.TenantID != actor.TenantID {
			return ErrUserNotFound
		}
		switch target.Role {
		case domain.RoleSuperAdmin, domain.RoleSystemAdmin, domain.RolePrincipal:
			return ErrTwoFactorResetForbidden
		}
	default:
		return ErrTwoFactorResetForbidden
	}
	if err := s.twoFactor.DeleteTwoFactor(ctx, target.UserID); err != nil {
		return err
	}
	if err := s.repo.RevokeSessions(ctx, target.UserID); err != nil {
		return err
	}
	s.forgetUser(target.UserID)
	s.repo.RecordAuthenticationAudit(ctx, actor, "auth.two_factor_reset", `{"targetUserId":"`+target.UserID+`"}`)
	return nil
}

func newRecoveryCodes() ([]string, []string, error) {
	codes, err := totp.NewRecoveryCodes()
	if err != nil {
		return nil, nil, err
	}
	hashes := make([]string, 0, len(codes))
	for _, code := range codes {
		hashes = append(hashes, totp.HashRecoveryCode(code))
	}
	return codes, hashes, nil
}

// TwoFactorChallengeUser ara token'ın ait olduğu kullanıcıyı döner (deneme sınırı için).
func (s *Service) TwoFactorChallengeUser(challengeToken string) (string, error) {
	userID, err := s.jwt.ParseTwoFactorChallenge(strings.TrimSpace(challengeToken))
	if err != nil {
		return "", ErrInvalidTwoFactorChallenge
	}
	return userID, nil
}
