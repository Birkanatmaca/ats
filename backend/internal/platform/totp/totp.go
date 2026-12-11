// Package totp, doğrulama uygulamalarıyla (Google Authenticator, Microsoft Authenticator vb.) uyumlu
// zaman tabanlı tek kullanımlık kodları (RFC 6238: HMAC-SHA1, 30 saniye, 6 hane) üretir ve doğrular.
// Ayrıca gizli anahtarın veritabanında şifreli saklanması ve yedek kodlar için yardımcılar içerir.
package totp

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha1"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base32"
	"encoding/base64"
	"encoding/binary"
	"encoding/hex"
	"errors"
	"fmt"
	"net/url"
	"strings"
	"time"
)

const (
	// Period bir kodun geçerli olduğu süredir.
	Period = 30 * time.Second
	digits = 6
	// skew: saat farkı için bir önceki ve bir sonraki zaman dilimi de kabul edilir.
	skew = 1
)

var b32 = base32.StdEncoding.WithPadding(base32.NoPadding)

// NewSecret 160 bitlik rastgele bir gizli anahtar üretir (base32, doğrulama uygulamalarının beklediği biçim).
func NewSecret() (string, error) {
	raw := make([]byte, 20)
	if _, err := rand.Read(raw); err != nil {
		return "", err
	}
	return b32.EncodeToString(raw), nil
}

// Step verilen anın zaman dilimi numarasıdır.
func Step(at time.Time) int64 {
	return at.Unix() / int64(Period/time.Second)
}

// Code verilen zaman dilimi için 6 haneli kodu üretir.
func Code(secret string, step int64) (string, error) {
	key, err := b32.DecodeString(strings.ToUpper(strings.TrimSpace(secret)))
	if err != nil || len(key) == 0 {
		return "", errors.New("totp: geçersiz gizli anahtar")
	}
	var counter [8]byte
	binary.BigEndian.PutUint64(counter[:], uint64(step))
	mac := hmac.New(sha1.New, key)
	mac.Write(counter[:])
	sum := mac.Sum(nil)
	offset := sum[len(sum)-1] & 0x0f
	value := binary.BigEndian.Uint32(sum[offset:offset+4]) & 0x7fffffff
	return fmt.Sprintf("%0*d", digits, value%1000000), nil
}

// Verify kodu şimdiki, bir önceki ve bir sonraki zaman dilimine karşı dener. Eşleşen dilimi döner;
// çağıran bu dilimi kaydederek aynı kodun ikinci kez kullanılmasını engeller.
func Verify(secret string, code string, at time.Time) (int64, bool) {
	code = NormalizeCode(code)
	if len(code) != digits {
		return 0, false
	}
	current := Step(at)
	for delta := int64(-skew); delta <= skew; delta++ {
		expected, err := Code(secret, current+delta)
		if err != nil {
			return 0, false
		}
		if subtle.ConstantTimeCompare([]byte(expected), []byte(code)) == 1 {
			return current + delta, true
		}
	}
	return 0, false
}

// NormalizeCode kullanıcının yazdığı koddaki boşluk ve tireleri atar.
func NormalizeCode(code string) string {
	return strings.NewReplacer(" ", "", "-", "", "\t", "").Replace(strings.TrimSpace(code))
}

// URL doğrulama uygulamasının QR koddan okuduğu otpauth adresidir.
func URL(issuer string, account string, secret string) string {
	label := url.PathEscape(issuer + ":" + account)
	query := url.Values{}
	query.Set("secret", secret)
	query.Set("issuer", issuer)
	query.Set("algorithm", "SHA1")
	query.Set("digits", fmt.Sprint(digits))
	query.Set("period", fmt.Sprint(int(Period/time.Second)))
	return "otpauth://totp/" + label + "?" + query.Encode()
}

// DeriveKey uygulama sırrından, gizli anahtarları şifrelemek için ayrı bir AES-256 anahtarı türetir.
func DeriveKey(appSecret string) []byte {
	sum := sha256.Sum256([]byte("ogta-two-factor-v1|" + appSecret))
	return sum[:]
}

// Seal metni AES-256-GCM ile şifreler; çıktı "v1:" önekli base64'tür.
func Seal(key []byte, plaintext string) (string, error) {
	block, err := aes.NewCipher(key)
	if err != nil {
		return "", err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", err
	}
	nonce := make([]byte, gcm.NonceSize())
	if _, err := rand.Read(nonce); err != nil {
		return "", err
	}
	return "v1:" + base64.StdEncoding.EncodeToString(gcm.Seal(nonce, nonce, []byte(plaintext), nil)), nil
}

// Open, Seal ile şifrelenmiş metni çözer.
func Open(key []byte, sealed string) (string, error) {
	encoded, ok := strings.CutPrefix(sealed, "v1:")
	if !ok {
		return "", errors.New("totp: bilinmeyen şifreleme biçimi")
	}
	raw, err := base64.StdEncoding.DecodeString(encoded)
	if err != nil {
		return "", err
	}
	block, err := aes.NewCipher(key)
	if err != nil {
		return "", err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", err
	}
	if len(raw) < gcm.NonceSize() {
		return "", errors.New("totp: şifreli veri eksik")
	}
	plain, err := gcm.Open(nil, raw[:gcm.NonceSize()], raw[gcm.NonceSize():], nil)
	if err != nil {
		return "", err
	}
	return string(plain), nil
}

// RecoveryCodeCount kurulumda verilen yedek kod sayısıdır.
const RecoveryCodeCount = 10

// NewRecoveryCodes telefon kaybında kullanılacak tek kullanımlık yedek kodları üretir ("abcde-fghij").
func NewRecoveryCodes() ([]string, error) {
	codes := make([]string, 0, RecoveryCodeCount)
	for len(codes) < RecoveryCodeCount {
		raw := make([]byte, 7)
		if _, err := rand.Read(raw); err != nil {
			return nil, err
		}
		text := strings.ToLower(b32.EncodeToString(raw))[:10]
		codes = append(codes, text[:5]+"-"+text[5:])
	}
	return codes, nil
}

// HashRecoveryCode yedek kodun veritabanında saklanan özetidir. Kodlar 50 bit rastgele olduğundan
// yavaş bir özet gerekmez.
func HashRecoveryCode(code string) string {
	sum := sha256.Sum256([]byte(strings.ToLower(NormalizeCode(code))))
	return hex.EncodeToString(sum[:])
}

// LooksLikeRecoveryCode girilen değerin 6 haneli kod değil yedek kod olduğunu söyler.
func LooksLikeRecoveryCode(code string) bool {
	return len(NormalizeCode(code)) == 10
}
