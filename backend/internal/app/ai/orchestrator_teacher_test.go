package ai

import (
	"regexp"
	"testing"

	observationdomain "ots/backend/internal/domain/observation"
)

func TestSanitizeObservationNoteAndCategory(t *testing.T) {
	tests := []struct {
		name         string
		content      string
		wantNote     string
		wantCategory observationdomain.Category
	}{
		{
			name:         "iki nokta sonrası not",
			content:      "Efe Demir adlı öğrenciye dikkat gözlemi ekle: Derste sık sık dalıp gidiyor",
			wantNote:     "Derste sık sık dalıp gidiyor.",
			wantCategory: observationdomain.CategoryAttention,
		},
		{
			name:         "gözlem kelimesi bölünmez",
			content:      "Efe Demir adlı öğrenciye dikkat gözlemi ekle: arkadaşlarıyla gözlem yaptığı etkinlikte çok odaklıydı.",
			wantNote:     "Arkadaşlarıyla gözlem yaptığı etkinlikte çok odaklıydı.",
			wantCategory: observationdomain.CategoryAttention,
		},
		{
			name:         "davranış kategorisi komuttan",
			content:      "Ali Kaya isimli öğrenciye davranış gözlemi kaydet: Teneffüste arkadaşını itti.",
			wantNote:     "Teneffüste arkadaşını itti.",
			wantCategory: observationdomain.CategoryBehavior,
		},
		{
			name:         "katılım ve virgülle ayrılmış not",
			content:      "Zeynep Ak adlı öğrenciye katılım gözlemi ekle, bugün derse hiç söz almadı",
			wantNote:     "Bugün derse hiç söz almadı.",
			wantCategory: observationdomain.CategoryParticipation,
		},
		{
			name:         "cümle sonrası not, kategori notta",
			content:      "Defne Yılmaz adlı öğrenciye analiz raporu girmeni istiyorum. Dikkat dağınıklığı var, derste başka şeylerle oynuyor.",
			wantNote:     "Dikkat dağınıklığı var, derste başka şeylerle oynuyor.",
			wantCategory: observationdomain.CategoryAttention,
		},
		{
			name:         "tek cümle: komut kelimeleri ayıklanır",
			content:      "Defne Yılmaz adlı öğrenciye derste sık sık dalıp gittiğine dair dikkat gözlemi ekle",
			wantNote:     "Derste sık sık dalıp gittiğine.",
			wantCategory: observationdomain.CategoryAttention,
		},
		{
			name:         "not yoksa kategoriye uygun varsayılan",
			content:      "Defne Yılmaz adlı öğrenciye sosyal gözlem eklemeni istiyorum.",
			wantNote:     "Sosyal uyumuna ilişkin bir gözlem kaydedildi.",
			wantCategory: observationdomain.CategorySocial,
		},
		{
			name:         "not ekle komutu akademik sayılmaz",
			content:      "Efe Demir adlı öğrenciye not ekle: Ödevlerini düzenli getiriyor.",
			wantNote:     "Ödevlerini düzenli getiriyor.",
			wantCategory: observationdomain.CategoryTeacherNote,
		},
		{
			name:         "klinik etiket nötrlenir (büyük/küçük harf)",
			content:      "Efe Demir adlı öğrenciye gözlem ekle: DEHB olabilir, yerinde duramıyor.",
			wantNote:     "Gözlemlenen davranış olabilir, yerinde duramıyor.",
			wantCategory: observationdomain.CategoryTeacherNote,
		},
		{
			name:         "saat içeren not iki noktadan bölünmez",
			content:      "Efe Demir adlı öğrenciye dikkat gözlemi ekle: Saat 10:30 dersinde uyudu.",
			wantNote:     "Saat 10:30 dersinde uyudu.",
			wantCategory: observationdomain.CategoryAttention,
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			if got := sanitizeObservationNote(tc.content); got != tc.wantNote {
				t.Fatalf("not = %q, beklenen %q", got, tc.wantNote)
			}
			if got := inferObservationCategory(tc.content); got != tc.wantCategory {
				t.Fatalf("kategori = %q, beklenen %q", got, tc.wantCategory)
			}
		})
	}
}

func TestExtractStudentQueryVariants(t *testing.T) {
	casePattern := regexp.MustCompile(`(?i)vaka özeti`)
	tests := []struct {
		name    string
		content string
		pattern *regexp.Regexp
		want    string
	}{
		{name: "adlı işaretçisi", content: "Efe Demir adlı öğrenciye dikkat gözlemi ekle: x", want: "Efe Demir"},
		{name: "genel ifade öğrenci adı değildir", content: "Bir öğrenci için rehberlik notu oluştur", want: ""},
		{name: "isimle başlayan vaka özeti", content: "Efe Demir vaka özeti", pattern: casePattern, want: "Efe Demir"},
		{name: "iyelik ekli vaka özeti", content: "Efe Demir'in vaka özeti", pattern: casePattern, want: "Efe Demir"},
		{name: "isimsiz vaka özeti", content: "vaka özeti", pattern: casePattern, want: ""},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got := extractStudentQuery(tc.content)
			if tc.pattern != nil {
				got = extractStudentQueryBefore(tc.content, tc.pattern)
			}
			if got != tc.want {
				t.Fatalf("sorgu = %q, beklenen %q", got, tc.want)
			}
		})
	}
}

func TestTeacherSchedulePatterns(t *testing.T) {
	tests := []struct {
		content    string
		wantToday  bool
		wantActive bool
	}{
		{content: "Bugünkü derslerimi özetle", wantToday: true},
		{content: "bugün hangi derslerim var?", wantToday: true},
		{content: "Yoklama için aktif dersimi bul", wantActive: true},
		{content: "Sıradaki dersim ne?", wantActive: true},
		{content: "Efe Demir adlı öğrenciye dikkat gözlemi ekle: x"},
	}
	for _, tc := range tests {
		if got := teacherTodayLessonsPattern.MatchString(tc.content); got != tc.wantToday {
			t.Fatalf("%q bugünkü dersler = %v, beklenen %v", tc.content, got, tc.wantToday)
		}
		if got := teacherActiveLessonPattern.MatchString(tc.content); got != tc.wantActive {
			t.Fatalf("%q aktif ders = %v, beklenen %v", tc.content, got, tc.wantActive)
		}
	}
}
