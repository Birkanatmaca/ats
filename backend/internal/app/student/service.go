// Package student, öğrencinin kendi verisine eriştiği self-servis akışı yönetir.
// Öğrenci kimliği her zaman oturumdaki kullanıcıdan çözülür; istekten alınmaz.
package student

import (
	"context"
	"errors"
	"net/mail"
	"strings"

	guardiandomain "ots/backend/internal/domain/guardian"
	domain "ots/backend/internal/domain/student"
)

var (
	ErrNoStudent       = errors.New("user is not linked to a student")
	ErrStudentNotFound = errors.New("student not found")
	ErrInvalidInput    = errors.New("invalid student account input")
	ErrAccountExists   = errors.New("student already has an account")
	ErrDuplicateEmail  = errors.New("email already in use")
)

type Repository interface {
	StudentProfileForUser(ctx context.Context, tenantID, userID string) (domain.Profile, bool)
	StudentScheduleByID(ctx context.Context, tenantID, studentID string) (guardiandomain.StudentSchedule, bool)
	StudentAttendanceByID(ctx context.Context, tenantID, studentID string) (guardiandomain.StudentAttendance, bool)
	ListStudentAccounts(ctx context.Context, tenantID string) ([]domain.Account, error)
	// ProvisionStudentAccount ErrStudentNotFound, ErrAccountExists veya ErrDuplicateEmail döndürebilir.
	ProvisionStudentAccount(ctx context.Context, tenantID, studentID, email string) (domain.ProvisionAccountResult, error)
}

type Service struct {
	repo Repository
}

func NewService(repo Repository) *Service {
	return &Service{repo: repo}
}

func (s *Service) Profile(ctx context.Context, tenantID, userID string) (domain.Profile, error) {
	profile, ok := s.repo.StudentProfileForUser(ctx, tenantID, userID)
	if !ok {
		return domain.Profile{}, ErrNoStudent
	}
	return profile, nil
}

func (s *Service) Schedule(ctx context.Context, tenantID, userID string) (guardiandomain.StudentSchedule, error) {
	profile, err := s.Profile(ctx, tenantID, userID)
	if err != nil {
		return guardiandomain.StudentSchedule{}, err
	}
	schedule, ok := s.repo.StudentScheduleByID(ctx, tenantID, profile.StudentID)
	if !ok {
		return guardiandomain.StudentSchedule{}, ErrNoStudent
	}
	return schedule, nil
}

func (s *Service) Attendance(ctx context.Context, tenantID, userID string) (guardiandomain.StudentAttendance, error) {
	profile, err := s.Profile(ctx, tenantID, userID)
	if err != nil {
		return guardiandomain.StudentAttendance{}, err
	}
	attendance, ok := s.repo.StudentAttendanceByID(ctx, tenantID, profile.StudentID)
	if !ok {
		return guardiandomain.StudentAttendance{}, ErrNoStudent
	}
	return attendance, nil
}

func (s *Service) ListAccounts(ctx context.Context, tenantID string) ([]domain.Account, error) {
	items, err := s.repo.ListStudentAccounts(ctx, tenantID)
	if items == nil {
		items = []domain.Account{}
	}
	return items, err
}

func (s *Service) ProvisionAccount(ctx context.Context, tenantID, studentID string, input domain.ProvisionAccountInput) (domain.ProvisionAccountResult, error) {
	studentID = strings.TrimSpace(studentID)
	email := strings.ToLower(strings.TrimSpace(input.Email))
	if tenantID == "" || studentID == "" || email == "" || len(email) > 254 {
		return domain.ProvisionAccountResult{}, ErrInvalidInput
	}
	if parsed, err := mail.ParseAddress(email); err != nil || parsed.Address != email {
		return domain.ProvisionAccountResult{}, ErrInvalidInput
	}
	return s.repo.ProvisionStudentAccount(ctx, tenantID, studentID, email)
}
