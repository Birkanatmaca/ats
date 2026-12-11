package mailer

import (
	"context"
	"encoding/base64"
	"errors"
	"strings"
	"testing"
	"time"
)

func TestBuildProducesMultipartMessageWithEncodedSubject(t *testing.T) {
	cfg := Config{Host: "smtp.example.com", FromName: "OGTA", FromEmail: "info@ogtasis.com"}
	msg := PasswordReset("veli@example.com", "https://panel.ogtasis.com/", "abc123")
	raw := string(Build(cfg, msg, time.Date(2026, 12, 11, 9, 0, 0, 0, time.UTC)))

	for _, want := range []string{
		"From: \"OGTA\" <info@ogtasis.com>\r\n",
		"To: veli@example.com\r\n",
		"Subject: =?utf-8?q?OGTA_=C5=9Fifre_s=C4=B1f=C4=B1rlama?=\r\n",
		"Content-Type: multipart/alternative;",
		"@ogtasis.com>\r\n",
	} {
		if !strings.Contains(raw, want) {
			t.Fatalf("message misses %q:\n%s", want, raw)
		}
	}
	if !strings.Contains(msg.Text, "https://panel.ogtasis.com/reset-password?token=abc123") {
		t.Fatalf("reset link missing from text body: %s", msg.Text)
	}
	encodedLink := base64.StdEncoding.EncodeToString([]byte(msg.Text))[:60]
	if !strings.Contains(strings.ReplaceAll(raw, "\r\n", ""), encodedLink) {
		t.Fatal("text part is not in the message body")
	}
}

func TestSubjectCannotInjectHeaders(t *testing.T) {
	raw := string(Build(Config{FromEmail: "info@ogtasis.com"}, Message{To: "a@b.co", Subject: "Merhaba\r\nBcc: kurban@example.com", Text: "x"}, time.Now()))
	if strings.Contains(raw, "\r\nBcc:") {
		t.Fatalf("subject injected a header:\n%s", raw)
	}
}

func TestSendRequiresConfiguration(t *testing.T) {
	if err := Send(context.Background(), Config{}, Message{To: "a@b.co"}); !errors.Is(err, ErrNotConfigured) {
		t.Fatalf("err = %v, want ErrNotConfigured", err)
	}
	if err := Send(context.Background(), Config{Host: "smtp.example.com", FromEmail: "info@ogtasis.com"}, Message{To: "geçersiz"}); err == nil {
		t.Fatal("invalid recipient accepted")
	}
}
