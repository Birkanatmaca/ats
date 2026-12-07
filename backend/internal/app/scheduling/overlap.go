package scheduling

import (
	"fmt"
	"sort"
	"strings"

	domain "ots/backend/internal/domain/scheduling"
)

// LessonOverlap, aynı sınıf/öğretmen/derslik için zaman aralığı kesişen iki dersi tanımlar.
type LessonOverlap struct {
	Type      string // class | teacher | room
	Message   string
	LessonIDs []string
}

// ConflictError, ders düzenlemesi sert çakışma yarattığında döner; mesaj kullanıcıya gösterilebilir.
type ConflictError struct {
	Messages []string
}

func (e *ConflictError) Error() string {
	if len(e.Messages) == 0 {
		return "Ders programında çakışma var."
	}
	return strings.Join(e.Messages, " ")
}

var dayNames = map[int]string{1: "Pazartesi", 2: "Salı", 3: "Çarşamba", 4: "Perşembe", 5: "Cuma", 6: "Cumartesi", 7: "Pazar"}

func dayLabel(day int) string {
	if name, ok := dayNames[day]; ok {
		return name
	}
	return fmt.Sprintf("%d. gün", day)
}

// lessonInterval, dersin dakika cinsinden [başlangıç, bitiş) aralığını döner.
// Bitiş eksik/geçersizse en az 1 dakikalık aralık kabul edilir; böylece aynı başlangıç yine çakışır.
func lessonInterval(lesson domain.Lesson) (int, int, bool) {
	start := scheduleTimeToMinutes(lesson.StartTime)
	if start < 0 {
		return 0, 0, false
	}
	end := scheduleTimeToMinutes(lesson.EndTime)
	if end <= start {
		end = start + 1
	}
	return start, end, true
}

// IntervalsOverlap, yarı açık iki aralığın kesişip kesişmediğini söyler (bitişik dersler çakışmaz).
func IntervalsOverlap(aStart, aEnd, bStart, bEnd int) bool {
	return aStart < bEnd && bStart < aEnd
}

func lessonsOverlap(a, b domain.Lesson) bool {
	if a.DayOfWeek != b.DayOfWeek {
		return false
	}
	aStart, aEnd, okA := lessonInterval(a)
	bStart, bEnd, okB := lessonInterval(b)
	if !okA || !okB {
		return false
	}
	return IntervalsOverlap(aStart, aEnd, bStart, bEnd)
}

func lessonRangeText(lesson domain.Lesson) string {
	return normalizeScheduleTime(lesson.StartTime) + "-" + normalizeScheduleTime(lesson.EndTime)
}

func overlapPair(kind string, a, b domain.Lesson) LessonOverlap {
	day := dayLabel(a.DayOfWeek)
	var message string
	switch kind {
	case "class":
		message = fmt.Sprintf("%s sınıfında %s günü %s ve %s dersleri çakışıyor.", a.ClassName, day, lessonRangeText(a), lessonRangeText(b))
	case "teacher":
		message = fmt.Sprintf("%s öğretmeninin %s günü %s ve %s dersleri çakışıyor.", a.TeacherName, day, lessonRangeText(a), lessonRangeText(b))
	default:
		message = fmt.Sprintf("%s dersliğinde %s günü %s ve %s dersleri çakışıyor.", a.Room, day, lessonRangeText(a), lessonRangeText(b))
	}
	return LessonOverlap{Type: kind, Message: message, LessonIDs: []string{a.ID, b.ID}}
}

// FindLessonOverlaps, sınıf, öğretmen ve derslik bazında gerçek aralık kesişimlerini bulur.
func FindLessonOverlaps(lessons []domain.Lesson) []LessonOverlap {
	sorted := make([]domain.Lesson, len(lessons))
	copy(sorted, lessons)
	sort.SliceStable(sorted, func(i, j int) bool {
		if sorted[i].DayOfWeek != sorted[j].DayOfWeek {
			return sorted[i].DayOfWeek < sorted[j].DayOfWeek
		}
		return scheduleTimeToMinutes(sorted[i].StartTime) < scheduleTimeToMinutes(sorted[j].StartTime)
	})

	out := []LessonOverlap{}
	for i := 0; i < len(sorted); i++ {
		for j := i + 1; j < len(sorted); j++ {
			a, b := sorted[i], sorted[j]
			if a.DayOfWeek != b.DayOfWeek {
				break
			}
			if !lessonsOverlap(a, b) {
				continue
			}
			if a.ClassID != "" && a.ClassID == b.ClassID {
				out = append(out, overlapPair("class", a, b))
			}
			if a.TeacherID != "" && a.TeacherID == b.TeacherID {
				out = append(out, overlapPair("teacher", a, b))
			}
			if a.Room != "" && strings.EqualFold(strings.TrimSpace(a.Room), strings.TrimSpace(b.Room)) {
				out = append(out, overlapPair("room", a, b))
			}
		}
	}
	return out
}

// LessonConflicts, aday dersin diğer derslerle (kendisi hariç) çakışmalarını Türkçe mesaj olarak döner.
func LessonConflicts(candidate domain.Lesson, others []domain.Lesson) []string {
	messages := []string{}
	for _, item := range invalidLessonRanges([]domain.Lesson{candidate}) {
		messages = append(messages, item.message)
	}
	for _, other := range others {
		if other.ID == candidate.ID || !lessonsOverlap(candidate, other) {
			continue
		}
		if candidate.ClassID != "" && candidate.ClassID == other.ClassID {
			messages = append(messages, overlapPair("class", candidate, other).Message)
		}
		if candidate.TeacherID != "" && candidate.TeacherID == other.TeacherID {
			messages = append(messages, overlapPair("teacher", candidate, other).Message)
		}
		if candidate.Room != "" && strings.EqualFold(strings.TrimSpace(candidate.Room), strings.TrimSpace(other.Room)) {
			messages = append(messages, overlapPair("room", candidate, other).Message)
		}
	}
	return messages
}

// invalidLessonRanges, bitişi başlangıçtan önce/eşit olan dersleri işaretler.
func invalidLessonRanges(lessons []domain.Lesson) []availabilityConflict {
	out := []availabilityConflict{}
	for _, lesson := range lessons {
		if strings.TrimSpace(lesson.EndTime) == "" {
			continue
		}
		start := scheduleTimeToMinutes(lesson.StartTime)
		end := scheduleTimeToMinutes(lesson.EndTime)
		if start < 0 || end < 0 || end <= start {
			out = append(out, availabilityConflict{
				lessonID: lesson.ID,
				message:  fmt.Sprintf("%s sınıfının %s günü %s dersinin saat aralığı geçersiz.", lesson.ClassName, dayLabel(lesson.DayOfWeek), lessonRangeText(lesson)),
			})
		}
	}
	return out
}
