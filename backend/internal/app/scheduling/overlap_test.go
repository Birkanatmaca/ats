package scheduling

import (
	"errors"
	"testing"

	domain "ots/backend/internal/domain/scheduling"
)

func TestValidateLessonsDetectsPartialClassOverlap(t *testing.T) {
	// Hata senaryosu: 5/A Pazartesi 14:00-14:40 ve 14:20-15:00 (başlangıçlar farklı ama kesişiyor).
	lessons := []domain.Lesson{
		{ID: "l1", ClassID: "5a", ClassName: "5/A", TeacherID: "t1", TeacherName: "Ali", DayOfWeek: 1, StartTime: "14:00", EndTime: "14:40"},
		{ID: "l2", ClassID: "5a", ClassName: "5/A", TeacherID: "t2", TeacherName: "Ayşe", DayOfWeek: 1, StartTime: "14:20", EndTime: "15:00"},
	}
	result := ValidateLessons(lessons, nil)
	if result.Valid {
		t.Fatal("kısmi çakışan dersler geçerli sayılmamalı")
	}
	conflicts := BuildConflictsResult(lessons, nil)
	if conflicts.Valid || len(conflicts.Conflicts) != 1 || conflicts.Conflicts[0].Type != "class" {
		t.Fatalf("tek sınıf çakışması bekleniyordu, gelen: %+v", conflicts.Conflicts)
	}
}

func TestFindLessonOverlapsTeacherAndRoom(t *testing.T) {
	lessons := []domain.Lesson{
		{ID: "l1", ClassID: "c1", TeacherID: "t1", Room: "101", DayOfWeek: 2, StartTime: "09:00", EndTime: "09:40"},
		{ID: "l2", ClassID: "c2", TeacherID: "t1", Room: " 101", DayOfWeek: 2, StartTime: "09:30", EndTime: "10:10"},
	}
	types := map[string]bool{}
	for _, item := range FindLessonOverlaps(lessons) {
		types[item.Type] = true
	}
	if !types["teacher"] || !types["room"] || types["class"] {
		t.Fatalf("öğretmen ve derslik çakışması bekleniyordu, gelen: %v", types)
	}
}

func TestFindLessonOverlapsIgnoresAdjacentAndOtherDays(t *testing.T) {
	lessons := []domain.Lesson{
		{ID: "l1", ClassID: "c1", TeacherID: "t1", DayOfWeek: 1, StartTime: "08:00", EndTime: "08:40"},
		{ID: "l2", ClassID: "c1", TeacherID: "t1", DayOfWeek: 1, StartTime: "08:40", EndTime: "09:20"},
		{ID: "l3", ClassID: "c1", TeacherID: "t1", DayOfWeek: 2, StartTime: "08:00", EndTime: "08:40"},
	}
	if overlaps := FindLessonOverlaps(lessons); len(overlaps) != 0 {
		t.Fatalf("bitişik/farklı gün dersleri çakışmamalı: %+v", overlaps)
	}
}

func TestValidateLessonsRejectsInvalidRange(t *testing.T) {
	lessons := []domain.Lesson{{ID: "l1", ClassID: "c1", DayOfWeek: 1, StartTime: "10:00", EndTime: "09:00"}}
	if ValidateLessons(lessons, nil).Valid {
		t.Fatal("bitişi başlangıçtan önce olan ders geçersiz olmalı")
	}
}

func TestLessonConflictsForEditedLesson(t *testing.T) {
	existing := []domain.Lesson{
		{ID: "l1", ClassID: "c1", ClassName: "5/A", TeacherID: "t1", DayOfWeek: 1, StartTime: "08:00", EndTime: "08:40"},
		{ID: "l2", ClassID: "c1", ClassName: "5/A", TeacherID: "t2", DayOfWeek: 1, StartTime: "08:50", EndTime: "09:30"},
	}
	moved := existing[1]
	moved.StartTime, moved.EndTime = "08:20", "09:00"
	messages := LessonConflicts(moved, existing)
	if len(messages) != 1 {
		t.Fatalf("tek çakışma mesajı bekleniyordu: %v", messages)
	}
	var err error = &ConflictError{Messages: messages}
	var conflictErr *ConflictError
	if !errors.As(err, &conflictErr) || conflictErr.Error() == "" {
		t.Fatal("ConflictError errors.As ile yakalanmalı")
	}
	// Kendisiyle çakışma sayılmaz.
	if got := LessonConflicts(existing[1], existing); len(got) != 0 {
		t.Fatalf("değişmeyen ders çakışma üretmemeli: %v", got)
	}
}
