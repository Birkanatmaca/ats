package handlers

import (
	"errors"
	"io"
	"net/http"
	"strconv"

	identityapp "ots/backend/internal/app/identity"
	"ots/backend/internal/domain/identity"
	"ots/backend/internal/platform/httpx"
)

func (h *Handler) registerTwoFactorRoutes(mux *http.ServeMux) {
	mux.HandleFunc("POST /api/v1/auth/2fa/verify", h.twoFactorVerify)
	mux.HandleFunc("POST /api/v1/auth/2fa/resend", h.twoFactorResend)
	mux.HandleFunc("POST /api/v1/auth/2fa/send-code", h.twoFactorSendCode)
	mux.HandleFunc("GET /api/v1/auth/2fa", h.twoFactorStatus)
	mux.HandleFunc("POST /api/v1/auth/2fa/setup", h.twoFactorSetup)
	mux.HandleFunc("POST /api/v1/auth/2fa/enable", h.twoFactorEnable)
	mux.HandleFunc("POST /api/v1/auth/2fa/disable", h.twoFactorDisable)
	mux.HandleFunc("POST /api/v1/auth/2fa/recovery-codes", h.twoFactorRecoveryCodes)
	mux.HandleFunc("POST /api/v1/users/{id}/two-factor/reset", h.twoFactorReset)
}

// twoFactorThrottled kod tahminini sınırlar: bir hesap için 15 dakikada 6 hatalı kod kilide yol açar.
func (h *Handler) twoFactorThrottled(w http.ResponseWriter, userID string) bool {
	if blocked, wait := h.twoFactorByUser.Blocked(userID); blocked {
		w.Header().Set("Retry-After", strconv.Itoa(int(wait.Seconds())+1))
		httpx.WriteError(w, http.StatusTooManyRequests, "TOO_MANY_ATTEMPTS", "Çok fazla hatalı kod girildi. Lütfen bir süre sonra tekrar deneyin.", nil)
		return true
	}
	return false
}

// writeTwoFactorError iki adımlı doğrulama hatalarını yanıta çevirir; tanımadığı hatada false döner.
func (h *Handler) writeTwoFactorError(w http.ResponseWriter, err error, userID string) bool {
	switch {
	case errors.Is(err, identityapp.ErrInvalidTwoFactorCode):
		if userID != "" {
			h.twoFactorByUser.Fail(userID)
		}
		// 401 değil 400: istemciler 401'i "oturum bitti" sayıp token yenileyerek isteği tekrarlar;
		// bu, hatalı kodu iki kez saydırırdı.
		httpx.WriteError(w, http.StatusBadRequest, "INVALID_TWO_FACTOR_CODE", "Doğrulama kodu hatalı ya da süresi dolmuş.", nil)
	case errors.Is(err, identityapp.ErrInvalidTwoFactorChallenge):
		httpx.WriteError(w, http.StatusUnauthorized, "TWO_FACTOR_CHALLENGE_EXPIRED", "Doğrulama süresi doldu. Lütfen yeniden giriş yapın.", nil)
	case errors.Is(err, identityapp.ErrTwoFactorUnavailable):
		httpx.WriteError(w, http.StatusServiceUnavailable, "TWO_FACTOR_UNAVAILABLE", "İki adımlı doğrulama bu kurulumda etkin değil.", nil)
	case errors.Is(err, identityapp.ErrTwoFactorAlreadyEnabled):
		httpx.WriteError(w, http.StatusConflict, "TWO_FACTOR_ALREADY_ENABLED", "İki adımlı doğrulama zaten açık.", nil)
	case errors.Is(err, identityapp.ErrTwoFactorNotEnabled):
		httpx.WriteError(w, http.StatusConflict, "TWO_FACTOR_NOT_ENABLED", "İki adımlı doğrulama açık değil.", nil)
	case errors.Is(err, identityapp.ErrTwoFactorSetupNotStarted):
		httpx.WriteError(w, http.StatusConflict, "TWO_FACTOR_SETUP_NOT_STARTED", "Önce kurulumu başlatın.", nil)
	case errors.Is(err, identityapp.ErrTwoFactorMandatory):
		httpx.WriteError(w, http.StatusForbidden, "TWO_FACTOR_MANDATORY", "Bu hesap türünde iki adımlı doğrulama zorunludur, kapatılamaz.", nil)
	case errors.Is(err, identityapp.ErrTwoFactorResetForbidden):
		httpx.WriteError(w, http.StatusForbidden, "FORBIDDEN", "Bu kullanıcının iki adımlı doğrulamasını sıfırlama yetkiniz yok.", nil)
	case errors.Is(err, identityapp.ErrUserNotFound):
		httpx.WriteError(w, http.StatusNotFound, "USER_NOT_FOUND", "Kullanıcı bulunamadı.", nil)
	case errors.Is(err, identityapp.ErrTwoFactorEmailUnavailable):
		httpx.WriteError(w, http.StatusServiceUnavailable, "TWO_FACTOR_EMAIL_UNAVAILABLE", "Doğrulama kodu e-postayla gönderilemedi. Lütfen biraz sonra tekrar deneyin.", nil)
	case errors.Is(err, identityapp.ErrInvalidTwoFactorEmail):
		httpx.WriteError(w, http.StatusBadRequest, "INVALID_EMAIL", "Geçerli bir e-posta adresi girin.", nil)
	case errors.Is(err, identityapp.ErrTwoFactorCodeRecentlySent):
		w.Header().Set("Retry-After", "60")
		httpx.WriteError(w, http.StatusTooManyRequests, "TWO_FACTOR_CODE_RECENTLY_SENT", "Kod az önce gönderildi. Yenisini istemek için bir dakika bekleyin.", nil)
	case errors.Is(err, identityapp.ErrTwoFactorNotEmail):
		httpx.WriteError(w, http.StatusConflict, "TWO_FACTOR_NOT_EMAIL", "Bu hesap kodu e-postayla almıyor.", nil)
	default:
		return writeCurrentPasswordError(w, err)
	}
	return true
}

// twoFactorVerify girişin ikinci adımıdır (oturum gerektirmez; ara token ile çalışır).
func (h *Handler) twoFactorVerify(w http.ResponseWriter, r *http.Request) {
	var input identity.TwoFactorVerifyInput
	if err := httpx.DecodeJSON(r, &input); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "VALIDATION_ERROR", "Doğrulama bilgisi okunamadı.", nil)
		return
	}
	userID, err := h.identity.TwoFactorChallengeUser(input.ChallengeToken)
	if err != nil {
		h.writeTwoFactorError(w, err, "")
		return
	}
	if h.twoFactorThrottled(w, userID) {
		return
	}
	session, _, err := h.identity.VerifyTwoFactorLogin(r.Context(), input)
	if err != nil {
		if !h.writeTwoFactorError(w, err, userID) {
			httpx.WriteError(w, http.StatusInternalServerError, "LOGIN_FAILED", "Giriş yapılamadı.", nil)
		}
		return
	}
	h.twoFactorByUser.Reset(userID)
	httpx.WriteJSON(w, http.StatusOK, session, nil)
}

// twoFactorResend giriş adımında e-posta kodunu yeniden gönderir (oturum gerektirmez; ara token ile çalışır).
func (h *Handler) twoFactorResend(w http.ResponseWriter, r *http.Request) {
	var input identity.TwoFactorChallengeInput
	if err := httpx.DecodeJSON(r, &input); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "VALIDATION_ERROR", "Doğrulama bilgisi okunamadı.", nil)
		return
	}
	if err := h.identity.ResendTwoFactorLoginCode(r.Context(), input.ChallengeToken); err != nil {
		if !h.writeTwoFactorError(w, err, "") {
			httpx.WriteError(w, http.StatusInternalServerError, "TWO_FACTOR_FAILED", "Kod gönderilemedi.", nil)
		}
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]string{"status": "ok"}, nil)
}

// twoFactorSendCode oturumu açık kullanıcıya e-posta kodu gönderir (kurulumu onaylamak ya da ayar değiştirmek için).
func (h *Handler) twoFactorSendCode(w http.ResponseWriter, r *http.Request) {
	principal, ok := requirePrincipal(w, r)
	if !ok {
		return
	}
	if err := h.identity.SendTwoFactorCode(r.Context(), principal); err != nil {
		if !h.writeTwoFactorError(w, err, "") {
			httpx.WriteError(w, http.StatusInternalServerError, "TWO_FACTOR_FAILED", "Kod gönderilemedi.", nil)
		}
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]string{"status": "ok"}, nil)
}

func (h *Handler) twoFactorStatus(w http.ResponseWriter, r *http.Request) {
	principal, ok := requirePrincipal(w, r)
	if !ok {
		return
	}
	status, err := h.identity.TwoFactorStatus(r.Context(), principal)
	if err != nil {
		if !h.writeTwoFactorError(w, err, "") {
			httpx.WriteError(w, http.StatusInternalServerError, "TWO_FACTOR_FAILED", "İki adımlı doğrulama durumu alınamadı.", nil)
		}
		return
	}
	httpx.WriteJSON(w, http.StatusOK, status, nil)
}

func (h *Handler) twoFactorSetup(w http.ResponseWriter, r *http.Request) {
	principal, ok := requirePrincipal(w, r)
	if !ok {
		return
	}
	// Gövde isteğe bağlıdır: boşsa doğrulama uygulaması (totp) kurulumu başlar.
	var input identity.TwoFactorSetupInput
	if err := httpx.DecodeJSON(r, &input); err != nil && !errors.Is(err, io.EOF) {
		httpx.WriteError(w, http.StatusBadRequest, "VALIDATION_ERROR", "Kurulum bilgisi okunamadı.", nil)
		return
	}
	setup, err := h.identity.BeginTwoFactorSetup(r.Context(), principal, input)
	if err != nil {
		if !h.writeTwoFactorError(w, err, "") {
			httpx.WriteError(w, http.StatusInternalServerError, "TWO_FACTOR_FAILED", "Kurulum başlatılamadı.", nil)
		}
		return
	}
	httpx.WriteJSON(w, http.StatusOK, setup, nil)
}

func (h *Handler) twoFactorEnable(w http.ResponseWriter, r *http.Request) {
	principal, ok := requirePrincipal(w, r)
	if !ok {
		return
	}
	input, ok := h.decodeTwoFactorCode(w, r, principal)
	if !ok {
		return
	}
	result, err := h.identity.ConfirmTwoFactorSetup(r.Context(), principal, input.Code)
	if err != nil {
		if !h.writeTwoFactorError(w, err, principal.UserID) {
			httpx.WriteError(w, http.StatusInternalServerError, "TWO_FACTOR_FAILED", "İki adımlı doğrulama açılamadı.", nil)
		}
		return
	}
	h.twoFactorByUser.Reset(principal.UserID)
	httpx.WriteJSON(w, http.StatusOK, result, nil)
}

func (h *Handler) twoFactorDisable(w http.ResponseWriter, r *http.Request) {
	principal, ok := requirePrincipal(w, r)
	if !ok {
		return
	}
	input, ok := h.decodeTwoFactorCode(w, r, principal)
	if !ok {
		return
	}
	if err := h.identity.DisableTwoFactor(r.Context(), principal, input); err != nil {
		if !h.writeTwoFactorError(w, err, principal.UserID) {
			httpx.WriteError(w, http.StatusInternalServerError, "TWO_FACTOR_FAILED", "İki adımlı doğrulama kapatılamadı.", nil)
		}
		return
	}
	h.twoFactorByUser.Reset(principal.UserID)
	httpx.WriteJSON(w, http.StatusOK, map[string]string{"status": "ok"}, nil)
}

func (h *Handler) twoFactorRecoveryCodes(w http.ResponseWriter, r *http.Request) {
	principal, ok := requirePrincipal(w, r)
	if !ok {
		return
	}
	input, ok := h.decodeTwoFactorCode(w, r, principal)
	if !ok {
		return
	}
	codes, err := h.identity.RegenerateTwoFactorRecoveryCodes(r.Context(), principal, input)
	if err != nil {
		if !h.writeTwoFactorError(w, err, principal.UserID) {
			httpx.WriteError(w, http.StatusInternalServerError, "TWO_FACTOR_FAILED", "Yedek kodlar üretilemedi.", nil)
		}
		return
	}
	h.twoFactorByUser.Reset(principal.UserID)
	httpx.WriteJSON(w, http.StatusOK, map[string][]string{"recoveryCodes": codes}, nil)
}

// twoFactorReset telefonunu kaybeden bir kullanıcının 2FA'sını yönetici olarak sıfırlar.
func (h *Handler) twoFactorReset(w http.ResponseWriter, r *http.Request) {
	principal, ok := requirePrincipalRole(w, r, identity.RoleSuperAdmin, identity.RolePrincipal, identity.RoleSystemAdmin)
	if !ok {
		return
	}
	// Devredilmiş yetkiyle çalışan öğretmen ya da personel başkasının giriş güvenliğini değiştiremez.
	if denyDelegated(w, principal) {
		return
	}
	if err := h.identity.ResetUserTwoFactor(r.Context(), principal, r.PathValue("id")); err != nil {
		if !h.writeTwoFactorError(w, err, "") {
			httpx.WriteError(w, http.StatusInternalServerError, "TWO_FACTOR_FAILED", "İki adımlı doğrulama sıfırlanamadı.", nil)
		}
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]string{"status": "ok"}, nil)
}

func (h *Handler) decodeTwoFactorCode(w http.ResponseWriter, r *http.Request, principal identity.Principal) (identity.TwoFactorCodeInput, bool) {
	var input identity.TwoFactorCodeInput
	if err := httpx.DecodeJSON(r, &input); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "VALIDATION_ERROR", "Doğrulama bilgisi okunamadı.", nil)
		return input, false
	}
	if h.twoFactorThrottled(w, principal.UserID) {
		return input, false
	}
	return input, true
}
