package totp

import (
	"testing"
	"time"
)

// RFC 6238 Ek B test vektörleri (SHA1, anahtar "12345678901234567890"), 6 haneye kısaltılmış.
func TestCodeMatchesRFC6238Vectors(t *testing.T) {
	secret := b32.EncodeToString([]byte("12345678901234567890"))
	cases := map[int64]string{59: "287082", 1111111109: "081804", 1111111111: "050471", 1234567890: "005924", 2000000000: "279037"}
	for unix, want := range cases {
		got, err := Code(secret, Step(time.Unix(unix, 0)))
		if err != nil || got != want {
			t.Fatalf("t=%d: got %q err=%v, want %q", unix, got, err, want)
		}
	}
}

func TestVerifyAcceptsNeighbourStepsOnly(t *testing.T) {
	secret, err := NewSecret()
	if err != nil {
		t.Fatal(err)
	}
	now := time.Unix(1_800_000_000, 0)
	code, _ := Code(secret, Step(now))
	for _, shift := range []time.Duration{0, -30 * time.Second, 30 * time.Second} {
		if _, ok := Verify(secret, " "+code[:3]+" "+code[3:], now.Add(shift)); !ok {
			t.Fatalf("code must be accepted with shift %v", shift)
		}
	}
	if _, ok := Verify(secret, code, now.Add(2*time.Minute)); ok {
		t.Fatal("an old code must be rejected")
	}
	if _, ok := Verify(secret, "12345", now); ok {
		t.Fatal("a short code must be rejected")
	}
}

func TestSealRoundTripAndTamper(t *testing.T) {
	key := DeriveKey("app-secret")
	sealed, err := Seal(key, "JBSWY3DPEHPK3PXP")
	if err != nil {
		t.Fatal(err)
	}
	if plain, err := Open(key, sealed); err != nil || plain != "JBSWY3DPEHPK3PXP" {
		t.Fatalf("round trip failed: %q %v", plain, err)
	}
	if _, err := Open(DeriveKey("other"), sealed); err == nil {
		t.Fatal("a different key must not open the secret")
	}
}

func TestRecoveryCodes(t *testing.T) {
	codes, err := NewRecoveryCodes()
	if err != nil || len(codes) != RecoveryCodeCount {
		t.Fatalf("got %d codes, err=%v", len(codes), err)
	}
	seen := map[string]bool{}
	for _, code := range codes {
		if len(code) != 11 || !LooksLikeRecoveryCode(code) || seen[code] {
			t.Fatalf("unexpected code %q", code)
		}
		seen[code] = true
	}
	if HashRecoveryCode("ABCDE fghij") != HashRecoveryCode("abcde-fghij") {
		t.Fatal("hash must ignore case, spaces and dashes")
	}
}
