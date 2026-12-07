package announcement

import (
	"context"
	"errors"
	"testing"
	"time"

	domain "ots/backend/internal/domain/announcement"
)

// Hedef kitle kuralları için örnek kullanıcılar.
var (
	guardian5A = domain.UserTargetContext{
		UserID: "g5a", RoleCodes: []string{"guardian"},
		GuardianStudentIDs: []string{"s5a"},
		StudentClassIDs:    map[string]string{"s5a": "class-5a"},
	}
	guardian6A = domain.UserTargetContext{
		UserID: "g6a", RoleCodes: []string{"guardian"},
		GuardianStudentIDs: []string{"s6a"},
		StudentClassIDs:    map[string]string{"s6a": "class-6a"},
	}
	student5A = domain.UserTargetContext{
		UserID: "u-s5a", RoleCodes: []string{"student"},
		OwnStudentIDs:   []string{"s5a"},
		StudentClassIDs: map[string]string{"s5a": "class-5a"},
	}
	teacher5A = domain.UserTargetContext{UserID: "t5a", RoleCodes: []string{"teacher"}, TaughtClassIDs: []string{"class-5a"}}
	teacher6A = domain.UserTargetContext{UserID: "t6a", RoleCodes: []string{"teacher"}, TaughtClassIDs: []string{"class-6a"}}
	guidance  = domain.UserTargetContext{UserID: "gd", RoleCodes: []string{"guidance"}}
	principal = domain.UserTargetContext{UserID: "p", RoleCodes: []string{"principal"}}
)

func expectMatches(t *testing.T, name string, audiences []domain.AudienceTarget, want map[string]bool) {
	t.Helper()
	users := map[string]domain.UserTargetContext{
		"guardian5A": guardian5A, "guardian6A": guardian6A, "student5A": student5A,
		"teacher5A": teacher5A, "teacher6A": teacher6A, "guidance": guidance, "principal": principal,
	}
	for key, ctx := range users {
		if got := UserMatchesAudience(ctx, audiences); got != want[key] {
			t.Errorf("%s: %s eşleşmesi = %v, beklenen %v", name, key, got, want[key])
		}
	}
}

func TestRoleAndClassAreANDCombined(t *testing.T) {
	expectMatches(t, "Veliler + 5/A", []domain.AudienceTarget{
		{Type: domain.AudienceRole, Role: "guardian"},
		{Type: domain.AudienceClass, ID: "class-5a"},
	}, map[string]bool{"guardian5A": true})
}

func TestClassOnlyReachesStudentsGuardiansAndItsTeachers(t *testing.T) {
	expectMatches(t, "yalnız 5/A", []domain.AudienceTarget{{Type: domain.AudienceClass, ID: "class-5a"}},
		map[string]bool{"guardian5A": true, "student5A": true, "teacher5A": true})
	expectMatches(t, "yalnız 5/A şubesi", []domain.AudienceTarget{{Type: domain.AudienceSection, ID: "class-5a-default"}},
		map[string]bool{"guardian5A": true, "student5A": true, "teacher5A": true})
	expectMatches(t, "yalnız 6/A", []domain.AudienceTarget{{Type: domain.AudienceClass, ID: "class-6a"}},
		map[string]bool{"guardian6A": true, "teacher6A": true})
}

func TestRoleOnlyReachesEveryoneWithRole(t *testing.T) {
	expectMatches(t, "Veliler", []domain.AudienceTarget{{Type: domain.AudienceRole, Role: "guardian"}},
		map[string]bool{"guardian5A": true, "guardian6A": true})
	expectMatches(t, "Öğretmenler", []domain.AudienceTarget{{Type: domain.AudienceRole, Role: "teacher"}},
		map[string]bool{"teacher5A": true, "teacher6A": true})
}

func TestNonScopedRoleStaysRoleWideWithClass(t *testing.T) {
	expectMatches(t, "Öğretmenler + Rehberlik + 5/A", []domain.AudienceTarget{
		{Type: domain.AudienceRole, Role: "teacher"},
		{Type: domain.AudienceRole, Role: "guidance"},
		{Type: domain.AudienceClass, ID: "class-5a"},
	}, map[string]bool{"teacher5A": true, "guidance": true})
}

func TestStudentTargetReachesStudentAndGuardians(t *testing.T) {
	expectMatches(t, "öğrenci s5a", []domain.AudienceTarget{{Type: domain.AudienceStudent, ID: "s5a"}},
		map[string]bool{"guardian5A": true, "student5A": true})
}

func TestAllReachesEveryone(t *testing.T) {
	expectMatches(t, "tüm kurum", []domain.AudienceTarget{{Type: domain.AudienceAll}}, map[string]bool{
		"guardian5A": true, "guardian6A": true, "student5A": true, "teacher5A": true, "teacher6A": true, "guidance": true, "principal": true,
	})
}

func TestValidateAudiencesRejectsUnknownRole(t *testing.T) {
	if err := ValidateAudiences(NormalizeAudiences("", []domain.AudienceTarget{{Type: domain.AudienceRole, Role: "hacker"}})); !errors.Is(err, ErrInvalidRole) {
		t.Fatalf("expected ErrInvalidRole, got %v", err)
	}
	if err := ValidateAudiences(NormalizeAudiences("", []domain.AudienceTarget{{Type: domain.AudienceRole, Role: "guardians"}, {Type: domain.AudienceRole, Role: "students"}})); err != nil {
		t.Fatalf("expected valid roles, got %v", err)
	}
	if err := ValidateAudiences([]domain.AudienceTarget{{Type: "planet", ID: "x"}}); !errors.Is(err, ErrInvalidTarget) {
		t.Fatalf("expected ErrInvalidTarget, got %v", err)
	}
}

type tenantCheckingRepo struct {
	testRepo
	validIDs map[string]bool
}

func (r *tenantCheckingRepo) AudienceTargetsBelongToTenant(_ context.Context, _ string, audiences []domain.AudienceTarget) (bool, error) {
	for _, audience := range audiences {
		if audience.ID != "" && !r.validIDs[audience.ID] {
			return false, nil
		}
	}
	return true, nil
}

func TestCreateRejectsInvalidTargetsAndPastSchedule(t *testing.T) {
	repo := &tenantCheckingRepo{testRepo: testRepo{announcements: map[string]domain.Announcement{}}, validIDs: map[string]bool{"class-5a": true}}
	now := time.Date(2026, 12, 7, 12, 0, 0, 0, time.UTC)
	svc := NewService(repo, func() time.Time { return now })
	base := domain.CreateInput{Title: "Başlık", Body: "İçerik"}

	input := base
	input.Audiences = []domain.AudienceTarget{{Type: domain.AudienceRole, Role: "hacker"}}
	if _, err := svc.Create(context.Background(), "tenant-1", "p", input); !errors.Is(err, ErrInvalidRole) {
		t.Fatalf("expected ErrInvalidRole, got %v", err)
	}

	input = base
	input.Audiences = []domain.AudienceTarget{{Type: domain.AudienceClass, ID: "foreign-class"}}
	if _, err := svc.Create(context.Background(), "tenant-1", "p", input); !errors.Is(err, ErrInvalidTarget) {
		t.Fatalf("expected ErrInvalidTarget, got %v", err)
	}

	past := now.Add(-time.Hour)
	input = base
	input.Audiences = []domain.AudienceTarget{{Type: domain.AudienceClass, ID: "class-5a"}}
	input.ScheduledAt = &past
	if _, err := svc.Create(context.Background(), "tenant-1", "p", input); !errors.Is(err, ErrScheduleInPast) {
		t.Fatalf("expected ErrScheduleInPast, got %v", err)
	}

	future := now.Add(time.Hour)
	input.ScheduledAt = &future
	created, err := svc.Create(context.Background(), "tenant-1", "p", input)
	if err != nil || created.Status != domain.StatusScheduled {
		t.Fatalf("expected scheduled announcement, got %v / %+v", err, created)
	}
}

func TestDraftAndScheduledHiddenFromEveryNonManager(t *testing.T) {
	for _, status := range []domain.Status{domain.StatusDraft, domain.StatusScheduled, domain.StatusArchived} {
		for _, ctx := range []domain.UserTargetContext{guardian5A, student5A, teacher5A} {
			repo := &testRepo{
				announcements: map[string]domain.Announcement{"ann-1": {
					ID: "ann-1", TenantID: "tenant-1", Status: status, Title: "taslak",
					Audiences: []domain.AudienceTarget{{Type: domain.AudienceAll}},
				}},
				userCtx: ctx,
			}
			svc := NewService(repo, time.Now)
			items, err := svc.ListForUser(context.Background(), "tenant-1", ctx.UserID, false)
			if err != nil || len(items) != 0 {
				t.Fatalf("%s duyuru %s için görünmemeli: %v %d", status, ctx.UserID, err, len(items))
			}
			if _, err := svc.Get(context.Background(), "tenant-1", ctx.UserID, "ann-1", false); !errors.Is(err, ErrNotFound) {
				t.Fatalf("%s duyuru Get ile görünmemeli: %v", status, err)
			}
		}
	}
}
