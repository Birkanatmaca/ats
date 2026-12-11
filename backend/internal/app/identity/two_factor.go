package identity

import (
	"context"
	"errors"
	"strings"

	domain "ots/backend/internal/domain/identity"
	schooldomain "ots/backend/internal/domain/school"
	"ots/backend/internal/platform/totp"
)

// twoFactorIssuer doğrulama uygulamasında hesabın yanında görünen addır.
const twoFactorIssuer = "OGTA"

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
	return s.checkTotp(ctx, userID, record, code)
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
		Enabled:  record.Confirmed,
		Required: !record.Exempt && s.twoFactorRequired[principal.Role],
	}
	if record.Confirmed {
		if status.RecoveryCodesLeft, err = s.twoFactor.TwoFactorRecoveryCodesLeft(ctx, principal.UserID); err != nil {
			return domain.TwoFactorStatus{}, err
		}
	}
	return status, nil
}

// BeginTwoFactorSetup yeni bir gizli anahtar üretir. Kurulum, kullanıcı ilk kodu girene kadar etkin olmaz.
func (s *Service) BeginTwoFactorSetup(ctx context.Context, principal domain.Principal) (domain.TwoFactorSetup, error) {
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
	return domain.TwoFactorSetup{Secret: secret, OtpauthURL: totp.URL(twoFactorIssuer, account, secret)}, nil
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
	if record.SecretSealed == "" {
		return domain.TwoFactorEnabledResult{}, ErrTwoFactorSetupNotStarted
	}
	secret, err := totp.Open(s.twoFactorKey, record.SecretSealed)
	if err != nil {
		return domain.TwoFactorEnabledResult{}, err
	}
	step, ok := totp.Verify(secret, code, s.clock())
	if !ok {
		return domain.TwoFactorEnabledResult{}, ErrInvalidTwoFactorCode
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
