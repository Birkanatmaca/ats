package school

import (
	"errors"
	"strings"
	"testing"
	"time"
)

func TestNormalizeBirthDate(t *testing.T) {
	now := time.Date(2026, 12, 7, 10, 0, 0, 0, time.Local)
	valid := map[string]string{"": "", "2014-03-15": "2014-03-15", "2016-02-29": "2016-02-29", "2026-12-07": "2026-12-07"}
	for in, want := range valid {
		got, err := NormalizeBirthDate(in, now)
		if err != nil || got != want {
			t.Fatalf("NormalizeBirthDate(%q) = %q, %v; want %q", in, got, err, want)
		}
	}
	for _, in := range []string{"2014-02-29", "15.03.2014", "2026-12-08", "2014-13-01", "abc"} {
		_, err := NormalizeBirthDate(in, now)
		if !errors.Is(err, ErrInvalidInput) {
			t.Fatalf("NormalizeBirthDate(%q) should fail with ErrInvalidInput, got %v", in, err)
		}
		if msg, ok := ValidationMessage(err); !ok || msg == "" {
			t.Fatalf("NormalizeBirthDate(%q) should carry a message", in)
		}
	}
}

func TestNormalizeGenderAndPhone(t *testing.T) {
	for in, want := range map[string]string{"": "", "Kız": "female", "KIZ": "female", "female": "female", "Erkek": "male", "male": "male"} {
		if got, err := NormalizeGender(in); err != nil || got != want {
			t.Fatalf("NormalizeGender(%q) = %q, %v", in, got, err)
		}
	}
	if _, err := NormalizeGender("x"); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("invalid gender should fail")
	}
	for _, ok := range []string{"", "0532 123 45 67", "+90 (532) 123-4567", "05321234567"} {
		if _, err := NormalizePhone(ok); err != nil {
			t.Fatalf("NormalizePhone(%q) failed: %v", ok, err)
		}
	}
	for _, bad := range []string{"abc", "12345", "0532-12a-4567", "05321234567+"} {
		if _, err := NormalizePhone(bad); !errors.Is(err, ErrInvalidInput) {
			t.Fatalf("NormalizePhone(%q) should fail", bad)
		}
	}
}

func TestStudentNameAndSearchHelpers(t *testing.T) {
	if err := ValidateStudentName(strings.Repeat("ş", 100), "Öztürk"); err != nil {
		t.Fatalf("100 chars should be allowed: %v", err)
	}
	if err := ValidateStudentName(strings.Repeat("a", 101), ""); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("101 chars should fail")
	}
	if FoldTurkish("Ayşe ÇELİK Işık") != FoldTurkish("ayse celik isik") {
		t.Fatalf("FoldTurkish mismatch: %q", FoldTurkish("Ayşe ÇELİK Işık"))
	}
	if got := EscapeLike(`50%_a\b`); got != `50\%\_a\\b` {
		t.Fatalf("EscapeLike = %q", got)
	}
}
