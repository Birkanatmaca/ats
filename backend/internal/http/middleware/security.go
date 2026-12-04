package middleware

import (
	"net/http"
	"strings"
)

// SecurityHeaders her API yanıtına tarayıcı korumalarını ekler.
func SecurityHeaders() Middleware {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			header := w.Header()
			// İçerik türü tahmin edilmesin: yüklenen bir dosya betik gibi çalıştırılamasın.
			header.Set("X-Content-Type-Options", "nosniff")
			// API yanıtları başka bir sitenin çerçevesinde gösterilemez.
			header.Set("X-Frame-Options", "DENY")
			header.Set("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")
			header.Set("Referrer-Policy", "no-referrer")
			// Kişisel veri içeren yanıtlar paylaşılan önbelleklerde tutulmasın (dosyalar hariç).
			if !strings.HasPrefix(r.URL.Path, "/api/v1/files/") {
				header.Set("Cache-Control", "no-store")
			}
			next.ServeHTTP(w, r)
		})
	}
}

// BodyLimit istek gövdesini sınırlar; sınırsız gövde, kimlik doğrulamadan önce bile sunucunun
// belleğini doldurmak için kullanılabilir. Dosya yükleyen yollar daha yüksek sınır alır.
func BodyLimit(defaultBytes, uploadBytes int64) Middleware {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.Body != nil && r.Method != http.MethodGet && r.Method != http.MethodHead {
				limit := defaultBytes
				if isUploadPath(r.URL.Path) {
					limit = uploadBytes
				}
				r.Body = http.MaxBytesReader(w, r.Body, limit)
			}
			next.ServeHTTP(w, r)
		})
	}
}

func isUploadPath(path string) bool {
	return path == "/api/v1/files/upload" || path == "/api/v1/imports/students" || strings.HasPrefix(path, "/api/v1/imports/")
}
