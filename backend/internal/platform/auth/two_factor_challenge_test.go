package auth

import (
	"testing"
	"time"

	identitydomain "ots/backend/internal/domain/identity"
)

func TestTwoFactorChallengeToken(t *testing.T) {
	issuer := NewJWT("challenge-test-secret", time.Hour, 24*time.Hour)
	now := time.Now().UTC()

	token, err := issuer.IssueTwoFactorChallenge("user-1", now)
	if err != nil {
		t.Fatal(err)
	}
	if userID, err := issuer.ParseTwoFactorChallenge(token); err != nil || userID != "user-1" {
		t.Fatalf("fresh challenge rejected: %q %v", userID, err)
	}
	// Ara token oturum ya da yenileme token'ı olarak kullanılamaz.
	if _, err := issuer.ParseAccess(token); err == nil {
		t.Fatal("challenge token accepted as an access token")
	}
	if _, err := issuer.ParseRefresh(token); err == nil {
		t.Fatal("challenge token accepted as a refresh token")
	}

	expired, err := issuer.IssueTwoFactorChallenge("user-1", now.Add(-twoFactorChallengeLifetime-time.Minute))
	if err != nil {
		t.Fatal(err)
	}
	if _, err := issuer.ParseTwoFactorChallenge(expired); err == nil {
		t.Fatal("expired challenge accepted")
	}

	pair, err := issuer.IssuePair(identitydomain.Principal{UserID: "user-1", TenantID: "t", Role: identitydomain.RoleTeacher, SessionID: "s"}, "r", now)
	if err != nil {
		t.Fatal(err)
	}
	for _, other := range []string{pair.AccessToken, pair.RefreshToken} {
		if _, err := issuer.ParseTwoFactorChallenge(other); err == nil {
			t.Fatal("a session token was accepted as a challenge")
		}
	}
}
