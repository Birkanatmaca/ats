package memory

import (
	"context"
	"testing"
	"time"

	announcementdomain "ots/backend/internal/domain/announcement"
	"ots/backend/internal/domain/identity"
)

func TestResolveTargetUserIDsClassReachesStudentAndRoleNarrows(t *testing.T) {
	store := NewStore(time.Now)
	ctx := context.Background()
	tenantID := store.students[0].TenantID

	classOnly := []announcementdomain.AudienceTarget{{Type: announcementdomain.AudienceClass, ID: "class-5a"}}
	ids, err := store.ResolveTargetUserIDs(ctx, tenantID, classOnly)
	if err != nil {
		t.Fatal(err)
	}
	found := false
	for _, id := range ids {
		if id == demoStudentUserID {
			found = true
		}
	}
	if !found {
		t.Fatalf("5/A duyurusu 5/A öğrencisine ulaşmalı: %v", ids)
	}

	guardiansOf5A := append([]announcementdomain.AudienceTarget{{Type: announcementdomain.AudienceRole, Role: "guardian"}}, classOnly...)
	ids, err = store.ResolveTargetUserIDs(ctx, tenantID, guardiansOf5A)
	if err != nil {
		t.Fatal(err)
	}
	if len(ids) == 0 {
		t.Fatal("5/A velileri boş olmamalı")
	}
	allGuardians, _ := store.ResolveTargetUserIDs(ctx, tenantID, guardiansOf5A[:1])
	if len(ids) > len(allGuardians) {
		t.Fatalf("rol + sınıf daraltmalı: %d / %d", len(ids), len(allGuardians))
	}
	for _, id := range ids {
		for _, user := range store.users {
			if user.ID == id && user.Role != identity.RoleGuardian {
				t.Fatalf("Veliler + 5/A yalnızca velilere gitmeli, %s (%s) dahil", id, user.Role)
			}
		}
		// Teslim ve görünürlük aynı sonucu vermeli.
		userCtx, _ := store.GetUserTargetContext(ctx, tenantID, id)
		if !announcementdomain.MatchesAudience(userCtx, guardiansOf5A) {
			t.Fatalf("teslim edilen %s görünürlük filtresinde eşleşmiyor", id)
		}
	}
}
