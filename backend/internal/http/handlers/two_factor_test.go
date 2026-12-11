package handlers

import (
	"context"
	"net/http"
	"testing"
	"time"

	guardianapp "ots/backend/internal/app/guardian"
	identityapp "ots/backend/internal/app/identity"
	schoolapp "ots/backend/internal/app/school"
	"ots/backend/internal/domain/identity"
	"ots/backend/internal/http/middleware"
	platformauth "ots/backend/internal/platform/auth"
	"ots/backend/internal/platform/totp"
	"ots/backend/internal/repository/memory"
)

const (
	twoFactorPrincipalEmail = "mudur@atlas.k12.tr"
	twoFactorPrincipalPass  = "OtsMudur!2026"
	twoFactorTeacherEmail   = "ogretmen@atlas.k12.tr"
	twoFactorTeacherPass    = "OtsOgretmen!2026"
	twoFactorTeacherID      = "00000000-0000-0000-0000-000000010112"
)

type twoFactorTestServer struct {
	handlerTestServer
	now *time.Time
	// mail: e-postayla gönderilen kodlar (adres -> son kod) ve gönderim sayısı.
	mail *twoFactorTestMail
}

type twoFactorTestMail struct {
	ready bool
	last  map[string]string
	sent  int
}

// newTwoFactorTestServer müdür rolünde 2FA'nın zorunlu olduğu, saati ilerletilebilen bir sunucu kurar.
func newTwoFactorTestServer() twoFactorTestServer {
	// JWT doğrulaması gerçek saati kullandığı için sabit bir tarih verilemez: token süresi dolmuş sayılır.
	now := time.Now().UTC().Truncate(time.Second)
	clock := func() time.Time { return now }
	store := memory.NewStore(clock)
	jwtIssuer := platformauth.NewJWT("two-factor-test-secret", time.Hour, 24*time.Hour)
	identityService := identityapp.NewService(store, jwtIssuer, clock)
	identityService.ConfigureTwoFactor(store, "two-factor-test-secret", identity.RoleSuperAdmin, identity.RolePrincipal)
	mail := &twoFactorTestMail{ready: true, last: map[string]string{}}
	identityService.SetTwoFactorCodeSender(
		func(context.Context) bool { return mail.ready },
		func(_ context.Context, email string, code string) error {
			mail.last[email] = code
			mail.sent++
			return nil
		},
	)
	h := New(Dependencies{
		Identity: identityService,
		School:   schoolapp.NewService(store),
		Guardian: guardianapp.NewService(store),
		Clock:    clock,
	})
	mux := http.NewServeMux()
	h.Register(mux)
	return twoFactorTestServer{
		handlerTestServer: handlerTestServer{handler: middleware.Chain(middleware.JWTAuth(jwtIssuer, identityService))(mux)},
		now:               &now,
		mail:              mail,
	}
}

type twoFactorLoginResponse struct {
	AccessToken       string `json:"accessToken"`
	TwoFactorRequired bool   `json:"twoFactorRequired"`
	ChallengeToken    string `json:"challengeToken"`
	Principal         struct {
		TwoFactorEnabled   bool `json:"twoFactorEnabled"`
		MustSetupTwoFactor bool `json:"mustSetupTwoFactor"`
	} `json:"principal"`
}

func (s twoFactorTestServer) passwordLogin(t *testing.T, email, password string) twoFactorLoginResponse {
	t.Helper()
	rec := s.request(http.MethodPost, "/api/v1/auth/login", "", map[string]string{"email": email, "password": password})
	if rec.Code != http.StatusOK {
		t.Fatalf("login status = %d, body = %s", rec.Code, rec.Body.String())
	}
	return decodeData[twoFactorLoginResponse](t, rec)
}

func (s twoFactorTestServer) currentCode(t *testing.T, secret string) string {
	t.Helper()
	code, err := totp.Code(secret, totp.Step(*s.now))
	if err != nil {
		t.Fatal(err)
	}
	return code
}

// setup, verilen oturumda 2FA'yı kurar; gizli anahtarı, yedek kodları ve yeni token'ı döner.
func (s twoFactorTestServer) setup(t *testing.T, token string) (string, []string, string) {
	t.Helper()
	rec := s.request(http.MethodPost, "/api/v1/auth/2fa/setup", token, nil)
	if rec.Code != http.StatusOK {
		t.Fatalf("setup status = %d, body = %s", rec.Code, rec.Body.String())
	}
	setup := decodeData[struct {
		Secret     string `json:"secret"`
		OtpauthURL string `json:"otpauthUrl"`
	}](t, rec)
	if setup.Secret == "" || setup.OtpauthURL == "" {
		t.Fatalf("setup returned no secret: %s", rec.Body.String())
	}
	rec = s.request(http.MethodPost, "/api/v1/auth/2fa/enable", token, map[string]string{"code": s.currentCode(t, setup.Secret)})
	if rec.Code != http.StatusOK {
		t.Fatalf("enable status = %d, body = %s", rec.Code, rec.Body.String())
	}
	enabled := decodeData[struct {
		RecoveryCodes []string               `json:"recoveryCodes"`
		Session       twoFactorLoginResponse `json:"session"`
	}](t, rec)
	if len(enabled.RecoveryCodes) != totp.RecoveryCodeCount || enabled.Session.AccessToken == "" {
		t.Fatalf("enable returned %d recovery codes, token empty=%v", len(enabled.RecoveryCodes), enabled.Session.AccessToken == "")
	}
	if !enabled.Session.Principal.TwoFactorEnabled || enabled.Session.Principal.MustSetupTwoFactor {
		t.Fatalf("session after enable has wrong flags: %+v", enabled.Session.Principal)
	}
	return setup.Secret, enabled.RecoveryCodes, enabled.Session.AccessToken
}

func TestPrincipalMustSetUpTwoFactorBeforeUsingTheSystem(t *testing.T) {
	server := newTwoFactorTestServer()
	login := server.passwordLogin(t, twoFactorPrincipalEmail, twoFactorPrincipalPass)
	if login.AccessToken == "" || !login.Principal.MustSetupTwoFactor {
		t.Fatalf("principal without 2FA must get a setup-only session: %+v", login)
	}

	rec := server.request(http.MethodGet, "/api/v1/tenants/current", login.AccessToken, nil)
	if rec.Code != http.StatusForbidden || decodeErrorCode(t, rec) != "TWO_FACTOR_SETUP_REQUIRED" {
		t.Fatalf("setup-only session reached an endpoint: status = %d, body = %s", rec.Code, rec.Body.String())
	}
	if rec := server.request(http.MethodGet, "/api/v1/auth/2fa", login.AccessToken, nil); rec.Code != http.StatusOK {
		t.Fatalf("status endpoint must stay open during setup: %d", rec.Code)
	}

	// Yanlış kod kurulumu onaylamaz.
	if rec := server.request(http.MethodPost, "/api/v1/auth/2fa/setup", login.AccessToken, nil); rec.Code != http.StatusOK {
		t.Fatalf("setup status = %d", rec.Code)
	}
	rec = server.request(http.MethodPost, "/api/v1/auth/2fa/enable", login.AccessToken, map[string]string{"code": "000000"})
	if rec.Code != http.StatusBadRequest || decodeErrorCode(t, rec) != "INVALID_TWO_FACTOR_CODE" {
		t.Fatalf("wrong code accepted: status = %d, body = %s", rec.Code, rec.Body.String())
	}

	_, _, token := server.setup(t, login.AccessToken)
	if rec := server.request(http.MethodGet, "/api/v1/tenants/current", token, nil); rec.Code != http.StatusOK {
		t.Fatalf("session after setup blocked: status = %d, body = %s", rec.Code, rec.Body.String())
	}
	// Kurulum öncesi oturum kapatılmıştır.
	if rec := server.request(http.MethodGet, "/api/v1/auth/2fa", login.AccessToken, nil); rec.Code != http.StatusUnauthorized {
		t.Fatalf("pre-setup session still valid: status = %d", rec.Code)
	}
	// Zorunlu rolde kapatılamaz.
	rec = server.request(http.MethodPost, "/api/v1/auth/2fa/disable", token, map[string]string{"code": "000000", "currentPassword": twoFactorPrincipalPass})
	if rec.Code != http.StatusForbidden || decodeErrorCode(t, rec) != "TWO_FACTOR_MANDATORY" {
		t.Fatalf("mandatory 2FA could be disabled: status = %d, body = %s", rec.Code, rec.Body.String())
	}
}

func TestLoginWithTwoFactorCodeAndRecoveryCode(t *testing.T) {
	server := newTwoFactorTestServer()
	secret, recovery, _ := server.setup(t, server.passwordLogin(t, twoFactorPrincipalEmail, twoFactorPrincipalPass).AccessToken)

	*server.now = server.now.Add(2 * time.Minute)
	login := server.passwordLogin(t, twoFactorPrincipalEmail, twoFactorPrincipalPass)
	if !login.TwoFactorRequired || login.ChallengeToken == "" || login.AccessToken != "" {
		t.Fatalf("password alone must not open a session: %+v", login)
	}
	// Ara token hiçbir uca erişim vermez.
	if rec := server.request(http.MethodGet, "/api/v1/tenants/current", login.ChallengeToken, nil); rec.Code != http.StatusUnauthorized {
		t.Fatalf("challenge token accepted as a session: status = %d", rec.Code)
	}
	verify := func(challenge, code string) (int, string, twoFactorLoginResponse) {
		rec := server.request(http.MethodPost, "/api/v1/auth/2fa/verify", "", map[string]string{"challengeToken": challenge, "code": code})
		if rec.Code != http.StatusOK {
			return rec.Code, decodeErrorCode(t, rec), twoFactorLoginResponse{}
		}
		return rec.Code, "", decodeData[twoFactorLoginResponse](t, rec)
	}

	if status, code, _ := verify(login.ChallengeToken, "123456"); status != http.StatusBadRequest || code != "INVALID_TWO_FACTOR_CODE" {
		t.Fatalf("wrong code: status = %d, code = %s", status, code)
	}
	code := server.currentCode(t, secret)
	status, _, session := verify(login.ChallengeToken, code)
	if status != http.StatusOK || session.AccessToken == "" || !session.Principal.TwoFactorEnabled {
		t.Fatalf("valid code rejected: status = %d, session = %+v", status, session)
	}
	if rec := server.request(http.MethodGet, "/api/v1/tenants/current", session.AccessToken, nil); rec.Code != http.StatusOK {
		t.Fatalf("session after 2FA login blocked: %d", rec.Code)
	}
	// Aynı kod ikinci kez kullanılamaz.
	second := server.passwordLogin(t, twoFactorPrincipalEmail, twoFactorPrincipalPass)
	if status, errCode, _ := verify(second.ChallengeToken, code); status != http.StatusBadRequest || errCode != "INVALID_TWO_FACTOR_CODE" {
		t.Fatalf("code replay accepted: status = %d, code = %s", status, errCode)
	}
	// Yedek kod bir kez çalışır.
	if status, _, session := verify(second.ChallengeToken, recovery[0]); status != http.StatusOK || session.AccessToken == "" {
		t.Fatalf("recovery code rejected: status = %d", status)
	}
	third := server.passwordLogin(t, twoFactorPrincipalEmail, twoFactorPrincipalPass)
	if status, errCode, _ := verify(third.ChallengeToken, recovery[0]); status != http.StatusBadRequest || errCode != "INVALID_TWO_FACTOR_CODE" {
		t.Fatalf("recovery code reuse accepted: status = %d, code = %s", status, errCode)
	}
	// Ara token yerine başka bir token gönderilemez.
	if status, errCode, _ := verify(session.AccessToken, server.currentCode(t, secret)); status != http.StatusUnauthorized || errCode != "TWO_FACTOR_CHALLENGE_EXPIRED" {
		t.Fatalf("access token accepted as a challenge: status = %d, code = %s", status, errCode)
	}
}

func TestTwoFactorCodeAttemptsAreLimited(t *testing.T) {
	server := newTwoFactorTestServer()
	secret, _, _ := server.setup(t, server.passwordLogin(t, twoFactorPrincipalEmail, twoFactorPrincipalPass).AccessToken)
	*server.now = server.now.Add(2 * time.Minute)
	login := server.passwordLogin(t, twoFactorPrincipalEmail, twoFactorPrincipalPass)
	for i := 0; i < 6; i++ {
		rec := server.request(http.MethodPost, "/api/v1/auth/2fa/verify", "", map[string]string{"challengeToken": login.ChallengeToken, "code": "111111"})
		if rec.Code != http.StatusBadRequest {
			t.Fatalf("attempt %d: status = %d", i, rec.Code)
		}
	}
	rec := server.request(http.MethodPost, "/api/v1/auth/2fa/verify", "", map[string]string{"challengeToken": login.ChallengeToken, "code": server.currentCode(t, secret)})
	if rec.Code != http.StatusTooManyRequests {
		t.Fatalf("code guessing not throttled: status = %d, body = %s", rec.Code, rec.Body.String())
	}
}

func TestTwoFactorIsOptionalForTeachersAndPrincipalCanResetIt(t *testing.T) {
	server := newTwoFactorTestServer()
	teacher := server.passwordLogin(t, twoFactorTeacherEmail, twoFactorTeacherPass)
	if teacher.AccessToken == "" || teacher.Principal.MustSetupTwoFactor {
		t.Fatalf("teacher must not be forced into 2FA: %+v", teacher)
	}
	if rec := server.request(http.MethodGet, "/api/v1/tenants/current", teacher.AccessToken, nil); rec.Code != http.StatusOK {
		t.Fatalf("teacher without 2FA blocked: %d", rec.Code)
	}
	secret, _, teacherToken := server.setup(t, teacher.AccessToken)

	*server.now = server.now.Add(2 * time.Minute)
	if again := server.passwordLogin(t, twoFactorTeacherEmail, twoFactorTeacherPass); !again.TwoFactorRequired {
		t.Fatalf("teacher who enabled 2FA must be asked for a code: %+v", again)
	}

	// Öğretmen başkasınınkini sıfırlayamaz.
	if rec := server.request(http.MethodPost, "/api/v1/users/"+twoFactorTeacherID+"/two-factor/reset", teacherToken, nil); rec.Code != http.StatusForbidden {
		t.Fatalf("teacher could call reset: status = %d", rec.Code)
	}

	_, _, principalToken := server.setup(t, server.passwordLogin(t, twoFactorPrincipalEmail, twoFactorPrincipalPass).AccessToken)
	// Müdür kendi 2FA'sını bu yoldan kaldıramaz.
	if rec := server.request(http.MethodPost, "/api/v1/users/00000000-0000-0000-0000-000000010110/two-factor/reset", principalToken, nil); rec.Code != http.StatusForbidden {
		t.Fatalf("principal could reset own 2FA: status = %d, body = %s", rec.Code, rec.Body.String())
	}
	if rec := server.request(http.MethodPost, "/api/v1/users/"+twoFactorTeacherID+"/two-factor/reset", principalToken, nil); rec.Code != http.StatusOK {
		t.Fatalf("principal reset status = %d, body = %s", rec.Code, rec.Body.String())
	}
	// Sıfırlama öğretmenin açık oturumunu kapatır ve artık kod sorulmaz.
	if rec := server.request(http.MethodGet, "/api/v1/tenants/current", teacherToken, nil); rec.Code != http.StatusUnauthorized {
		t.Fatalf("teacher session survived the reset: status = %d", rec.Code)
	}
	*server.now = server.now.Add(2 * time.Second)
	after := server.passwordLogin(t, twoFactorTeacherEmail, twoFactorTeacherPass)
	if after.TwoFactorRequired || after.AccessToken == "" {
		t.Fatalf("teacher still asked for a code after reset: %+v", after)
	}

	// İsteğe bağlı kullanan hesap şifre + kodla kapatabilir.
	secret, _, teacherToken = server.setup(t, after.AccessToken)
	*server.now = server.now.Add(time.Minute)
	rec := server.request(http.MethodPost, "/api/v1/auth/2fa/disable", teacherToken, map[string]string{"code": server.currentCode(t, secret), "currentPassword": "yanlis-sifre"})
	if rec.Code != http.StatusForbidden || decodeErrorCode(t, rec) != "INVALID_CURRENT_PASSWORD" {
		t.Fatalf("disable accepted a wrong password: status = %d, body = %s", rec.Code, rec.Body.String())
	}
	rec = server.request(http.MethodPost, "/api/v1/auth/2fa/disable", teacherToken, map[string]string{"code": server.currentCode(t, secret), "currentPassword": twoFactorTeacherPass})
	if rec.Code != http.StatusOK {
		t.Fatalf("disable status = %d, body = %s", rec.Code, rec.Body.String())
	}
	if final := server.passwordLogin(t, twoFactorTeacherEmail, twoFactorTeacherPass); final.TwoFactorRequired {
		t.Fatal("teacher asked for a code after disabling 2FA")
	}
}
