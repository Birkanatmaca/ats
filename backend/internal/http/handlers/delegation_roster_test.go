package handlers

import (
	"context"
	"testing"

	"ots/backend/internal/domain/delegation"
	"ots/backend/internal/domain/identity"
	schooldomain "ots/backend/internal/domain/school"
)

func TestMinimalRosterForDelegationHidesStudentPII(t *testing.T) {
	roster := schooldomain.PrincipalRoster{Students: []schooldomain.PrincipalRosterStudent{{
		ID: "s1", ClassID: "c1", FirstName: "Ali", LastName: "Veli", BirthDate: "2015-01-01",
		GuardianName: "Ayşe", GuardianPhone: "05550000000", Gender: "male",
	}}}
	delegated := identity.Principal{Role: identity.RolePrincipal, Delegated: true}

	staffCtx := delegation.WithInfo(context.Background(), delegation.Info{OriginalRole: "staff", Pages: []string{delegation.PageLife}})
	got := minimalRosterForDelegation(staffCtx, delegated, roster).Students[0]
	if got.GuardianPhone != "" || got.BirthDate != "" || got.GuardianName != "" || got.Gender != "" {
		t.Fatalf("staff must not receive student PII, got %#v", got)
	}
	if got.ID != "s1" || got.FirstName != "Ali" || got.ClassID != "c1" {
		t.Fatalf("picker fields must be kept, got %#v", got)
	}

	teacherBilling := delegation.WithInfo(context.Background(), delegation.Info{OriginalRole: "teacher", Pages: []string{delegation.PageBilling}})
	if minimalRosterForDelegation(teacherBilling, delegated, roster).Students[0].GuardianPhone == "" {
		t.Fatal("teacher with billing page keeps full roster")
	}
	// Devredilmemiş gerçek müdür tam listeyi görür.
	if minimalRosterForDelegation(context.Background(), identity.Principal{Role: identity.RolePrincipal}, roster).Students[0].BirthDate == "" {
		t.Fatal("principal keeps full roster")
	}
	// Bilgi bağlamda yoksa güvenli tarafta kalınır.
	if minimalRosterForDelegation(context.Background(), delegated, roster).Students[0].GuardianPhone != "" {
		t.Fatal("missing delegation info must fall back to minimal roster")
	}
}
