package homework

import (
	"context"
	"errors"
	"testing"
	"time"

	domain "ots/backend/internal/domain/homework"
	memrepo "ots/backend/internal/repository/memory"
)

func newTestService(clock func() time.Time) *Service {
	store := memrepo.NewHomeworkStore(clock)
	// Sınıfa kayıtlı olmayan öğrenci teslim yapamaz; testlerdeki öğrenciler sınıflarına bağlanır.
	store.BindStudentToClass("student-1", "class-1")
	store.BindStudentToClass("s1", "c1")
	return NewService(store, clock)
}

func TestSubmitRejectsStudentOutsideClass(t *testing.T) {
	clock := func() time.Time { return time.Date(2026, time.June, 11, 10, 0, 0, 0, time.UTC) }
	svc := newTestService(clock)
	a, _ := svc.CreateAssignment(context.Background(), "t1", "teacher", domain.CreateAssignmentInput{ClassID: "c1", Title: "T", DueDate: "2026-07-01"})

	for _, studentID := range []string{"student-1", "unknown-student"} {
		if _, err := svc.SubmitAssignment(context.Background(), "t1", a.ID, studentID, domain.SubmitAssignmentInput{Content: "x"}); !errors.Is(err, ErrForbidden) {
			t.Fatalf("submit by %s: err = %v, want ErrForbidden", studentID, err)
		}
	}
}

func TestStudentAssignmentStatusLifecycle(t *testing.T) {
	now := time.Date(2026, time.June, 11, 10, 0, 0, 0, time.UTC)
	clock := func() time.Time { return now }
	svc := newTestService(clock)
	ctx := context.Background()
	staff := Actor{UserID: "teacher", Admin: true}

	a, _ := svc.CreateAssignment(ctx, "t1", "teacher", domain.CreateAssignmentInput{ClassID: "c1", Title: "T", DueDate: "2026-06-12"})

	statusOf := func() domain.StudentAssignment {
		t.Helper()
		items, err := svc.StudentAssignments(ctx, "t1", "s1")
		if err != nil || len(items) != 1 {
			t.Fatalf("student assignments = %+v, err = %v", items, err)
		}
		return items[0]
	}
	if got := statusOf().Status; got != domain.StatusPending {
		t.Fatalf("status = %s, want pending", got)
	}

	now = time.Date(2026, time.June, 14, 9, 0, 0, 0, time.UTC)
	if got := statusOf().Status; got != domain.StatusOverdue {
		t.Fatalf("status after due date = %s, want overdue", got)
	}

	sub, err := svc.SubmitAssignment(ctx, "t1", a.ID, "s1", domain.SubmitAssignmentInput{Content: "geç teslim"})
	if err != nil || !sub.Late {
		t.Fatalf("late submit: sub = %+v, err = %v", sub, err)
	}
	if got := statusOf().Status; got != domain.StatusSubmitted {
		t.Fatalf("status after submit = %s, want submitted", got)
	}

	score := 90.0
	if _, err := svc.GradeSubmission(ctx, "t1", staff, sub.ID, domain.GradeSubmissionInput{Score: &score, Feedback: "İyi"}); err != nil {
		t.Fatalf("grade: %v", err)
	}
	graded := statusOf()
	if graded.Status != domain.StatusGraded || graded.Submission == nil || graded.Submission.Score == nil || *graded.Submission.Score != 90 {
		t.Fatalf("graded view = %+v", graded)
	}

	// Yeniden teslim önceki değerlendirmeyi sıfırlar.
	if _, err := svc.SubmitAssignment(ctx, "t1", a.ID, "s1", domain.SubmitAssignmentInput{Content: "düzeltilmiş"}); err != nil {
		t.Fatalf("resubmit: %v", err)
	}
	if again := statusOf(); again.Status != domain.StatusSubmitted || again.Submission.Score != nil {
		t.Fatalf("resubmitted view = %+v", again)
	}
}

func TestCreateAndListAssignments(t *testing.T) {
	clock := func() time.Time { return time.Date(2026, time.June, 11, 10, 0, 0, 0, time.UTC) }
	svc := newTestService(clock)

	created, err := svc.CreateAssignment(context.Background(), "tenant-1", "teacher-1", domain.CreateAssignmentInput{
		ClassID:     "class-1",
		Course:      "Math",
		Title:       "Worksheet 1",
		Description: "Solve questions 1-10",
		DueDate:     "2026-06-20",
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if created.TenantID != "tenant-1" {
		t.Fatalf("expected tenant-1, got %s", created.TenantID)
	}

	items, err := svc.ListAssignments(context.Background(), "tenant-1", "class-1")
	if err != nil {
		t.Fatalf("unexpected list error: %v", err)
	}
	if len(items) != 1 {
		t.Fatalf("expected 1 item, got %d", len(items))
	}
}

func TestSubmitAssignmentIncreasesSubmissionCount(t *testing.T) {
	clock := func() time.Time { return time.Date(2026, time.June, 11, 10, 0, 0, 0, time.UTC) }
	svc := newTestService(clock)

	assignment, err := svc.CreateAssignment(context.Background(), "tenant-1", "teacher-1", domain.CreateAssignmentInput{
		ClassID: "class-1", Title: "HW", DueDate: "2026-06-20",
	})
	if err != nil {
		t.Fatalf("unexpected create error: %v", err)
	}

	_, err = svc.SubmitAssignment(context.Background(), "tenant-1", assignment.ID, "student-1", domain.SubmitAssignmentInput{Content: "done"})
	if err != nil {
		t.Fatalf("unexpected submit error: %v", err)
	}
	got, err := svc.GetAssignment(context.Background(), "tenant-1", assignment.ID)
	if err != nil {
		t.Fatalf("unexpected get error: %v", err)
	}
	if got.SubmissionCount != 1 {
		t.Fatalf("expected submission count 1, got %d", got.SubmissionCount)
	}
}

func TestCreateAssignmentValidatesInput(t *testing.T) {
	svc := newTestService(time.Now)
	_, err := svc.CreateAssignment(context.Background(), "tenant-1", "teacher-1", domain.CreateAssignmentInput{})
	if !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("expected ErrInvalidInput, got %v", err)
	}
}

func TestSubmitRequiresContentOrFile(t *testing.T) {
	clock := func() time.Time { return time.Date(2026, time.June, 11, 10, 0, 0, 0, time.UTC) }
	svc := newTestService(clock)

	a, _ := svc.CreateAssignment(context.Background(), "tenant-1", "teacher-1", domain.CreateAssignmentInput{
		ClassID: "c1", Title: "T", DueDate: "2026-07-01",
	})
	_, err := svc.SubmitAssignment(context.Background(), "tenant-1", a.ID, "student-1", domain.SubmitAssignmentInput{})
	if !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("expected ErrInvalidInput for empty submission, got %v", err)
	}
}

func TestSubmitUnknownAssignmentReturnsNotFound(t *testing.T) {
	svc := newTestService(time.Now)
	_, err := svc.SubmitAssignment(context.Background(), "tenant-1", "nonexistent-id", "student-1", domain.SubmitAssignmentInput{Content: "x"})
	if !errors.Is(err, ErrNotFound) {
		t.Fatalf("expected ErrNotFound, got %v", err)
	}
}

func TestListFiltersByClass(t *testing.T) {
	clock := func() time.Time { return time.Date(2026, time.June, 11, 10, 0, 0, 0, time.UTC) }
	svc := newTestService(clock)

	svc.CreateAssignment(context.Background(), "t1", "teacher", domain.CreateAssignmentInput{ClassID: "classA", Title: "HW-A", DueDate: "2026-07-01"})
	svc.CreateAssignment(context.Background(), "t1", "teacher", domain.CreateAssignmentInput{ClassID: "classB", Title: "HW-B", DueDate: "2026-07-01"})

	items, _ := svc.ListAssignments(context.Background(), "t1", "classA")
	if len(items) != 1 || items[0].ClassID != "classA" {
		t.Fatalf("expected 1 classA assignment, got %d", len(items))
	}
	all, _ := svc.ListAssignments(context.Background(), "t1", "")
	if len(all) != 2 {
		t.Fatalf("expected 2 total, got %d", len(all))
	}
}

func TestUpsertSubmission(t *testing.T) {
	clock := func() time.Time { return time.Date(2026, time.June, 11, 10, 0, 0, 0, time.UTC) }
	svc := newTestService(clock)

	a, _ := svc.CreateAssignment(context.Background(), "t1", "teacher", domain.CreateAssignmentInput{ClassID: "c1", Title: "T", DueDate: "2026-07-01"})

	svc.SubmitAssignment(context.Background(), "t1", a.ID, "s1", domain.SubmitAssignmentInput{Content: "v1"})
	svc.SubmitAssignment(context.Background(), "t1", a.ID, "s1", domain.SubmitAssignmentInput{Content: "v2"})

	// Same student re-submits — should still count as 1
	got, _ := svc.GetAssignment(context.Background(), "t1", a.ID)
	if got.SubmissionCount != 1 {
		t.Fatalf("expected 1 submission after upsert, got %d", got.SubmissionCount)
	}
}

func TestSaveChecksRecordsTeacherReview(t *testing.T) {
	now := time.Date(2026, time.June, 11, 10, 0, 0, 0, time.UTC)
	svc := newTestService(func() time.Time { return now })
	ctx := context.Background()
	staff := Actor{UserID: "teacher", Admin: true}
	a, _ := svc.CreateAssignment(ctx, "t1", "teacher", domain.CreateAssignmentInput{ClassID: "c1", Title: "T", DueDate: "2026-06-12"})

	roster, err := svc.SaveChecks(ctx, "t1", staff, a.ID, domain.SaveChecksInput{Checks: []domain.CheckInput{
		{StudentID: "s1", Status: domain.CheckPartial, Note: "  Son iki soru boş.  "},
	}})
	if err != nil {
		t.Fatalf("save checks: %v", err)
	}
	if roster.Summary.Checked != 1 || roster.Summary.CheckedPartial != 1 {
		t.Fatalf("summary = %+v, want 1 checked / 1 partial", roster.Summary)
	}
	var entry *domain.RosterEntry
	for i := range roster.Entries {
		if roster.Entries[i].StudentID == "s1" {
			entry = &roster.Entries[i]
		}
	}
	if entry == nil || entry.Check == nil || entry.Check.Status != domain.CheckPartial || entry.Check.Note != "Son iki soru boş." {
		t.Fatalf("roster entry = %+v", entry)
	}

	// Aynı öğrenci için yeni kayıt eskisinin yerine geçer.
	roster, err = svc.SaveChecks(ctx, "t1", staff, a.ID, domain.SaveChecksInput{Checks: []domain.CheckInput{{StudentID: "s1", Status: domain.CheckDone}}})
	if err != nil || roster.Summary.Checked != 1 || roster.Summary.CheckedDone != 1 || roster.Summary.CheckedPartial != 0 {
		t.Fatalf("overwrite: summary = %+v, err = %v", roster.Summary, err)
	}

	// Öğrenci (ve velisi) kontrol sonucunu görür; kimin kontrol ettiği paylaşılmaz.
	items, err := svc.StudentAssignments(ctx, "t1", "s1")
	if err != nil || len(items) != 1 || items[0].Check == nil || items[0].Check.Status != domain.CheckDone || items[0].Check.CheckedBy != "" {
		t.Fatalf("student view = %+v, err = %v", items, err)
	}

	for name, input := range map[string]domain.SaveChecksInput{
		"geçersiz durum":        {Checks: []domain.CheckInput{{StudentID: "s1", Status: "harika"}}},
		"sınıf dışı öğrenci":    {Checks: []domain.CheckInput{{StudentID: "student-1", Status: domain.CheckDone}}},
		"hiç durum seçilmemiş": {Checks: []domain.CheckInput{{StudentID: "s1", Status: ""}}},
	} {
		if _, err := svc.SaveChecks(ctx, "t1", staff, a.ID, input); !errors.Is(err, ErrInvalidInput) {
			t.Errorf("%s: err = %v, want ErrInvalidInput", name, err)
		}
	}
}
