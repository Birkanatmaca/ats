package school

import (
	"context"
	"errors"
	"strings"
	"time"
	"unicode/utf8"

	domain "ots/backend/internal/domain/school"
)

type Repository interface {
	CurrentTenant(ctx context.Context, tenantID string) (domain.Tenant, bool)
	ListAnnouncements(ctx context.Context, tenantID string) []domain.Announcement
	CreateAnnouncement(ctx context.Context, tenantID string, createdBy string, input domain.CreateAnnouncementInput) (domain.Announcement, bool)
	UpdateAnnouncement(ctx context.Context, tenantID string, announcementID string, input domain.UpdateAnnouncementInput) (domain.Announcement, bool)
	PrincipalRoster(ctx context.Context, tenantID string) (domain.PrincipalRoster, error)

	ListClasses(ctx context.Context, tenantID string) ([]domain.PrincipalRosterClass, error)
	CreateClass(ctx context.Context, tenantID string, input domain.CreateClassInput) (domain.PrincipalRosterClass, error)
	UpdateClass(ctx context.Context, tenantID string, classID string, input domain.UpdateClassInput) (domain.PrincipalRosterClass, error)
	DeleteClass(ctx context.Context, tenantID string, classID string) error

	ListStudents(ctx context.Context, tenantID string) ([]domain.PrincipalRosterStudent, error)
	ListStudentsForTeacher(ctx context.Context, tenantID, teacherUserID string) ([]domain.PrincipalRosterStudent, error)
	ListStudentsPage(ctx context.Context, tenantID, query string, offset, limit int) ([]domain.PrincipalRosterStudent, int, error)
	CreateStudent(ctx context.Context, tenantID string, input domain.CreateStudentInput) (domain.PrincipalRosterStudent, error)
	UpdateStudent(ctx context.Context, tenantID string, studentID string, input domain.UpdateStudentInput) (domain.PrincipalRosterStudent, error)

	ListSubjects(ctx context.Context, tenantID string) ([]domain.Subject, error)
	CreateSubject(ctx context.Context, tenantID string, input domain.CreateSubjectInput) (domain.Subject, error)

	ListTeachers(ctx context.Context, tenantID string) ([]domain.Teacher, error)
	CreateTeacher(ctx context.Context, tenantID string, input domain.CreateTeacherInput) (domain.Teacher, error)
	ProvisionTeacher(ctx context.Context, tenantID string, input domain.ProvisionTeacherInput) (domain.ProvisionTeacherResult, error)
	ProvisionServiceDriver(ctx context.Context, tenantID string, input domain.ProvisionServiceDriverInput) (domain.ProvisionServiceDriverResult, error)
	ProvisionGuardian(ctx context.Context, tenantID string, input domain.ProvisionGuardianInput) (domain.ProvisionGuardianResult, error)
	ListManagedGuardians(ctx context.Context, tenantID string) ([]domain.ManagedGuardian, error)
	GetManagedGuardian(ctx context.Context, tenantID, guardianID string) (domain.ManagedGuardian, bool)
	UpdateManagedGuardian(ctx context.Context, tenantID, guardianID string, input domain.UpdateManagedGuardianInput) (domain.ManagedGuardian, error)
	SetManagedGuardianStatus(ctx context.Context, tenantID, guardianID, status string) (domain.ManagedGuardian, error)
	ResetManagedGuardianPassword(ctx context.Context, tenantID, guardianID string) (string, error)
	LinkManagedGuardianStudent(ctx context.Context, tenantID, guardianID string, input domain.LinkManagedGuardianStudentInput) (domain.ManagedGuardian, error)
	UnlinkManagedGuardianStudent(ctx context.Context, tenantID, guardianID, studentID string) (domain.ManagedGuardian, error)
	ResetTeacherPassword(ctx context.Context, tenantID string, teacherID string) (string, error)
	UpdateTeacher(ctx context.Context, tenantID string, teacherID string, input domain.UpdateTeacherInput) (domain.Teacher, error)

	ImportStudents(ctx context.Context, tenantID string, input domain.ImportStudentsInput) (domain.ImportStudentsResult, error)

	AssignClassStudent(ctx context.Context, tenantID string, classID string, input domain.AssignClassStudentInput) (domain.ClassStudentAssignment, error)

	ListAcademicYears(ctx context.Context, tenantID string) ([]domain.AcademicYear, error)
	CreateAcademicYear(ctx context.Context, tenantID string, input domain.CreateAcademicYearInput) (domain.AcademicYear, error)
	ListTerms(ctx context.Context, tenantID string) ([]domain.Term, error)
	CreateTerm(ctx context.Context, tenantID string, input domain.CreateTermInput) (domain.Term, error)
}

var (
	ErrClassNotFound        = domain.ErrClassNotFound
	ErrStudentNotFound      = domain.ErrStudentNotFound
	ErrTeacherNotFound      = domain.ErrTeacherNotFound
	ErrGuardianNotFound     = domain.ErrGuardianNotFound
	ErrGuardianLinkExists   = domain.ErrGuardianLinkExists
	ErrSubjectNotFound      = domain.ErrSubjectNotFound
	ErrAcademicYearNotFound = domain.ErrAcademicYearNotFound
	ErrTermNotFound         = domain.ErrTermNotFound
	ErrDuplicateCode        = domain.ErrDuplicateCode
	ErrDuplicateNumber      = domain.ErrDuplicateNumber
	ErrDuplicateTeacher     = domain.ErrDuplicateTeacher
	ErrDuplicateEmail       = domain.ErrDuplicateEmail
	ErrUserNotInTenant      = domain.ErrUserNotInTenant
	ErrInvalidInput         = domain.ErrInvalidInput
	ErrInvalidAnnouncement  = domain.ErrInvalidAnnouncement
	ErrAnnouncementNotFound = domain.ErrAnnouncementNotFound
	ErrDuplicateClassName   = domain.ErrDuplicateClassName
	ErrClassHasStudents     = domain.ErrClassHasStudents
	ErrClassHasLessons      = domain.ErrClassHasLessons
)

type Service struct {
	repo Repository
}

func NewService(repo Repository) *Service {
	return &Service{repo: repo}
}

func (s *Service) CurrentTenant(ctx context.Context, tenantID string) (domain.Tenant, bool) {
	return s.repo.CurrentTenant(ctx, tenantID)
}

func (s *Service) ListAnnouncements(ctx context.Context, tenantID string) []domain.Announcement {
	return s.repo.ListAnnouncements(ctx, tenantID)
}

func (s *Service) CreateAnnouncement(ctx context.Context, tenantID string, createdBy string, input domain.CreateAnnouncementInput) (domain.Announcement, error) {
	if strings.TrimSpace(input.Title) == "" || strings.TrimSpace(input.Body) == "" || strings.TrimSpace(input.Audience) == "" {
		return domain.Announcement{}, ErrInvalidAnnouncement
	}
	item, ok := s.repo.CreateAnnouncement(ctx, tenantID, createdBy, input)
	if !ok {
		return domain.Announcement{}, errors.New("announcement create failed")
	}
	return item, nil
}

func (s *Service) UpdateAnnouncement(ctx context.Context, tenantID string, announcementID string, input domain.UpdateAnnouncementInput) (domain.Announcement, error) {
	if input.Title == nil && input.Body == nil && input.Audience == nil {
		return domain.Announcement{}, ErrInvalidAnnouncement
	}
	if input.Title != nil && strings.TrimSpace(*input.Title) == "" {
		return domain.Announcement{}, ErrInvalidAnnouncement
	}
	if input.Body != nil && strings.TrimSpace(*input.Body) == "" {
		return domain.Announcement{}, ErrInvalidAnnouncement
	}
	if input.Audience != nil && strings.TrimSpace(*input.Audience) == "" {
		return domain.Announcement{}, ErrInvalidAnnouncement
	}
	item, ok := s.repo.UpdateAnnouncement(ctx, tenantID, announcementID, input)
	if !ok {
		return domain.Announcement{}, ErrAnnouncementNotFound
	}
	return item, nil
}

func (s *Service) PrincipalRoster(ctx context.Context, tenantID string) (domain.PrincipalRoster, error) {
	return s.repo.PrincipalRoster(ctx, tenantID)
}

func (s *Service) ListClasses(ctx context.Context, tenantID string) ([]domain.PrincipalRosterClass, error) {
	return s.repo.ListClasses(ctx, tenantID)
}

func (s *Service) CreateClass(ctx context.Context, tenantID string, input domain.CreateClassInput) (domain.PrincipalRosterClass, error) {
	if strings.TrimSpace(input.Name) == "" {
		return domain.PrincipalRosterClass{}, ErrInvalidInput
	}
	if utf8.RuneCountInString(strings.TrimSpace(input.Name)) > domain.MaxClassNameLength {
		return domain.PrincipalRosterClass{}, domain.Invalid("Sınıf adı en fazla 100 karakter olabilir.")
	}
	if strings.TrimSpace(input.Level) == "" {
		input.Level = "Genel"
	}
	return s.repo.CreateClass(ctx, tenantID, input)
}

func (s *Service) UpdateClass(ctx context.Context, tenantID string, classID string, input domain.UpdateClassInput) (domain.PrincipalRosterClass, error) {
	if strings.TrimSpace(classID) == "" {
		return domain.PrincipalRosterClass{}, ErrInvalidInput
	}
	if input.Name != nil && strings.TrimSpace(*input.Name) == "" {
		return domain.PrincipalRosterClass{}, ErrInvalidInput
	}
	if input.Name != nil && utf8.RuneCountInString(strings.TrimSpace(*input.Name)) > domain.MaxClassNameLength {
		return domain.PrincipalRosterClass{}, domain.Invalid("Sınıf adı en fazla 100 karakter olabilir.")
	}
	item, err := s.repo.UpdateClass(ctx, tenantID, classID, input)
	if errors.Is(err, domain.ErrClassNotFound) {
		return domain.PrincipalRosterClass{}, ErrClassNotFound
	}
	return item, err
}

// DeleteClass sınıfı siler (soft delete). Aktif öğrencisi veya arşivlenmemiş ders programında
// dersi olan sınıf silinemez.
func (s *Service) DeleteClass(ctx context.Context, tenantID string, classID string) error {
	if strings.TrimSpace(classID) == "" {
		return ErrInvalidInput
	}
	return s.repo.DeleteClass(ctx, tenantID, strings.TrimSpace(classID))
}

func (s *Service) ListStudents(ctx context.Context, tenantID string) ([]domain.PrincipalRosterStudent, error) {
	return s.repo.ListStudents(ctx, tenantID)
}

func (s *Service) ListStudentsForTeacher(ctx context.Context, tenantID, teacherUserID string) ([]domain.PrincipalRosterStudent, error) {
	return s.repo.ListStudentsForTeacher(ctx, tenantID, teacherUserID)
}

func (s *Service) ListStudentsPage(ctx context.Context, tenantID, query string, offset, limit int) ([]domain.PrincipalRosterStudent, int, error) {
	return s.repo.ListStudentsPage(ctx, tenantID, query, offset, limit)
}

func (s *Service) CreateStudent(ctx context.Context, tenantID string, input domain.CreateStudentInput) (domain.PrincipalRosterStudent, error) {
	if strings.TrimSpace(input.SchoolNumber) == "" {
		return domain.PrincipalRosterStudent{}, ErrInvalidInput
	}
	if domain.JoinFullName(input.FirstName, input.LastName) == "" {
		return domain.PrincipalRosterStudent{}, ErrInvalidInput
	}
	if err := normalizeCreateStudentInput(&input, time.Now()); err != nil {
		return domain.PrincipalRosterStudent{}, err
	}
	item, err := s.repo.CreateStudent(ctx, tenantID, input)
	if errors.Is(err, domain.ErrDuplicateNumber) {
		return domain.PrincipalRosterStudent{}, ErrDuplicateNumber
	}
	if errors.Is(err, domain.ErrClassNotFound) {
		return domain.PrincipalRosterStudent{}, ErrClassNotFound
	}
	return item, err
}

func (s *Service) UpdateStudent(ctx context.Context, tenantID string, studentID string, input domain.UpdateStudentInput) (domain.PrincipalRosterStudent, error) {
	if strings.TrimSpace(studentID) == "" {
		return domain.PrincipalRosterStudent{}, ErrInvalidInput
	}
	if input.SchoolNumber != nil && strings.TrimSpace(*input.SchoolNumber) == "" {
		return domain.PrincipalRosterStudent{}, ErrInvalidInput
	}
	if err := normalizeUpdateStudentInput(&input, time.Now()); err != nil {
		return domain.PrincipalRosterStudent{}, err
	}
	item, err := s.repo.UpdateStudent(ctx, tenantID, studentID, input)
	if errors.Is(err, domain.ErrStudentNotFound) {
		return domain.PrincipalRosterStudent{}, ErrStudentNotFound
	}
	if errors.Is(err, domain.ErrDuplicateNumber) {
		return domain.PrincipalRosterStudent{}, ErrDuplicateNumber
	}
	if errors.Is(err, domain.ErrClassNotFound) {
		return domain.PrincipalRosterStudent{}, ErrClassNotFound
	}
	return item, err
}

func (s *Service) ListSubjects(ctx context.Context, tenantID string) ([]domain.Subject, error) {
	return s.repo.ListSubjects(ctx, tenantID)
}

func (s *Service) CreateSubject(ctx context.Context, tenantID string, input domain.CreateSubjectInput) (domain.Subject, error) {
	if strings.TrimSpace(input.Name) == "" || strings.TrimSpace(input.Code) == "" {
		return domain.Subject{}, ErrInvalidInput
	}
	item, err := s.repo.CreateSubject(ctx, tenantID, input)
	if errors.Is(err, domain.ErrDuplicateCode) {
		return domain.Subject{}, ErrDuplicateCode
	}
	return item, err
}

func (s *Service) ListTeachers(ctx context.Context, tenantID string) ([]domain.Teacher, error) {
	return s.repo.ListTeachers(ctx, tenantID)
}

func (s *Service) CreateTeacher(ctx context.Context, tenantID string, input domain.CreateTeacherInput) (domain.Teacher, error) {
	if strings.TrimSpace(input.UserID) == "" {
		return domain.Teacher{}, ErrInvalidInput
	}
	item, err := s.repo.CreateTeacher(ctx, tenantID, input)
	if errors.Is(err, domain.ErrDuplicateTeacher) {
		return domain.Teacher{}, ErrDuplicateTeacher
	}
	if errors.Is(err, domain.ErrUserNotInTenant) {
		return domain.Teacher{}, ErrUserNotInTenant
	}
	return item, err
}

func (s *Service) ProvisionTeacher(ctx context.Context, tenantID string, input domain.ProvisionTeacherInput) (domain.ProvisionTeacherResult, error) {
	email := strings.ToLower(strings.TrimSpace(input.Email))
	if email == "" || !strings.Contains(email, "@") {
		return domain.ProvisionTeacherResult{}, ErrInvalidInput
	}
	if domain.JoinFullName(input.FirstName, input.LastName) == "" {
		return domain.ProvisionTeacherResult{}, ErrInvalidInput
	}
	result, err := s.repo.ProvisionTeacher(ctx, tenantID, input)
	if errors.Is(err, domain.ErrDuplicateEmail) {
		return domain.ProvisionTeacherResult{}, ErrDuplicateEmail
	}
	return result, err
}

func (s *Service) ProvisionServiceDriver(ctx context.Context, tenantID string, input domain.ProvisionServiceDriverInput) (domain.ProvisionServiceDriverResult, error) {
	email := strings.ToLower(strings.TrimSpace(input.Email))
	if email == "" || !strings.Contains(email, "@") {
		return domain.ProvisionServiceDriverResult{}, ErrInvalidInput
	}
	if domain.JoinFullName(input.FirstName, input.LastName) == "" {
		return domain.ProvisionServiceDriverResult{}, ErrInvalidInput
	}
	result, err := s.repo.ProvisionServiceDriver(ctx, tenantID, input)
	if errors.Is(err, domain.ErrDuplicateEmail) {
		return domain.ProvisionServiceDriverResult{}, ErrDuplicateEmail
	}
	return result, err
}

func (s *Service) ProvisionGuardian(ctx context.Context, tenantID string, input domain.ProvisionGuardianInput) (domain.ProvisionGuardianResult, error) {
	email := strings.ToLower(strings.TrimSpace(input.Email))
	if email == "" || !strings.Contains(email, "@") {
		return domain.ProvisionGuardianResult{}, ErrInvalidInput
	}
	if domain.JoinFullName(input.FirstName, input.LastName) == "" {
		return domain.ProvisionGuardianResult{}, ErrInvalidInput
	}
	if len(input.StudentIDs) == 0 {
		return domain.ProvisionGuardianResult{}, ErrInvalidInput
	}
	result, err := s.repo.ProvisionGuardian(ctx, tenantID, input)
	if errors.Is(err, domain.ErrDuplicateEmail) {
		return domain.ProvisionGuardianResult{}, ErrDuplicateEmail
	}
	if errors.Is(err, domain.ErrStudentNotFound) {
		return domain.ProvisionGuardianResult{}, ErrStudentNotFound
	}
	return result, err
}

func (s *Service) ListManagedGuardians(ctx context.Context, tenantID string) ([]domain.ManagedGuardian, error) {
	return s.repo.ListManagedGuardians(ctx, tenantID)
}

func (s *Service) GetManagedGuardian(ctx context.Context, tenantID, guardianID string) (domain.ManagedGuardian, error) {
	guardianID = strings.TrimSpace(guardianID)
	if guardianID == "" {
		return domain.ManagedGuardian{}, ErrInvalidInput
	}
	item, ok := s.repo.GetManagedGuardian(ctx, tenantID, guardianID)
	if !ok {
		return domain.ManagedGuardian{}, ErrGuardianNotFound
	}
	return item, nil
}

func (s *Service) UpdateManagedGuardian(ctx context.Context, tenantID, guardianID string, input domain.UpdateManagedGuardianInput) (domain.ManagedGuardian, error) {
	guardianID = strings.TrimSpace(guardianID)
	if guardianID == "" {
		return domain.ManagedGuardian{}, ErrInvalidInput
	}
	item, err := s.repo.UpdateManagedGuardian(ctx, tenantID, guardianID, input)
	if errors.Is(err, domain.ErrGuardianNotFound) {
		return domain.ManagedGuardian{}, ErrGuardianNotFound
	}
	if errors.Is(err, domain.ErrInvalidInput) {
		return domain.ManagedGuardian{}, ErrInvalidInput
	}
	return item, err
}

func (s *Service) SetManagedGuardianStatus(ctx context.Context, tenantID, guardianID, status string) (domain.ManagedGuardian, error) {
	guardianID = strings.TrimSpace(guardianID)
	status = strings.ToLower(strings.TrimSpace(status))
	if guardianID == "" || (status != "active" && status != "passive") {
		return domain.ManagedGuardian{}, ErrInvalidInput
	}
	item, err := s.repo.SetManagedGuardianStatus(ctx, tenantID, guardianID, status)
	if errors.Is(err, domain.ErrGuardianNotFound) {
		return domain.ManagedGuardian{}, ErrGuardianNotFound
	}
	return item, err
}

func (s *Service) ResetManagedGuardianPassword(ctx context.Context, tenantID, guardianID string) (string, error) {
	guardianID = strings.TrimSpace(guardianID)
	if guardianID == "" {
		return "", ErrInvalidInput
	}
	temp, err := s.repo.ResetManagedGuardianPassword(ctx, tenantID, guardianID)
	if errors.Is(err, domain.ErrGuardianNotFound) {
		return "", ErrGuardianNotFound
	}
	return temp, err
}

func (s *Service) LinkManagedGuardianStudent(ctx context.Context, tenantID, guardianID string, input domain.LinkManagedGuardianStudentInput) (domain.ManagedGuardian, error) {
	guardianID = strings.TrimSpace(guardianID)
	input.StudentID = strings.TrimSpace(input.StudentID)
	if guardianID == "" || input.StudentID == "" {
		return domain.ManagedGuardian{}, ErrInvalidInput
	}
	item, err := s.repo.LinkManagedGuardianStudent(ctx, tenantID, guardianID, input)
	if errors.Is(err, domain.ErrGuardianNotFound) {
		return domain.ManagedGuardian{}, ErrGuardianNotFound
	}
	if errors.Is(err, domain.ErrStudentNotFound) {
		return domain.ManagedGuardian{}, ErrStudentNotFound
	}
	if errors.Is(err, domain.ErrGuardianLinkExists) {
		return domain.ManagedGuardian{}, ErrGuardianLinkExists
	}
	return item, err
}

func (s *Service) UnlinkManagedGuardianStudent(ctx context.Context, tenantID, guardianID, studentID string) (domain.ManagedGuardian, error) {
	guardianID = strings.TrimSpace(guardianID)
	studentID = strings.TrimSpace(studentID)
	if guardianID == "" || studentID == "" {
		return domain.ManagedGuardian{}, ErrInvalidInput
	}
	item, err := s.repo.UnlinkManagedGuardianStudent(ctx, tenantID, guardianID, studentID)
	if errors.Is(err, domain.ErrGuardianNotFound) {
		return domain.ManagedGuardian{}, ErrGuardianNotFound
	}
	return item, err
}

func (s *Service) ResetTeacherPassword(ctx context.Context, tenantID string, teacherID string) (string, error) {
	if strings.TrimSpace(teacherID) == "" {
		return "", ErrInvalidInput
	}
	temp, err := s.repo.ResetTeacherPassword(ctx, tenantID, teacherID)
	if errors.Is(err, domain.ErrTeacherNotFound) {
		return "", ErrTeacherNotFound
	}
	return temp, err
}

func (s *Service) UpdateTeacher(ctx context.Context, tenantID string, teacherID string, input domain.UpdateTeacherInput) (domain.Teacher, error) {
	if strings.TrimSpace(teacherID) == "" {
		return domain.Teacher{}, ErrInvalidInput
	}
	if input.FullName != nil && strings.TrimSpace(*input.FullName) == "" {
		return domain.Teacher{}, ErrInvalidInput
	}
	if input.WeeklyLessonHours != nil && (*input.WeeklyLessonHours < 0 || *input.WeeklyLessonHours > 60) {
		return domain.Teacher{}, ErrInvalidInput
	}
	item, err := s.repo.UpdateTeacher(ctx, tenantID, teacherID, input)
	if errors.Is(err, domain.ErrTeacherNotFound) {
		return domain.Teacher{}, ErrTeacherNotFound
	}
	return item, err
}

func (s *Service) AssignClassStudent(ctx context.Context, tenantID string, classID string, input domain.AssignClassStudentInput) (domain.ClassStudentAssignment, error) {
	if strings.TrimSpace(classID) == "" || strings.TrimSpace(input.StudentID) == "" {
		return domain.ClassStudentAssignment{}, ErrInvalidInput
	}
	item, err := s.repo.AssignClassStudent(ctx, tenantID, classID, input)
	if errors.Is(err, domain.ErrClassNotFound) {
		return domain.ClassStudentAssignment{}, ErrClassNotFound
	}
	if errors.Is(err, domain.ErrStudentNotFound) {
		return domain.ClassStudentAssignment{}, ErrStudentNotFound
	}
	return item, err
}

func (s *Service) ImportStudents(ctx context.Context, tenantID string, input domain.ImportStudentsInput) (domain.ImportStudentsResult, error) {
	if strings.TrimSpace(input.ClassID) == "" || len(input.Students) == 0 {
		return domain.ImportStudentsResult{}, ErrInvalidInput
	}
	return s.repo.ImportStudents(ctx, tenantID, input)
}

func (s *Service) ListAcademicYears(ctx context.Context, tenantID string) ([]domain.AcademicYear, error) {
	return s.repo.ListAcademicYears(ctx, tenantID)
}

func (s *Service) CreateAcademicYear(ctx context.Context, tenantID string, input domain.CreateAcademicYearInput) (domain.AcademicYear, error) {
	if strings.TrimSpace(input.Name) == "" || strings.TrimSpace(input.StartsOn) == "" || strings.TrimSpace(input.EndsOn) == "" {
		return domain.AcademicYear{}, ErrInvalidInput
	}
	return s.repo.CreateAcademicYear(ctx, tenantID, input)
}

func (s *Service) ListTerms(ctx context.Context, tenantID string) ([]domain.Term, error) {
	return s.repo.ListTerms(ctx, tenantID)
}

func (s *Service) CreateTerm(ctx context.Context, tenantID string, input domain.CreateTermInput) (domain.Term, error) {
	if strings.TrimSpace(input.Name) == "" || strings.TrimSpace(input.AcademicYearID) == "" ||
		strings.TrimSpace(input.StartsOn) == "" || strings.TrimSpace(input.EndsOn) == "" {
		return domain.Term{}, ErrInvalidInput
	}
	item, err := s.repo.CreateTerm(ctx, tenantID, input)
	if errors.Is(err, domain.ErrAcademicYearNotFound) {
		return domain.Term{}, ErrAcademicYearNotFound
	}
	return item, err
}

// normalizeCreateStudentInput öğrenci alanlarını doğrular ve normalleştirir (doğum tarihi,
// cinsiyet, veli telefonu, ad uzunluğu, okul numarası).
func normalizeCreateStudentInput(input *domain.CreateStudentInput, now time.Time) error {
	input.FirstName = strings.TrimSpace(input.FirstName)
	input.LastName = strings.TrimSpace(input.LastName)
	if err := domain.ValidateStudentName(input.FirstName, input.LastName); err != nil {
		return err
	}
	input.SchoolNumber = strings.TrimSpace(input.SchoolNumber)
	if err := domain.ValidateSchoolNumber(input.SchoolNumber); err != nil {
		return err
	}
	input.ClassID = strings.TrimSpace(input.ClassID)
	birthDate, err := domain.NormalizeBirthDate(input.BirthDate, now)
	if err != nil {
		return err
	}
	input.BirthDate = birthDate
	gender, err := domain.NormalizeGender(input.Gender)
	if err != nil {
		return err
	}
	input.Gender = gender
	phone, err := domain.NormalizePhone(input.GuardianPhone)
	if err != nil {
		return err
	}
	input.GuardianPhone = phone
	if utf8.RuneCountInString(strings.TrimSpace(input.GuardianName)) > domain.MaxStudentNameLength {
		return domain.Invalid("Veli adı en fazla 100 karakter olabilir.")
	}
	return nil
}

// normalizeUpdateStudentInput yalnızca gönderilen alanları doğrular ve normalleştirir.
func normalizeUpdateStudentInput(input *domain.UpdateStudentInput, now time.Time) error {
	first, last := "", ""
	if input.FirstName != nil {
		first = strings.TrimSpace(*input.FirstName)
		input.FirstName = &first
	}
	if input.LastName != nil {
		last = strings.TrimSpace(*input.LastName)
		input.LastName = &last
	}
	if err := domain.ValidateStudentName(first, last); err != nil {
		return err
	}
	if input.SchoolNumber != nil {
		number := strings.TrimSpace(*input.SchoolNumber)
		if err := domain.ValidateSchoolNumber(number); err != nil {
			return err
		}
		input.SchoolNumber = &number
	}
	if input.ClassID != nil {
		classID := strings.TrimSpace(*input.ClassID)
		input.ClassID = &classID
	}
	if input.BirthDate != nil {
		birthDate, err := domain.NormalizeBirthDate(*input.BirthDate, now)
		if err != nil {
			return err
		}
		input.BirthDate = &birthDate
	}
	if input.Gender != nil {
		gender, err := domain.NormalizeGender(*input.Gender)
		if err != nil {
			return err
		}
		input.Gender = &gender
	}
	if input.GuardianPhone != nil {
		phone, err := domain.NormalizePhone(*input.GuardianPhone)
		if err != nil {
			return err
		}
		input.GuardianPhone = &phone
	}
	if input.GuardianName != nil && utf8.RuneCountInString(strings.TrimSpace(*input.GuardianName)) > domain.MaxStudentNameLength {
		return domain.Invalid("Veli adı en fazla 100 karakter olabilir.")
	}
	return nil
}
