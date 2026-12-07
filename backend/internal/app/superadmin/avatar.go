package superadmin

import (
	"fmt"
	"net/url"
	"os"
	"regexp"
	"strings"
)

// ErrInvalidAvatarURL: profil görseli adresi uygulamanın kendi dosyalarına işaret etmiyor.
// ErrInvalidUser'ı sarar; eski denetimler 400 vermeye devam eder.
var ErrInvalidAvatarURL = fmt.Errorf("%w: avatar url", ErrInvalidUser)

// filesPathPrefix uygulamanın yüklenen dosyaları sunduğu yoldur.
const filesPathPrefix = "/api/v1/files/"

// avatarDataURLPattern mobil uygulamanın gönderdiği base64 görsel verisidir.
var avatarDataURLPattern = regexp.MustCompile(`^data:image/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=\r\n]+$`)

// validAvatarURL profil görseli adresinin güvenli olup olmadığını söyler. İzin verilenler:
// boş değer (kaldır), base64 görsel verisi, uygulamanın kendi dosya yolu (/api/v1/files/...),
// FILE_STORAGE_BASE_URL ile başlayan aynı yol ve yerel geliştirmede localhost üzerindeki aynı yol.
// "javascript:" gibi şemalar ve başka sitelere işaret eden adresler reddedilir.
func validAvatarURL(value string) bool {
	value = strings.TrimSpace(value)
	if value == "" {
		return true
	}
	if strings.HasPrefix(value, "data:") {
		return avatarDataURLPattern.MatchString(value)
	}
	if strings.ContainsAny(value, " \t\r\n\\") || strings.Contains(value, "..") {
		return false
	}
	if strings.HasPrefix(value, "/") {
		return strings.HasPrefix(value, filesPathPrefix) && !strings.HasPrefix(value, "//")
	}
	parsed, err := url.Parse(value)
	if err != nil || parsed.User != nil || parsed.Host == "" || !strings.HasPrefix(parsed.Path, filesPathPrefix) {
		return false
	}
	if parsed.Scheme != "https" && parsed.Scheme != "http" {
		return false
	}
	if base := strings.TrimRight(strings.TrimSpace(os.Getenv("FILE_STORAGE_BASE_URL")), "/"); base != "" {
		if baseURL, err := url.Parse(base); err == nil && baseURL.Host != "" &&
			strings.EqualFold(baseURL.Host, parsed.Host) && baseURL.Scheme == parsed.Scheme {
			return true
		}
	}
	// Yerel geliştirmede web istemcisi API'ye mutlak localhost adresiyle bağlanabilir.
	if localDevelopment() {
		switch parsed.Hostname() {
		case "localhost", "127.0.0.1", "::1":
			return true
		}
	}
	return false
}

func localDevelopment() bool {
	switch strings.ToLower(strings.TrimSpace(os.Getenv("APP_ENV"))) {
	case "", "development", "local":
		return true
	}
	return false
}
