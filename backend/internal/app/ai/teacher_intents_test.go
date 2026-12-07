package ai_test

import (
	"context"
	"strings"
	"testing"

	aidomain "ots/backend/internal/domain/ai"
	"ots/backend/internal/domain/identity"
)

// Yetenek çiplerinin her biri desteklenmeyen bir özelliği iddia eden genel yanıta düşmemeli.
func TestCapabilityChipsAreHandled(t *testing.T) {
	ctx := context.Background()
	teacher := identity.Principal{UserID: demoTeacherUserID, TenantID: demoTenantID, Role: identity.RoleTeacher, Name: "Ayşe Kara"}
	guidance := identity.Principal{UserID: demoGuidanceUserID, TenantID: demoTenantID, Role: identity.RoleGuidance, Name: "Rehber"}

	tests := []struct {
		name        string
		principal   identity.Principal
		content     string
		wantAny     []string
		wantNot     []string
		wantPending bool
	}{
		{name: "bugünkü dersler", principal: teacher, content: "Bugünkü derslerimi özetle", wantAny: []string{"Bugün", "bugün dersiniz görünmüyor"}, wantNot: []string{"destekliyorum"}},
		{name: "aktif ders", principal: teacher, content: "Yoklama için aktif dersimi bul", wantAny: []string{"aktif dersiniz", "sıradaki"}, wantNot: []string{"destekliyorum"}},
		{name: "öğrenci gözlemi çipi öğrenci sorar", principal: teacher, content: "Öğrenci gözlemi ekle", wantAny: []string{"Hangi öğrenci"}},
		{name: "gözlem notu düzgün", principal: teacher, content: "Efe Demir adlı öğrenciye dikkat gözlemi ekle: Derste sık sık dalıp gidiyor", wantPending: true},
		{name: "genel fallback abartmaz", principal: teacher, content: "Hava nasıl?", wantAny: []string{"gözlem kaydı", "bugünkü derslerinizin"}, wantNot: []string{"öğrenci arama"}},
		{name: "rehberlik notu çipi öğrenci sorar", principal: guidance, content: "Bir öğrenci için rehberlik notu oluştur", wantAny: []string{"Hangi öğrenci için rehberlik notu"}, wantNot: []string{"bulamadım"}},
		{name: "isimle vaka özeti", principal: guidance, content: "Efe Demir vaka özeti", wantAny: []string{"Efe Demir", "bilgilendirme amaçlıdır"}, wantNot: []string{"Hangi öğrencinin"}},
		{name: "isimsiz vaka özeti", principal: guidance, content: "Vaka özeti", wantAny: []string{"Hangi öğrencinin vaka özetini"}},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			service, _ := newTestService(t)
			conversation, err := service.CreateConversation(ctx, tc.principal, "Test")
			if err != nil {
				t.Fatalf("konuşma oluşturulamadı: %v", err)
			}
			result, err := service.SendMessage(ctx, tc.principal, conversation.ID, aidomain.SendMessageInput{Content: tc.content})
			if err != nil {
				t.Fatalf("mesaj gönderilemedi: %v", err)
			}
			reply := result.Message.Content
			t.Logf("yanıt: %s", reply)
			if tc.wantPending {
				if result.PendingAction == nil {
					t.Fatalf("taslak bekleniyordu, yanıt: %q", reply)
				}
				if !strings.Contains(result.PendingAction.Summary, "Dikkat durumu") {
					t.Fatalf("kategori dikkat olmalı: %q", result.PendingAction.Summary)
				}
				return
			}
			matched := len(tc.wantAny) == 0
			for _, want := range tc.wantAny {
				if strings.Contains(reply, want) {
					matched = true
				}
			}
			if !matched {
				t.Fatalf("yanıt %q şunlardan birini içermeli: %v", reply, tc.wantAny)
			}
			for _, unwanted := range tc.wantNot {
				if strings.Contains(reply, unwanted) {
					t.Fatalf("yanıt %q şunu içermemeli: %q", reply, unwanted)
				}
			}
		})
	}
}

// Onaylanan gözlem notu komut metnini değil yalnızca gözlemi içermeli.
func TestTeacherObservationNoteIsClean(t *testing.T) {
	ctx := context.Background()
	service, store := newTestService(t)
	teacher := identity.Principal{UserID: demoTeacherUserID, TenantID: demoTenantID, Role: identity.RoleTeacher, Name: "Ayşe Kara"}
	conversation, _ := service.CreateConversation(ctx, teacher, "Test")
	result, err := service.SendMessage(ctx, teacher, conversation.ID, aidomain.SendMessageInput{Content: "Efe Demir adlı öğrenciye dikkat gözlemi ekle: Derste sık sık dalıp gidiyor"})
	if err != nil || result.PendingAction == nil {
		t.Fatalf("taslak oluşmadı: %v", err)
	}
	if _, err := service.ConfirmAction(ctx, teacher, result.PendingAction.ID); err != nil {
		t.Fatalf("onay başarısız: %v", err)
	}
	found := false
	for _, item := range store.ListObservations(ctx, demoTenantID) {
		if item.Note == "Derste sık sık dalıp gidiyor." {
			found = true
			if string(item.Category) != "attention" {
				t.Fatalf("kategori attention olmalı, gelen %s", item.Category)
			}
		}
	}
	if !found {
		t.Fatal("temiz not ile gözlem kaydı bekleniyordu")
	}
}
