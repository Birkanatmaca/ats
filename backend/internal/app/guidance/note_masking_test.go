package guidance

import (
	"context"
	"errors"
	"testing"
	"time"

	domain "ots/backend/internal/domain/guidance"
)

func TestListNotesForRoleMasksConfidentialNotesForPrincipal(t *testing.T) {
	repo := &scopeTestRepo{
		access: map[string]bool{"student-a": true},
		notes: map[string]domain.Note{
			"note-a": {ID: "note-a", StudentID: "student-a", Title: "Görüşme", Body: "gizli içerik", Sensitivity: "guidance_confidential"},
			"note-b": {ID: "note-b", StudentID: "student-a", Title: "Genel", Body: "operasyonel", Sensitivity: "operational"},
		},
	}
	svc := NewService(repo)
	ctx := context.Background()

	for _, item := range svc.ListNotesForRole(ctx, "tenant-1", "principal-user", "principal", "student-a") {
		switch item.ID {
		case "note-a":
			if !item.Masked || item.Body != "" || item.Title == "Görüşme" {
				t.Fatalf("principal must see confidential note masked, got %#v", item)
			}
		case "note-b":
			if item.Masked || item.Body != "operasyonel" {
				t.Fatalf("non-confidential note should stay visible, got %#v", item)
			}
		}
	}
	for _, item := range svc.ListNotesForRole(ctx, "tenant-1", "guidance-user", "guidance", "student-a") {
		if item.Masked || item.Body == "" {
			t.Fatalf("guidance must see full note, got %#v", item)
		}
	}
	if masked := MaskNoteForRole(repo.notes["note-a"], "principal"); masked.Body != "" {
		t.Fatalf("MaskNoteForRole must mask for principal, got %#v", masked)
	}
}

func TestCriticalCountsAgree(t *testing.T) {
	repo := &caseTestRepo{
		scopeTestRepo: scopeTestRepo{access: map[string]bool{"student-a": true}},
		cases: map[string]domain.Case{
			"c1": {ID: "c1", StudentID: "student-a", Status: domain.CaseStatusOpen, Priority: domain.CasePriorityCritical},
			"c2": {ID: "c2", StudentID: "student-a", Status: domain.CaseStatusOpen, Priority: domain.CasePriorityHigh},
			"c3": {ID: "c3", StudentID: "student-a", Status: domain.CaseStatusClosed, Priority: domain.CasePriorityCritical},
		},
		events: map[string]domain.CaseEvent{},
	}
	svc := NewService(repo)
	summary, err := svc.StudentCaseSummary(context.Background(), "t", "guidance-user", "guidance", "student-a")
	if err != nil {
		t.Fatal(err)
	}
	stats := svc.CaseInboxStats(context.Background(), "t", "guidance-user", "guidance")
	if summary.CriticalCount != 1 || stats.CriticalCount != 1 || summary.HighCount != 1 || stats.HighCount != 1 {
		t.Fatalf("summary=%d/%d stats=%d/%d, want 1/1", summary.CriticalCount, summary.HighCount, stats.CriticalCount, stats.HighCount)
	}
}

func TestGuidanceFieldValidation(t *testing.T) {
	repo := &caseTestRepo{
		scopeTestRepo: scopeTestRepo{access: map[string]bool{"student-a": true}},
		cases: map[string]domain.Case{
			"c1": {ID: "c1", StudentID: "student-a", Status: domain.CaseStatusOpen, OwnerUserID: "g1"},
		},
		events: map[string]domain.CaseEvent{},
	}
	svc := NewService(repo)
	ctx := context.Background()

	if _, err := svc.CreatePlan(ctx, "t", "g", domain.CreatePlanInput{StudentID: "student-a", Title: "Plan", DueDate: "31/12/2026"}); !errors.Is(err, ErrInvalidDueDate) {
		t.Fatalf("due date: got %v", err)
	}
	if _, err := svc.CreatePlan(ctx, "t", "g", domain.CreatePlanInput{StudentID: "student-a", Title: "Plan", Status: "xyz"}); !errors.Is(err, ErrInvalidPlanStatus) {
		t.Fatalf("plan status: got %v", err)
	}
	if _, err := svc.CreateNote(ctx, "t", "g", domain.CreateNoteInput{StudentID: "student-a", Body: "x", NoteType: "xyz"}); !errors.Is(err, ErrInvalidNoteType) {
		t.Fatalf("note type: got %v", err)
	}
	bad := domain.CaseStatus("xyz")
	if _, err := svc.UpdateCase(ctx, "t", "g", "guidance", "c1", domain.UpdateCaseInput{Status: &bad}); !errors.Is(err, ErrInvalidCaseStatus) {
		t.Fatalf("case status: got %v", err)
	}
	teacher := "teacher-1"
	if _, err := svc.UpdateCase(ctx, "t", "g", "guidance", "c1", domain.UpdateCaseInput{OwnerUserID: &teacher}); !errors.Is(err, ErrInvalidCaseOwner) {
		t.Fatalf("case owner: got %v", err)
	}
	future := time.Now().Add(72 * time.Hour)
	if _, err := svc.CreateCaseEvent(ctx, "t", "g", "guidance", "c1", domain.CreateCaseEventInput{Title: "x", OccurredAt: &future}); !errors.Is(err, ErrInvalidOccurredAt) {
		t.Fatalf("occurredAt: got %v", err)
	}
}
