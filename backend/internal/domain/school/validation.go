package school

import (
	"errors"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"
)

var (
	ErrDuplicateClassName = errors.New("duplicate class name")
	ErrClassHasStudents   = errors.New("class has active students")
	ErrClassHasLessons    = errors.New("class has scheduled lessons")
)

// MaxStudentNameLength ad ve soyad alanları için karakter sınırıdır.
const MaxStudentNameLength = 100

// MaxSchoolNumberLength okul numarası için karakter sınırıdır.
const MaxSchoolNumberLength = 50

// MaxClassNameLength sınıf adı için karakter sınırıdır.
const MaxClassNameLength = 100

// ValidationError kullanıcıya gösterilecek Türkçe hata mesajını taşır.
// errors.Is(err, ErrInvalidInput) true döner; böylece mevcut 400 eşlemeleri çalışmaya devam eder.
type ValidationError struct {
	Message string
}

func (e *ValidationError) Error() string { return e.Message }

func (e *ValidationError) Is(target error) bool { return target == ErrInvalidInput }

// Invalid verilen mesajla bir doğrulama hatası üretir.
func Invalid(message string) error {
	return &ValidationError{Message: message}
}

// ValidationMessage hata bir ValidationError ise mesajını döner.
func ValidationMessage(err error) (string, bool) {
	var verr *ValidationError
	if errors.As(err, &verr) {
		return verr.Message, true
	}
	return "", false
}

// ValidateStudentName ad/soyad uzunluğunu denetler.
func ValidateStudentName(firstName, lastName string) error {
	if utf8.RuneCountInString(strings.TrimSpace(firstName)) > MaxStudentNameLength {
		return Invalid("Öğrenci adı en fazla 100 karakter olabilir.")
	}
	if utf8.RuneCountInString(strings.TrimSpace(lastName)) > MaxStudentNameLength {
		return Invalid("Öğrenci soyadı en fazla 100 karakter olabilir.")
	}
	return nil
}

// ValidateSchoolNumber okul numarasını denetler.
func ValidateSchoolNumber(value string) error {
	value = strings.TrimSpace(value)
	if value == "" {
		return Invalid("Okul numarası zorunludur.")
	}
	if utf8.RuneCountInString(value) > MaxSchoolNumberLength {
		return Invalid("Okul numarası en fazla 50 karakter olabilir.")
	}
	return nil
}

// NormalizeBirthDate doğum tarihini YYYY-MM-DD biçiminde doğrular. Boş değer geçerlidir.
// Takvimde olmayan (ör. 2014-02-29), farklı biçimli (ör. 15.03.2014) ve gelecekteki tarihler reddedilir.
func NormalizeBirthDate(value string, now time.Time) (string, error) {
	value = strings.TrimSpace(value)
	if value == "" {
		return "", nil
	}
	parsed, err := time.Parse("2006-01-02", value)
	if err != nil {
		if withTime, rfcErr := time.Parse(time.RFC3339, value); rfcErr == nil {
			parsed = time.Date(withTime.Year(), withTime.Month(), withTime.Day(), 0, 0, 0, 0, time.UTC)
		} else {
			return "", Invalid("Doğum tarihi geçerli bir tarih olmalıdır (YYYY-AA-GG).")
		}
	}
	today := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.UTC)
	if parsed.After(today) {
		return "", Invalid("Doğum tarihi gelecekte olamaz.")
	}
	if parsed.Year() < 1900 {
		return "", Invalid("Doğum tarihi geçerli bir tarih olmalıdır (YYYY-AA-GG).")
	}
	return parsed.Format("2006-01-02"), nil
}

// NormalizeGender cinsiyeti "female"/"male" olarak normalleştirir. Boş değer geçerlidir.
func NormalizeGender(value string) (string, error) {
	switch FoldTurkish(strings.TrimSpace(value)) {
	case "":
		return "", nil
	case "female", "f", "kiz", "k", "kadin":
		return "female", nil
	case "male", "m", "erkek", "e":
		return "male", nil
	default:
		return "", Invalid("Cinsiyet 'Kız' veya 'Erkek' olmalıdır.")
	}
}

// NormalizePhone telefon numarasını doğrular. Boş değer geçerlidir; rakam, boşluk, +, -, ( ) dışında
// karakter içeremez ve 10-15 rakamdan oluşmalıdır.
func NormalizePhone(value string) (string, error) {
	value = strings.TrimSpace(value)
	if value == "" {
		return "", nil
	}
	digits := 0
	for index, char := range value {
		switch {
		case unicode.IsDigit(char):
			digits++
		case char == ' ' || char == '-' || char == '(' || char == ')':
		case char == '+' && index == 0:
		default:
			return "", Invalid("Veli telefonu geçerli bir telefon numarası olmalıdır.")
		}
	}
	if digits < 10 || digits > 15 {
		return "", Invalid("Veli telefonu geçerli bir telefon numarası olmalıdır.")
	}
	return value, nil
}

var turkishFolder = strings.NewReplacer(
	"Ç", "c", "ç", "c",
	"Ğ", "g", "ğ", "g",
	"İ", "i", "I", "i", "ı", "i",
	"Ö", "o", "ö", "o",
	"Ş", "s", "ş", "s",
	"Ü", "u", "ü", "u",
	"Â", "a", "â", "a",
	"Î", "i", "î", "i",
	"Û", "u", "û", "u",
)

// FoldTurkish Türkçe karakterleri ASCII karşılıklarına çevirip küçük harfe indirger
// ("Ayşe" ve "AYSE" aynı sonucu verir). Aramada kullanılır.
func FoldTurkish(value string) string {
	return strings.ToLower(turkishFolder.Replace(value))
}

// TurkishFoldSQL bir SQL ifadesini FoldTurkish ile aynı şekilde katlayan ifadeyi döner.
func TurkishFoldSQL(expr string) string {
	return "lower(translate(" + expr + ", 'ÇçĞğİIıÖöŞşÜüÂâÎîÛû', 'ccggiiioossuuaaiiuu'))"
}

// EscapeLike LIKE desenindeki %, _ ve \ karakterlerini kaçışlar (ESCAPE '\' ile kullanılır).
func EscapeLike(value string) string {
	return strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`).Replace(value)
}
