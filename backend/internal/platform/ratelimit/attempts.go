// Package ratelimit, giriş gibi tahmin edilebilir uçlarda deneme sayısını sınırlar.
package ratelimit

import (
	"sync"
	"time"
)

// Attempts, bir anahtar (ör. e-posta ya da IP) için pencere içindeki başarısız denemeleri sayar.
// Sınır aşılınca anahtar pencere dolana kadar kilitlenir. Durum bellekte tutulur; tek backend
// örneği için yeterlidir, yeniden başlatmada sıfırlanır.
type Attempts struct {
	mu     sync.Mutex
	max    int
	window time.Duration
	now    func() time.Time
	items  map[string]*attemptEntry
}

type attemptEntry struct {
	count int
	first time.Time
}

func NewAttempts(max int, window time.Duration, now func() time.Time) *Attempts {
	if now == nil {
		now = time.Now
	}
	return &Attempts{max: max, window: window, now: now, items: map[string]*attemptEntry{}}
}

// Blocked, anahtar kilitliyse true ve kilidin kalan süresini döner.
func (a *Attempts) Blocked(key string) (bool, time.Duration) {
	a.mu.Lock()
	defer a.mu.Unlock()
	entry, ok := a.items[key]
	if !ok {
		return false, 0
	}
	remaining := a.window - a.now().Sub(entry.first)
	if remaining <= 0 {
		delete(a.items, key)
		return false, 0
	}
	if entry.count >= a.max {
		return true, remaining
	}
	return false, 0
}

// Fail bir başarısız denemeyi kaydeder.
func (a *Attempts) Fail(key string) {
	a.mu.Lock()
	defer a.mu.Unlock()
	now := a.now()
	entry, ok := a.items[key]
	if !ok || now.Sub(entry.first) >= a.window {
		a.items[key] = &attemptEntry{count: 1, first: now}
		a.pruneLocked(now)
		return
	}
	entry.count++
}

// Reset başarılı girişten sonra sayacı temizler.
func (a *Attempts) Reset(key string) {
	a.mu.Lock()
	defer a.mu.Unlock()
	delete(a.items, key)
}

// pruneLocked harita sınırsız büyümesin diye süresi dolmuş kayıtları atar.
func (a *Attempts) pruneLocked(now time.Time) {
	if len(a.items) < 5000 {
		return
	}
	for key, entry := range a.items {
		if now.Sub(entry.first) >= a.window {
			delete(a.items, key)
		}
	}
}
