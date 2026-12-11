package handlers

import (
	"net/http"
	"testing"
	"time"

	"ots/backend/internal/platform/totp"
)

const twoFactorCodeAddress = "mudur.kisisel@example.com"

type twoFactorEmailLogin struct {
	TwoFactorRequired bool   `json:"twoFactorRequired"`
	ChallengeToken    string `json:"challengeToken"`
	TwoFactorMethod   string `json:"twoFactorMethod"`
	TwoFactorEmail    string `json:"twoFactorEmail"`
	AccessToken       string `json:"accessToken"`
}

// setupEmail e-posta yöntemiyle 2FA kurar; yedek kodları ve yeni token'ı döner.
func (s twoFactorTestServer) setupEmail(t *testing.T, token string, address string) ([]string, string) {
	t.Helper()
	rec := s.request(http.MethodPost, "/api/v1/auth/2fa/setup", token, map[string]string{"method": "email", "email": address})
	if rec.Code != http.StatusOK {
		t.Fatalf("email setup status = %d, body = %s", rec.Code, rec.Body.String())
	}
	setup := decodeData[struct {
		Method string `json:"method"`
		Email  string `json:"email"`
		Secret string `json:"secret"`
	}](t, rec)
	if setup.Method != "email" || setup.Secret != "" || setup.Email == address || setup.Email == "" {
		t.Fatalf("email setup response wrong (address must be masked): %s", rec.Body.String())
	}
	code := s.mail.last[address]
	if len(code) != 6 {
		t.Fatalf("no code mailed to %s: %+v", address, s.mail.last)
	}
	rec = s.request(http.MethodPost, "/api/v1/auth/2fa/enable", token, map[string]string{"code": code})
	if rec.Code != http.StatusOK {
		t.Fatalf("enable status = %d, body = %s", rec.Code, rec.Body.String())
	}
	enabled := decodeData[struct {
		RecoveryCodes []string               `json:"recoveryCodes"`
		Session       twoFactorLoginResponse `json:"session"`
	}](t, rec)
	if len(enabled.RecoveryCodes) != totp.RecoveryCodeCount || !enabled.Session.Principal.TwoFactorEnabled || enabled.Session.Principal.MustSetupTwoFactor {
		t.Fatalf("enable result wrong: %s", rec.Body.String())
	}
	return enabled.RecoveryCodes, enabled.Session.AccessToken
}

func (s twoFactorTestServer) emailLogin(t *testing.T) twoFactorEmailLogin {
	t.Helper()
	rec := s.request(http.MethodPost, "/api/v1/auth/login", "", map[string]string{"email": twoFactorPrincipalEmail, "password": twoFactorPrincipalPass})
	if rec.Code != http.StatusOK {
		t.Fatalf("login status = %d, body = %s", rec.Code, rec.Body.String())
	}
	return decodeData[twoFactorEmailLogin](t, rec)
}

func TestEmailTwoFactorSetupAndLogin(t *testing.T) {
	server := newTwoFactorTestServer()
	login := server.passwordLogin(t, twoFactorPrincipalEmail, twoFactorPrincipalPass)

	// Yanlış kod kurulumu onaylamaz; doğru kod hâlâ geçerlidir.
	rec := server.request(http.MethodPost, "/api/v1/auth/2fa/setup", login.AccessToken, map[string]string{"method": "email", "email": twoFactorCodeAddress})
	if rec.Code != http.StatusOK {
		t.Fatalf("setup status = %d, body = %s", rec.Code, rec.Body.String())
	}
	wrong := "000000"
	if server.mail.last[twoFactorCodeAddress] == wrong {
		wrong = "111111"
	}
	rec = server.request(http.MethodPost, "/api/v1/auth/2fa/enable", login.AccessToken, map[string]string{"code": wrong})
	if rec.Code != http.StatusBadRequest || decodeErrorCode(t, rec) != "INVALID_TWO_FACTOR_CODE" {
		t.Fatalf("wrong code accepted: %d %s", rec.Code, rec.Body.String())
	}
	// Hemen yeniden kurulum istemek ikinci bir posta göndermez.
	rec = server.request(http.MethodPost, "/api/v1/auth/2fa/setup", login.AccessToken, map[string]string{"method": "email", "email": "baska@example.com"})
	if rec.Code != http.StatusTooManyRequests || server.mail.sent != 1 {
		t.Fatalf("resend throttle missing: status = %d, sent = %d", rec.Code, server.mail.sent)
	}
	*server.now = server.now.Add(2 * time.Minute)
	recovery, token := server.setupEmail(t, login.AccessToken, twoFactorCodeAddress)

	rec = server.request(http.MethodGet, "/api/v1/auth/2fa", token, nil)
	status := decodeData[struct {
		Enabled        bool   `json:"enabled"`
		Method         string `json:"method"`
		Email          string `json:"email"`
		EmailAvailable bool   `json:"emailAvailable"`
	}](t, rec)
	if !status.Enabled || status.Method != "email" || status.Email != "mu****@example.com" || !status.EmailAvailable {
		t.Fatalf("status wrong: %s", rec.Body.String())
	}

	// Giriş: şifreden sonra kod kayıtlı adrese gider, oturum kodla açılır.
	*server.now = server.now.Add(2 * time.Minute)
	sentBefore := server.mail.sent
	challenge := server.emailLogin(t)
	if !challenge.TwoFactorRequired || challenge.AccessToken != "" || challenge.TwoFactorMethod != "email" || challenge.TwoFactorEmail != "mu****@example.com" {
		t.Fatalf("login must return an email challenge: %+v", challenge)
	}
	if server.mail.sent != sentBefore+1 {
		t.Fatalf("login must mail exactly one code, sent %d", server.mail.sent-sentBefore)
	}
	code := server.mail.last[twoFactorCodeAddress]
	rec = server.request(http.MethodPost, "/api/v1/auth/2fa/verify", "", map[string]string{"challengeToken": challenge.ChallengeToken, "code": code})
	if rec.Code != http.StatusOK || decodeData[twoFactorEmailLogin](t, rec).AccessToken == "" {
		t.Fatalf("verify failed: %d %s", rec.Code, rec.Body.String())
	}
	// Aynı kod ikinci kez kabul edilmez.
	rec = server.request(http.MethodPost, "/api/v1/auth/2fa/verify", "", map[string]string{"challengeToken": challenge.ChallengeToken, "code": code})
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("code reuse accepted: %d", rec.Code)
	}

	// Yeniden gönderim: bir dakika dolmadan reddedilir, sonra yeni kod gelir; eski kod geçersizleşir.
	*server.now = server.now.Add(2 * time.Minute)
	challenge = server.emailLogin(t)
	first := server.mail.last[twoFactorCodeAddress]
	rec = server.request(http.MethodPost, "/api/v1/auth/2fa/resend", "", map[string]string{"challengeToken": challenge.ChallengeToken})
	if rec.Code != http.StatusTooManyRequests {
		t.Fatalf("immediate resend allowed: %d", rec.Code)
	}
	*server.now = server.now.Add(61 * time.Second)
	rec = server.request(http.MethodPost, "/api/v1/auth/2fa/resend", "", map[string]string{"challengeToken": challenge.ChallengeToken})
	if rec.Code != http.StatusOK {
		t.Fatalf("resend status = %d, body = %s", rec.Code, rec.Body.String())
	}
	second := server.mail.last[twoFactorCodeAddress]
	if second != first {
		rec = server.request(http.MethodPost, "/api/v1/auth/2fa/verify", "", map[string]string{"challengeToken": challenge.ChallengeToken, "code": first})
		if rec.Code != http.StatusBadRequest {
			t.Fatalf("replaced code still accepted: %d", rec.Code)
		}
	}
	// Süresi dolan kod kabul edilmez.
	*server.now = server.now.Add(11 * time.Minute)
	rec = server.request(http.MethodPost, "/api/v1/auth/2fa/verify", "", map[string]string{"challengeToken": challenge.ChallengeToken, "code": second})
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("expired code accepted: %d %s", rec.Code, rec.Body.String())
	}
	// Posta gelmese de yedek kodla girilir.
	rec = server.request(http.MethodPost, "/api/v1/auth/2fa/verify", "", map[string]string{"challengeToken": challenge.ChallengeToken, "code": recovery[0]})
	if rec.Code != http.StatusOK {
		t.Fatalf("recovery code rejected: %d %s", rec.Code, rec.Body.String())
	}
}

func TestEmailTwoFactorNeedsWorkingMailAndValidAddress(t *testing.T) {
	server := newTwoFactorTestServer()
	login := server.passwordLogin(t, twoFactorPrincipalEmail, twoFactorPrincipalPass)

	rec := server.request(http.MethodPost, "/api/v1/auth/2fa/setup", login.AccessToken, map[string]string{"method": "email", "email": "adres-degil"})
	if rec.Code != http.StatusBadRequest || decodeErrorCode(t, rec) != "INVALID_EMAIL" {
		t.Fatalf("invalid address accepted: %d %s", rec.Code, rec.Body.String())
	}
	server.mail.ready = false
	rec = server.request(http.MethodPost, "/api/v1/auth/2fa/setup", login.AccessToken, map[string]string{"method": "email", "email": twoFactorCodeAddress})
	if rec.Code != http.StatusServiceUnavailable || decodeErrorCode(t, rec) != "TWO_FACTOR_EMAIL_UNAVAILABLE" {
		t.Fatalf("setup without mail must fail: %d %s", rec.Code, rec.Body.String())
	}
	if rec := server.request(http.MethodGet, "/api/v1/auth/2fa", login.AccessToken, nil); decodeData[struct {
		EmailAvailable bool `json:"emailAvailable"`
	}](t, rec).EmailAvailable {
		t.Fatal("status must report e-mail as unavailable")
	}
	// Doğrulama uygulaması yöntemi e-postadan bağımsız çalışır.
	server.setup(t, login.AccessToken)
}

func TestEmailTwoFactorSendCodeForSettingsChange(t *testing.T) {
	server := newTwoFactorTestServer()
	teacher := server.passwordLogin(t, twoFactorTeacherEmail, twoFactorTeacherPass)
	_, token := server.setupEmail(t, teacher.AccessToken, "ogretmen.kisisel@example.com")

	*server.now = server.now.Add(2 * time.Minute)
	if rec := server.request(http.MethodPost, "/api/v1/auth/2fa/send-code", token, nil); rec.Code != http.StatusOK {
		t.Fatalf("send-code status = %d, body = %s", rec.Code, rec.Body.String())
	}
	code := server.mail.last["ogretmen.kisisel@example.com"]
	rec := server.request(http.MethodPost, "/api/v1/auth/2fa/disable", token, map[string]string{"code": code, "currentPassword": twoFactorTeacherPass})
	if rec.Code != http.StatusOK {
		t.Fatalf("disable with mailed code failed: %d %s", rec.Code, rec.Body.String())
	}
	// Kapandıktan sonra gönderilecek kod yoktur.
	*server.now = server.now.Add(2 * time.Minute)
	if rec := server.request(http.MethodPost, "/api/v1/auth/2fa/send-code", token, nil); rec.Code != http.StatusConflict {
		t.Fatalf("send-code without e-mail 2FA: %d %s", rec.Code, rec.Body.String())
	}
}
