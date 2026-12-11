package memory

import (
	"context"
	"errors"

	"ots/backend/internal/domain/identity"
)

// memoryTwoFactor bir hesabın iki adımlı doğrulama kaydıdır (bkz. postgres user_two_factor).
type memoryTwoFactor struct {
	secretSealed string
	confirmed    bool
	lastStep     int64
	// recovery: yedek kod özeti -> kullanıldı mı.
	recovery map[string]bool
}

func (s *Store) TwoFactorRecord(_ context.Context, userID string) (identity.TwoFactorRecord, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	entry, ok := s.twoFactor[userID]
	if !ok {
		return identity.TwoFactorRecord{}, nil
	}
	return identity.TwoFactorRecord{SecretSealed: entry.secretSealed, Confirmed: entry.confirmed}, nil
}

func (s *Store) SaveTwoFactorPending(_ context.Context, userID string, secretSealed string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.twoFactor == nil {
		s.twoFactor = map[string]*memoryTwoFactor{}
	}
	if entry, ok := s.twoFactor[userID]; ok && entry.confirmed {
		return nil
	}
	s.twoFactor[userID] = &memoryTwoFactor{secretSealed: secretSealed, recovery: map[string]bool{}}
	return nil
}

func (s *Store) ConfirmTwoFactor(_ context.Context, userID string, usedStep int64, recoveryHashes []string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	entry, ok := s.twoFactor[userID]
	if !ok || entry.confirmed {
		return errors.New("two factor setup not pending")
	}
	entry.confirmed = true
	entry.lastStep = usedStep
	entry.recovery = map[string]bool{}
	for _, hash := range recoveryHashes {
		entry.recovery[hash] = false
	}
	return nil
}

func (s *Store) MarkTwoFactorStep(_ context.Context, userID string, step int64) (bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	entry, ok := s.twoFactor[userID]
	if !ok || !entry.confirmed || entry.lastStep >= step {
		return false, nil
	}
	entry.lastStep = step
	return true, nil
}

func (s *Store) UseTwoFactorRecoveryCode(_ context.Context, userID string, codeHash string) (bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	entry, ok := s.twoFactor[userID]
	if !ok {
		return false, nil
	}
	used, exists := entry.recovery[codeHash]
	if !exists || used {
		return false, nil
	}
	entry.recovery[codeHash] = true
	return true, nil
}

func (s *Store) ReplaceTwoFactorRecoveryCodes(_ context.Context, userID string, recoveryHashes []string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	entry, ok := s.twoFactor[userID]
	if !ok {
		return nil
	}
	entry.recovery = map[string]bool{}
	for _, hash := range recoveryHashes {
		entry.recovery[hash] = false
	}
	return nil
}

func (s *Store) TwoFactorRecoveryCodesLeft(_ context.Context, userID string) (int, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	entry, ok := s.twoFactor[userID]
	if !ok {
		return 0, nil
	}
	left := 0
	for _, used := range entry.recovery {
		if !used {
			left++
		}
	}
	return left, nil
}

func (s *Store) DeleteTwoFactor(_ context.Context, userID string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	delete(s.twoFactor, userID)
	return nil
}
