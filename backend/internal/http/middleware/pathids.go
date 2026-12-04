package middleware

import (
	"net/http"
	"strings"

	"ots/backend/internal/platform/httpx"
)

// uuidPathParams, veritabanında UUID olan yol parametreleridir.
var uuidPathParams = map[string]struct{}{
	"{id}": {}, "{studentId}": {}, "{classId}": {}, "{teacherId}": {}, "{lessonId}": {}, "{eventId}": {},
}

// PathIDs, yol içindeki kimlikler UUID biçiminde değilse isteği 400 ile reddeder.
// Aksi halde bozuk kimlik veritabanına kadar gider ve sunucu hatası (500) olarak döner;
// bu hem yanıltıcıdır hem de hata günlüklerini saldırgan girdisiyle doldurur.
// Yalnızca kimliklerin UUID olduğu PostgreSQL kurulumunda kullanılır.
func PathIDs(mux *http.ServeMux) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, pattern := mux.Handler(r)
		// Yapay zekâ sağlayıcı anahtarları ayar belgesinde tutulur; kimlikleri UUID olmak zorunda değildir.
		if strings.Contains(pattern, "/super-admin/ai/") {
			mux.ServeHTTP(w, r)
			return
		}
		if name, ok := invalidPathID(pattern, r.URL.Path); ok {
			httpx.WriteError(w, http.StatusBadRequest, "INVALID_ID", "Geçersiz kimlik: "+strings.Trim(name, "{}"), nil)
			return
		}
		mux.ServeHTTP(w, r)
	})
}

func invalidPathID(pattern, path string) (string, bool) {
	// Desen "METHOD /yol/{id}" biçimindedir.
	if index := strings.IndexByte(pattern, ' '); index >= 0 {
		pattern = strings.TrimSpace(pattern[index+1:])
	}
	if !strings.Contains(pattern, "{") {
		return "", false
	}
	patternParts := strings.Split(pattern, "/")
	pathParts := strings.Split(path, "/")
	for index, part := range patternParts {
		if index >= len(pathParts) {
			break
		}
		if strings.HasSuffix(part, "...}") {
			break
		}
		if _, ok := uuidPathParams[part]; ok && !looksLikeUUID(pathParts[index]) {
			return part, true
		}
	}
	return "", false
}

func looksLikeUUID(value string) bool {
	if len(value) != 36 {
		return false
	}
	for index := 0; index < len(value); index++ {
		c := value[index]
		switch index {
		case 8, 13, 18, 23:
			if c != '-' {
				return false
			}
		default:
			if !(c >= '0' && c <= '9' || c >= 'a' && c <= 'f' || c >= 'A' && c <= 'F') {
				return false
			}
		}
	}
	return true
}
