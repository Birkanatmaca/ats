package ai

import (
	"context"
	"fmt"
	"regexp"
	"sort"
	"strings"
	"unicode"

	aidomain "ots/backend/internal/domain/ai"
	"ots/backend/internal/domain/identity"
	observationdomain "ots/backend/internal/domain/observation"
	schedulingdomain "ots/backend/internal/domain/scheduling"
)

var (
	// Öğretmen asistanının ders programı niyetleri.
	teacherTodayLessonsPattern = regexp.MustCompile(`(?i)(bugünkü ders|bugünün ders|bugün(kü)? (hangi|ne) ders|bugün derslerim|günlük programım|bugünkü programım)`)
	teacherActiveLessonPattern = regexp.MustCompile(`(?i)(aktif ders|şu anki ders|şimdiki ders|sıradaki ders|yoklama (için|alacağım|alınacak)|hangi derse? (giriyorum|gireceğim))`)

	// Gözlem komutundaki komut/kategori kelimeleri; not metninden ayıklanır.
	observationCommandWords = map[string]bool{
		"öğrenci": true, "öğrenciye": true, "öğrencinin": true, "öğrenciyle": true, "öğrencisine": true, "öğrencim": true,
		"için": true, "hakkında": true, "dair": true, "ilgili": true, "bir": true, "yeni": true, "lütfen": true, "ve": true,
		"dikkat": true, "odak": true, "davranış": true, "davranis": true, "katılım": true, "katilim": true, "sosyal": true,
		"devamsızlık": true, "devamsizlik": true, "akademik": true, "durumu": true, "öğretmen": true,
		"gözlem": true, "gözlemi": true, "gözlemini": true, "gözlemlerine": true, "gözlemine": true,
		"not": true, "notu": true, "notunu": true, "kaydı": true, "kayıt": true, "kaydını": true,
		"analiz": true, "raporu": true, "rapor": true,
		"ekle": true, "ekler": true, "eklemeni": true, "ekleyin": true, "ekleyebilir": true, "ekleyelim": true,
		"kaydet": true, "kaydeder": true, "kaydetmeni": true, "oluştur": true, "oluşturur": true, "oluşturmanı": true,
		"gir": true, "girer": true, "girmeni": true, "yaz": true, "yazar": true, "yazmanı": true,
		"misin": true, "mısın": true, "misiniz": true, "mısınız": true, "istiyorum": true, "rica": true, "ederim": true,
	}
	studentNameMarkers = map[string]bool{"adlı": true, "adli": true, "isimli": true, "ismindeki": true, "adındaki": true}
)

func turkishLower(value string) string {
	return strings.ToLowerSpecial(unicode.TurkishCase, value)
}

func trimWordPunct(word string) string {
	return strings.TrimFunc(word, func(r rune) bool { return unicode.IsPunct(r) && r != '\'' })
}

// splitObservationCommand gözlem komutunu komut kısmı ve not gövdesi olarak ayırır.
// Öncelik: ":" → cümle sonu → virgül/tire. Ayırıcı yoksa gövde boş döner.
func splitObservationCommand(content string) (command, body string) {
	text := strings.TrimSpace(content)
	if idx := strings.Index(text, ":"); idx >= 0 {
		head := text[:idx]
		if observationIntentPattern.MatchString(head) || containsNameMarker(head) || strings.Contains(turkishLower(head), "öğrenci") {
			return strings.TrimSpace(head), strings.TrimSpace(text[idx+1:])
		}
	}
	for _, sep := range []string{"\n", ". ", "! ", "? ", ", ", " - ", " – "} {
		if idx := strings.Index(text, sep); idx > 0 {
			head := text[:idx]
			if observationIntentPattern.MatchString(head) || containsNameMarker(head) {
				return strings.TrimSpace(head), strings.TrimSpace(text[idx+len(sep):])
			}
		}
	}
	return text, ""
}

func containsNameMarker(text string) bool {
	for _, word := range strings.Fields(turkishLower(text)) {
		if studentNameMarkers[trimWordPunct(word)] {
			return true
		}
	}
	return false
}

// stripObservationCommand tek cümlelik komuttan öğrenci adını ve komut kelimelerini atar.
func stripObservationCommand(command string) string {
	words := strings.Fields(command)
	start := 0
	markerFound := false
	for i, word := range words {
		if studentNameMarkers[trimWordPunct(turkishLower(word))] {
			start = i + 1
			markerFound = true
			break
		}
	}
	if !markerFound {
		for i, word := range words {
			lower := trimWordPunct(turkishLower(word))
			if strings.HasPrefix(lower, "öğrenci") && i > 0 {
				start = i + 1
				markerFound = true
				break
			}
		}
	}
	words = words[start:]
	if markerFound {
		for len(words) > 0 && observationCommandWords[trimWordPunct(turkishLower(words[0]))] {
			words = words[1:]
		}
	}
	for len(words) > 0 && observationCommandWords[trimWordPunct(turkishLower(words[len(words)-1]))] {
		words = words[:len(words)-1]
	}
	return strings.TrimSpace(strings.Join(words, " "))
}

// extractObservationNote komuttan yalnızca gözlem metnini çıkarır.
func extractObservationNote(content string) string {
	command, body := splitObservationCommand(content)
	if body != "" {
		return body
	}
	return stripObservationCommand(command)
}

func observationCategoryFromText(text string) (observationdomain.Category, bool) {
	lower := turkishLower(text)
	switch {
	case strings.Contains(lower, "dikkat"), strings.Contains(lower, "odak"):
		return observationdomain.CategoryAttention, true
	case strings.Contains(lower, "davranış"), strings.Contains(lower, "davranis"):
		return observationdomain.CategoryBehavior, true
	case strings.Contains(lower, "katılım"), strings.Contains(lower, "katilim"):
		return observationdomain.CategoryParticipation, true
	case strings.Contains(lower, "sosyal"), strings.Contains(lower, "arkadaş"):
		return observationdomain.CategorySocial, true
	case strings.Contains(lower, "devamsız"), strings.Contains(lower, "devamsiz"):
		return observationdomain.CategoryAbsenceRisk, true
	case strings.Contains(lower, "akademik"), strings.Contains(lower, "başarı"), strings.Contains(lower, "notları düş"):
		return observationdomain.CategoryAcademicDrop, true
	}
	return observationdomain.CategoryTeacherNote, false
}

func defaultObservationNote(category observationdomain.Category) string {
	switch category {
	case observationdomain.CategoryAttention:
		return "Derste dikkatini sürdürmekte zorlandığı gözlemlendi."
	case observationdomain.CategoryBehavior:
		return "Derste davranışına ilişkin takip gerektiren bir durum gözlemlendi."
	case observationdomain.CategoryParticipation:
		return "Derse katılımına ilişkin bir gözlem kaydedildi."
	case observationdomain.CategorySocial:
		return "Sosyal uyumuna ilişkin bir gözlem kaydedildi."
	case observationdomain.CategoryAbsenceRisk:
		return "Devam durumuna ilişkin takip gerektiren bir durum gözlemlendi."
	case observationdomain.CategoryAcademicDrop:
		return "Akademik performansında düşüş gözlemlendi."
	default:
		return "Öğretmen gözlem notu eklendi."
	}
}

// --- Ders programı niyetleri ---

func lessonDayMatches(lesson schedulingdomain.Lesson, weekday int) bool {
	return lesson.DayOfWeek%7 == weekday
}

func (s *Service) teacherTodayLessons(ctx context.Context, principal identity.Principal) []schedulingdomain.Lesson {
	if s.scheduling == nil {
		return nil
	}
	weekday := int(s.clock().Local().Weekday())
	out := []schedulingdomain.Lesson{}
	for _, lesson := range s.scheduling.TeacherCalendar(ctx, principal.TenantID, principal.UserID) {
		if lessonDayMatches(lesson, weekday) {
			out = append(out, lesson)
		}
	}
	sort.SliceStable(out, func(i, j int) bool { return out[i].StartTime < out[j].StartTime })
	return out
}

func formatLessonLine(lesson schedulingdomain.Lesson) string {
	line := fmt.Sprintf("- %s–%s %s (%s)", hhmm(lesson.StartTime), hhmm(lesson.EndTime), lesson.SubjectName, lesson.ClassName)
	if strings.TrimSpace(lesson.Room) != "" {
		line += ", derslik: " + lesson.Room
	}
	return line
}

func hhmm(value string) string {
	if len(value) >= 5 {
		return value[:5]
	}
	return value
}

// buildTeacherTodayLessonsReply bugünkü (yerel gün) dersleri listeler.
func (s *Service) buildTeacherTodayLessonsReply(ctx context.Context, principal identity.Principal) string {
	lessons := s.teacherTodayLessons(ctx, principal)
	if len(lessons) == 0 {
		return "Yayınlanmış ders programına göre bugün dersiniz görünmüyor."
	}
	lines := make([]string, 0, len(lessons)+1)
	lines = append(lines, fmt.Sprintf("Bugün %d dersiniz var:", len(lessons)))
	for _, lesson := range lessons {
		lines = append(lines, formatLessonLine(lesson))
	}
	return strings.Join(lines, "\n")
}

// buildTeacherActiveLessonReply yoklama için aktif dersi, yoksa bugünkü sıradaki dersi bulur.
func (s *Service) buildTeacherActiveLessonReply(ctx context.Context, principal identity.Principal) string {
	if s.scheduling == nil {
		return "Ders programı bilgisine şu an ulaşılamıyor."
	}
	now := s.clock()
	if lesson, ok := s.scheduling.ActiveLessonForTeacher(ctx, principal.TenantID, principal.UserID, now); ok {
		return fmt.Sprintf("Şu anki aktif dersiniz: %s – %s (%s–%s). Yoklamayı Yoklama ekranından bu ders için alabilirsiniz.",
			lesson.ClassName, lesson.SubjectName, hhmm(lesson.StartTime), hhmm(lesson.EndTime))
	}
	current := now.Local().Format("15:04")
	for _, lesson := range s.teacherTodayLessons(ctx, principal) {
		if hhmm(lesson.StartTime) > current {
			return fmt.Sprintf("Şu anda aktif dersiniz yok. Bugünkü sıradaki dersiniz %s'de: %s – %s. Yoklama, ders başlamadan 10 dakika önce açılır.",
				hhmm(lesson.StartTime), lesson.ClassName, lesson.SubjectName)
		}
	}
	return "Şu anda aktif dersiniz yok ve bugün için sıradaki ders görünmüyor."
}

func (s *Service) replyTeacherSchedule(ctx context.Context, principal identity.Principal, conversation aidomain.Conversation, content string) (aidomain.SendMessageResult, bool) {
	switch {
	case teacherActiveLessonPattern.MatchString(content):
		return s.assistantReply(conversation, s.buildTeacherActiveLessonReply(ctx, principal)), true
	case teacherTodayLessonsPattern.MatchString(content):
		return s.assistantReply(conversation, s.buildTeacherTodayLessonsReply(ctx, principal)), true
	}
	return aidomain.SendMessageResult{}, false
}
