package ratelimit

import (
	"testing"
	"time"
)

func TestAttemptsLockAndExpire(t *testing.T) {
	now := time.Date(2026, 1, 1, 9, 0, 0, 0, time.UTC)
	attempts := NewAttempts(3, 10*time.Minute, func() time.Time { return now })

	for i := 0; i < 2; i++ {
		attempts.Fail("k")
	}
	if blocked, _ := attempts.Blocked("k"); blocked {
		t.Fatal("blocked before reaching the limit")
	}
	attempts.Fail("k")
	blocked, wait := attempts.Blocked("k")
	if !blocked || wait <= 0 {
		t.Fatalf("expected lock after 3 failures, got blocked=%v wait=%v", blocked, wait)
	}
	if other, _ := attempts.Blocked("other"); other {
		t.Fatal("unrelated key must not be blocked")
	}

	now = now.Add(11 * time.Minute)
	if blocked, _ := attempts.Blocked("k"); blocked {
		t.Fatal("lock must expire after the window")
	}

	attempts.Fail("k")
	attempts.Reset("k")
	attempts.Fail("k")
	attempts.Fail("k")
	if blocked, _ := attempts.Blocked("k"); blocked {
		t.Fatal("reset must clear earlier failures")
	}
}
