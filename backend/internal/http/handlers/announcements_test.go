package handlers

import (
	"encoding/json"
	"net/http"
	"strings"
	"testing"
	"time"
)

func TestAnnouncementValidationPreviewAndPaging(t *testing.T) {
	server := newHandlerTestServer()
	token := server.login(t, "mudur@atlas.k12.tr", "OtsMudur!2026")

	cases := []struct {
		name string
		body map[string]any
		code string
	}{
		{"geçersiz rol", map[string]any{"title": "T", "body": "B", "audiences": []map[string]any{{"type": "role", "role": "hacker"}}, "publish": true}, "INVALID_AUDIENCE_ROLE"},
		{"yabancı sınıf", map[string]any{"title": "T", "body": "B", "audiences": []map[string]any{{"type": "class", "id": "other-tenant-class"}}}, "INVALID_AUDIENCE_TARGET"},
		{"geçmiş plan", map[string]any{"title": "T", "body": "B", "audiences": []map[string]any{{"type": "all"}}, "scheduledAt": time.Now().Add(-time.Hour).UTC().Format(time.RFC3339)}, "SCHEDULE_IN_PAST"},
	}
	for _, tc := range cases {
		rec := server.request(http.MethodPost, "/api/v1/announcements", token, tc.body)
		if rec.Code != http.StatusBadRequest || !strings.Contains(rec.Body.String(), tc.code) {
			t.Fatalf("%s: status = %d, body = %s", tc.name, rec.Code, rec.Body.String())
		}
	}

	countFor := func(audiences []map[string]any) int {
		t.Helper()
		rec := server.request(http.MethodPost, "/api/v1/announcements/audience-preview", token, map[string]any{"audiences": audiences})
		if rec.Code != http.StatusOK {
			t.Fatalf("preview status = %d, body = %s", rec.Code, rec.Body.String())
		}
		var envelope struct {
			Data struct {
				RecipientCount int `json:"recipientCount"`
			} `json:"data"`
		}
		if err := json.Unmarshal(rec.Body.Bytes(), &envelope); err != nil {
			t.Fatalf("preview decode: %v (%s)", err, rec.Body.String())
		}
		return envelope.Data.RecipientCount
	}
	allGuardians := countFor([]map[string]any{{"type": "role", "role": "guardian"}})
	guardians5A := countFor([]map[string]any{{"type": "role", "role": "guardian"}, {"type": "class", "id": "class-5a"}})
	if guardians5A == 0 || guardians5A > allGuardians {
		t.Fatalf("Veliler + 5/A daraltmalı: 5/A=%d, tüm=%d", guardians5A, allGuardians)
	}

	for i := 0; i < 3; i++ {
		rec := server.request(http.MethodPost, "/api/v1/announcements", token, map[string]any{
			"title": "Sayfa", "body": "B", "audiences": []map[string]any{{"type": "all"}}, "publish": true,
		})
		if rec.Code != http.StatusCreated {
			t.Fatalf("create status = %d, body = %s", rec.Code, rec.Body.String())
		}
	}
	rec := server.request(http.MethodGet, "/api/v1/announcements?limit=2", token, nil)
	var page struct {
		Data []map[string]any `json:"data"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &page); err != nil || len(page.Data) != 2 {
		t.Fatalf("limit=2 iki kayıt döndürmeli: %d %v %s", len(page.Data), err, rec.Body.String())
	}
}
