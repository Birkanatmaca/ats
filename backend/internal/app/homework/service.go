package homework

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	domain "ots/backend/internal/domain/homework"
)

var (
	ErrInvalidInput = errors.New("invalid homework input")
	ErrNotFound     = errors.New("homework not found")
	ErrForbidden    = errors.New("homework forbidden")
	// ErrDueDateOutOfRange son teslim tarihi izin verilen aralığın dışındaysa döner (ErrInvalidInput'u sarar).
	ErrDueDateOutOfRange = fmt.Errorf("%w: due date out of range", ErrInvalidInput)
)

const (
	// Geriye dönük ödev kaydına (ör. derste verilip sonradan girilen ödev) en fazla bu kadar izin verilir.
	maxDueDatePastDays = 7
	// Son teslim tarihi en fazla bir yıl ileri olabilir.
	maxDueDateFutureDays = 365
)

// Repository defines all persistence operations for the homework module.
type Repository interface {
	CreateAssignment(ctx context.Context, item domain.Assignment) (domain.Assignment, error)
	ListAssignments(ctx context.Context, tenantID, classID string) ([]domain.Assignment, error)
	GetAssignment(ctx context.Context, tenantID, assignmentID string) (domain.Assignment, bool, error)
	SubmitAssignment(ctx context.Context, submission domain.Submission) (domain.Submission, error)
	CountSubmissions(ctx context.Context, tenantID, assignmentID string) (int, error)
	TeacherCanManageClass(ctx context.Context, tenantID, teacherUserID, classID string) bool
	StudentCurrentClassID(ctx context.Context, tenantID, studentID string) (string, bool)
	StudentCanAccessAssignment(ctx context.Context, tenantID, studentID, assignmentID string) bool
	DeleteAssignment(ctx context.Context, tenantID, assignmentID string) error
	ListSubmissions(ctx context.Context, tenantID, assignmentID string) ([]domain.Submission, error)
	ListStudentSubmissions(ctx context.Context, tenantID, studentID string) ([]domain.Submission, error)
	GetSubmission(ctx context.Context, tenantID, submissionID string) (domain.Submission, bool, error)
	GradeSubmission(ctx context.Context, tenantID, submissionID string, score *float64, feedback, gradedBy string, at time.Time) (domain.Submission, error)
	ListClassRoster(ctx context.Context, tenantID, classID string) ([]domain.StudentRef, error)
	// Ödev kontrolü: öğretmenin öğrenci başına tuttuğu tamamlandı / yarım / yapılmadı kaydı.
	SaveChecks(ctx context.Context, tenantID string, checks []domain.Check) error
	ListChecks(ctx context.Context, tenantID, assignmentID string) ([]domain.Check, error)
	ListStudentChecks(ctx context.Context, tenantID, studentID string) ([]domain.Check, error)
	// Bildirimler en-iyi-çaba çalışır; hata ödev akışını durdurmaz.
	NotifyHomeworkClass(ctx context.Context, tenantID, classID, title, body, kind string)
	NotifyHomeworkStudent(ctx context.Context, tenantID, studentID, title, body, kind string)
	RecordHomeworkAudit(ctx context.Context, tenantID, actorID, action, resourceType, resourceID string)
}

type Service struct {
	repo  Repository
	clock func() time.Time
}

func NewService(repo Repository, clock func() time.Time) *Service {
	if clock == nil {
		clock = time.Now
	}
	return &Service{repo: repo, clock: clock}
}

func (s *Service) CreateAssignment(ctx context.Context, tenantID, teacherID string, input domain.CreateAssignmentInput) (domain.Assignment, error) {
	tenantID = strings.TrimSpace(tenantID)
	teacherID = strings.TrimSpace(teacherID)
	input.ClassID = strings.TrimSpace(input.ClassID)
	input.Course = strings.TrimSpace(input.Course)
	input.Title = strings.TrimSpace(input.Title)
	input.Description = strings.TrimSpace(input.Description)
	input.DueDate = strings.TrimSpace(input.DueDate)
	if tenantID == "" || teacherID == "" || input.ClassID == "" || input.Title == "" || input.DueDate == "" {
		return domain.Assignment{}, ErrInvalidInput
	}
	if !s.repo.TeacherCanManageClass(ctx, tenantID, teacherID, input.ClassID) {
		return domain.Assignment{}, ErrForbidden
	}
	dueDate, err := time.Parse("2006-01-02", input.DueDate)
	if err != nil {
		return domain.Assignment{}, ErrInvalidInput
	}
	now := s.clock()
	if !dueDateInRange(dueDate, now) {
		return domain.Assignment{}, ErrDueDateOutOfRange
	}
	item := domain.Assignment{
		TenantID:       tenantID,
		ClassID:        input.ClassID,
		Course:         input.Course,
		Title:          input.Title,
		Description:    input.Description,
		DueDate:        input.DueDate,
		CreatedBy:      teacherID,
		CreatedAt:      now,
		UpdatedAt:      now,
		AttachmentKeys: append([]string(nil), input.AttachmentKeys...),
	}
	saved, err := s.repo.CreateAssignment(ctx, item)
	if err != nil {
		return domain.Assignment{}, err
	}
	s.repo.RecordHomeworkAudit(ctx, tenantID, teacherID, "homework.assignment.create", "assignment", saved.ID)
	course := saved.Course
	if course == "" {
		course = "Ödev"
	}
	s.repo.NotifyHomeworkClass(ctx, tenantID, saved.ClassID,
		"Yeni ödev: "+saved.Title,
		course+" dersi için yeni ödev verildi. Son teslim: "+formatDueDate(saved.DueDate)+".",
		"homework:assigned:"+saved.ID)
	return saved, nil
}

func (s *Service) ListAssignments(ctx context.Context, tenantID, classID string) ([]domain.Assignment, error) {
	tenantID = strings.TrimSpace(tenantID)
	classID = strings.TrimSpace(classID)
	if tenantID == "" {
		return []domain.Assignment{}, nil
	}
	return s.repo.ListAssignments(ctx, tenantID, classID)
}

func (s *Service) GetAssignment(ctx context.Context, tenantID, assignmentID string) (domain.Assignment, error) {
	tenantID = strings.TrimSpace(tenantID)
	assignmentID = strings.TrimSpace(assignmentID)
	if tenantID == "" || assignmentID == "" {
		return domain.Assignment{}, ErrNotFound
	}
	item, found, err := s.repo.GetAssignment(ctx, tenantID, assignmentID)
	if err != nil {
		return domain.Assignment{}, err
	}
	if !found {
		return domain.Assignment{}, ErrNotFound
	}
	return item, nil
}

func (s *Service) SubmitAssignment(ctx context.Context, tenantID, assignmentID, studentID string, input domain.SubmitAssignmentInput) (domain.Submission, error) {
	tenantID = strings.TrimSpace(tenantID)
	assignmentID = strings.TrimSpace(assignmentID)
	studentID = strings.TrimSpace(studentID)
	input.Content = strings.TrimSpace(input.Content)
	input.FileKey = strings.TrimSpace(input.FileKey)
	if tenantID == "" || assignmentID == "" || studentID == "" {
		return domain.Submission{}, ErrInvalidInput
	}
	if input.Content == "" && input.FileKey == "" {
		return domain.Submission{}, ErrInvalidInput
	}
	assignment, found, err := s.repo.GetAssignment(ctx, tenantID, assignmentID)
	if err != nil {
		return domain.Submission{}, err
	}
	if !found {
		return domain.Submission{}, ErrNotFound
	}
	if !s.repo.StudentCanAccessAssignment(ctx, tenantID, studentID, assignmentID) {
		return domain.Submission{}, ErrForbidden
	}
	now := s.clock()
	submission := domain.Submission{
		TenantID:     tenantID,
		AssignmentID: assignmentID,
		StudentID:    studentID,
		Content:      input.Content,
		FileKey:      input.FileKey,
		SubmittedAt:  now,
	}
	saved, err := s.repo.SubmitAssignment(ctx, submission)
	if err != nil {
		return domain.Submission{}, err
	}
	s.repo.RecordHomeworkAudit(ctx, tenantID, studentID, "homework.submission.create", "submission", saved.ID)
	saved.Late = isLate(saved.SubmittedAt, assignment.DueDate)
	return saved, nil
}

func (s *Service) StudentCurrentClassID(ctx context.Context, tenantID, studentID string) (string, bool) {
	tenantID = strings.TrimSpace(tenantID)
	studentID = strings.TrimSpace(studentID)
	if tenantID == "" || studentID == "" {
		return "", false
	}
	return s.repo.StudentCurrentClassID(ctx, tenantID, studentID)
}

func (s *Service) StudentCanAccessAssignment(ctx context.Context, tenantID, studentID, assignmentID string) bool {
	tenantID = strings.TrimSpace(tenantID)
	studentID = strings.TrimSpace(studentID)
	assignmentID = strings.TrimSpace(assignmentID)
	if tenantID == "" || studentID == "" || assignmentID == "" {
		return false
	}
	return s.repo.StudentCanAccessAssignment(ctx, tenantID, studentID, assignmentID)
}

// Actor, ödev üzerinde işlem yapan personeli tanımlar.
// Admin (müdür/sistem yöneticisi) tüm sınıflara erişir; öğretmen yalnızca dersine girdiği sınıflara.
type Actor struct {
	UserID string
	Admin  bool
}

func (s *Service) canManage(ctx context.Context, tenantID string, actor Actor, classID string) bool {
	if actor.Admin {
		return true
	}
	return s.repo.TeacherCanManageClass(ctx, tenantID, actor.UserID, classID)
}

// ListAssignmentsForStaff öğretmene yalnızca kendi sınıflarının ödevlerini döndürür.
func (s *Service) ListAssignmentsForStaff(ctx context.Context, tenantID string, actor Actor, classID string) ([]domain.Assignment, error) {
	items, err := s.ListAssignments(ctx, tenantID, classID)
	if err != nil || actor.Admin {
		return items, err
	}
	allowed := map[string]bool{}
	out := make([]domain.Assignment, 0, len(items))
	for _, item := range items {
		// Öğretmen listesi "verdiğiniz ödevler"dir: teslim ve değerlendirme yalnızca ödevi verene
		// açık olduğundan, başka öğretmenin ödevi listede görünüp açılınca hata vermemeli.
		if item.CreatedBy != actor.UserID {
			continue
		}
		ok, seen := allowed[item.ClassID]
		if !seen {
			ok = s.repo.TeacherCanManageClass(ctx, tenantID, actor.UserID, item.ClassID)
			allowed[item.ClassID] = ok
		}
		if ok {
			out = append(out, item)
		}
	}
	return out, nil
}

func (s *Service) CanManageAssignment(ctx context.Context, tenantID string, actor Actor, assignmentID string) bool {
	item, err := s.GetAssignment(ctx, tenantID, assignmentID)
	if err != nil {
		return false
	}
	return s.canManage(ctx, tenantID, actor, item.ClassID)
}

func (s *Service) DeleteAssignment(ctx context.Context, tenantID string, actor Actor, assignmentID string) error {
	item, err := s.GetAssignment(ctx, tenantID, assignmentID)
	if err != nil {
		return err
	}
	if !actor.Admin && item.CreatedBy != actor.UserID {
		return ErrForbidden
	}
	if err := s.repo.DeleteAssignment(ctx, tenantID, item.ID); err != nil {
		return err
	}
	s.repo.RecordHomeworkAudit(ctx, tenantID, actor.UserID, "homework.assignment.delete", "assignment", item.ID)
	return nil
}

// Roster, sınıftaki her öğrenci için teslim durumunu döndürür (teslim etmeyenler dahil).
func (s *Service) Roster(ctx context.Context, tenantID string, actor Actor, assignmentID string) (domain.AssignmentRoster, error) {
	item, err := s.GetAssignment(ctx, tenantID, assignmentID)
	if err != nil {
		return domain.AssignmentRoster{}, err
	}
	if !s.canManageSubmissions(ctx, tenantID, actor, item) {
		return domain.AssignmentRoster{}, ErrForbidden
	}
	students, err := s.repo.ListClassRoster(ctx, tenantID, item.ClassID)
	if err != nil {
		return domain.AssignmentRoster{}, err
	}
	submissions, err := s.repo.ListSubmissions(ctx, tenantID, item.ID)
	if err != nil {
		return domain.AssignmentRoster{}, err
	}
	byStudent := make(map[string]domain.Submission, len(submissions))
	for _, sub := range submissions {
		byStudent[sub.StudentID] = sub
	}
	checks, err := s.repo.ListChecks(ctx, tenantID, item.ID)
	if err != nil {
		return domain.AssignmentRoster{}, err
	}
	checkByStudent := make(map[string]domain.Check, len(checks))
	for _, check := range checks {
		checkByStudent[check.StudentID] = check
	}
	roster := domain.AssignmentRoster{Assignment: item, Entries: make([]domain.RosterEntry, 0, len(students))}
	for _, student := range students {
		entry := domain.RosterEntry{StudentID: student.ID, StudentName: student.Name, StudentNumber: student.Number}
		if check, ok := checkByStudent[student.ID]; ok {
			entry.Check = &check
			roster.Summary.Checked++
			switch check.Status {
			case domain.CheckDone:
				roster.Summary.CheckedDone++
			case domain.CheckPartial:
				roster.Summary.CheckedPartial++
			case domain.CheckMissing:
				roster.Summary.CheckedMissing++
			}
		}
		if sub, ok := byStudent[student.ID]; ok {
			sub.Late = isLate(sub.SubmittedAt, item.DueDate)
			entry.Submission = &sub
		}
		entry.Status = s.statusFor(item, entry.Submission)
		switch entry.Status {
		case domain.StatusGraded:
			roster.Summary.Graded++
			roster.Summary.Submitted++
		case domain.StatusSubmitted:
			roster.Summary.Submitted++
		default:
			roster.Summary.Missing++
		}
		roster.Entries = append(roster.Entries, entry)
	}
	roster.Summary.Total = len(roster.Entries)
	return roster, nil
}

// SaveChecks, öğretmenin sınıfta yaptığı ödev kontrolünü kaydeder ve güncel listeyi döndürür.
// Durumu boş gönderilen öğrenciler atlanır; aynı öğrenci için yeni kayıt eskisinin yerine geçer.
func (s *Service) SaveChecks(ctx context.Context, tenantID string, actor Actor, assignmentID string, input domain.SaveChecksInput) (domain.AssignmentRoster, error) {
	item, err := s.GetAssignment(ctx, tenantID, assignmentID)
	if err != nil {
		return domain.AssignmentRoster{}, err
	}
	if !s.canManageSubmissions(ctx, tenantID, actor, item) {
		return domain.AssignmentRoster{}, ErrForbidden
	}
	students, err := s.repo.ListClassRoster(ctx, tenantID, item.ClassID)
	if err != nil {
		return domain.AssignmentRoster{}, err
	}
	inClass := make(map[string]bool, len(students))
	for _, student := range students {
		inClass[student.ID] = true
	}
	now := s.clock()
	checks := make([]domain.Check, 0, len(input.Checks))
	for _, row := range input.Checks {
		studentID := strings.TrimSpace(row.StudentID)
		status := strings.TrimSpace(row.Status)
		note := strings.TrimSpace(row.Note)
		if status == "" {
			continue
		}
		if status != domain.CheckDone && status != domain.CheckPartial && status != domain.CheckMissing {
			return domain.AssignmentRoster{}, ErrInvalidInput
		}
		// Yalnızca ödevin verildiği sınıftaki öğrenciler işaretlenebilir.
		if !inClass[studentID] || len(note) > 500 {
			return domain.AssignmentRoster{}, ErrInvalidInput
		}
		checks = append(checks, domain.Check{
			AssignmentID: item.ID,
			StudentID:    studentID,
			Status:       status,
			Note:         note,
			CheckedBy:    actor.UserID,
			CheckedAt:    now,
		})
	}
	if len(checks) == 0 {
		return domain.AssignmentRoster{}, ErrInvalidInput
	}
	if err := s.repo.SaveChecks(ctx, tenantID, checks); err != nil {
		return domain.AssignmentRoster{}, err
	}
	s.repo.RecordHomeworkAudit(ctx, tenantID, actor.UserID, "homework.check.save", "assignment", item.ID)
	return s.Roster(ctx, tenantID, actor, item.ID)
}

func (s *Service) GradeSubmission(ctx context.Context, tenantID string, actor Actor, submissionID string, input domain.GradeSubmissionInput) (domain.Submission, error) {
	submissionID = strings.TrimSpace(submissionID)
	input.Feedback = strings.TrimSpace(input.Feedback)
	if submissionID == "" || (input.Score == nil && input.Feedback == "") {
		return domain.Submission{}, ErrInvalidInput
	}
	if input.Score != nil && (*input.Score < 0 || *input.Score > 100) {
		return domain.Submission{}, ErrInvalidInput
	}
	if len(input.Feedback) > 2000 {
		return domain.Submission{}, ErrInvalidInput
	}
	sub, found, err := s.repo.GetSubmission(ctx, tenantID, submissionID)
	if err != nil {
		return domain.Submission{}, err
	}
	if !found {
		return domain.Submission{}, ErrNotFound
	}
	item, err := s.GetAssignment(ctx, tenantID, sub.AssignmentID)
	if err != nil {
		return domain.Submission{}, err
	}
	if !s.canManageSubmissions(ctx, tenantID, actor, item) {
		return domain.Submission{}, ErrForbidden
	}
	saved, err := s.repo.GradeSubmission(ctx, tenantID, sub.ID, input.Score, input.Feedback, actor.UserID, s.clock())
	if err != nil {
		return domain.Submission{}, err
	}
	saved.Late = isLate(saved.SubmittedAt, item.DueDate)
	s.repo.RecordHomeworkAudit(ctx, tenantID, actor.UserID, "homework.submission.grade", "submission", saved.ID)
	s.repo.NotifyHomeworkStudent(ctx, tenantID, saved.StudentID,
		"Ödev değerlendirildi: "+item.Title,
		"Öğretmen teslimi değerlendirdi. Sonucu ve geri bildirimi ödev ekranından görebilirsiniz.",
		"homework:graded:"+saved.ID)
	return saved, nil
}

// StudentAssignments, öğrencinin sınıfına verilen ödevleri kendi teslim durumuyla döndürür.
func (s *Service) StudentAssignments(ctx context.Context, tenantID, studentID string) ([]domain.StudentAssignment, error) {
	tenantID = strings.TrimSpace(tenantID)
	studentID = strings.TrimSpace(studentID)
	out := []domain.StudentAssignment{}
	if tenantID == "" || studentID == "" {
		return out, nil
	}
	classID, ok := s.repo.StudentCurrentClassID(ctx, tenantID, studentID)
	if !ok {
		return out, nil
	}
	items, err := s.repo.ListAssignments(ctx, tenantID, classID)
	if err != nil {
		return nil, err
	}
	submissions, err := s.repo.ListStudentSubmissions(ctx, tenantID, studentID)
	if err != nil {
		return nil, err
	}
	byAssignment := make(map[string]domain.Submission, len(submissions))
	for _, sub := range submissions {
		byAssignment[sub.AssignmentID] = sub
	}
	checks, err := s.repo.ListStudentChecks(ctx, tenantID, studentID)
	if err != nil {
		return nil, err
	}
	checkByAssignment := make(map[string]domain.Check, len(checks))
	for _, check := range checks {
		checkByAssignment[check.AssignmentID] = check
	}
	for _, item := range items {
		// Sınıf geneli sayılar öğrenci/veli görünümünde paylaşılmaz.
		item.SubmissionCount, item.GradedCount, item.StudentCount = 0, 0, 0
		entry := domain.StudentAssignment{Assignment: item}
		if check, ok := checkByAssignment[item.ID]; ok {
			check.CheckedBy = ""
			entry.Check = &check
		}
		if sub, ok := byAssignment[item.ID]; ok {
			sub.Late = isLate(sub.SubmittedAt, item.DueDate)
			entry.Submission = &sub
		}
		entry.Status = s.statusFor(item, entry.Submission)
		out = append(out, entry)
	}
	return out, nil
}

func (s *Service) statusFor(item domain.Assignment, sub *domain.Submission) string {
	if sub != nil {
		if sub.GradedAt != nil {
			return domain.StatusGraded
		}
		return domain.StatusSubmitted
	}
	if s.clock().Format("2006-01-02") > item.DueDate {
		return domain.StatusOverdue
	}
	return domain.StatusPending
}

// dueDateInRange son teslim tarihinin yerel bugüne göre 7 günden eski veya 1 yıldan ileri olmadığını denetler.
func dueDateInRange(dueDate, now time.Time) bool {
	local := now.Local()
	today := time.Date(local.Year(), local.Month(), local.Day(), 0, 0, 0, 0, time.UTC)
	due := time.Date(dueDate.Year(), dueDate.Month(), dueDate.Day(), 0, 0, 0, 0, time.UTC)
	return !due.Before(today.AddDate(0, 0, -maxDueDatePastDays)) && !due.After(today.AddDate(0, 0, maxDueDateFutureDays))
}

// canManageSubmissions teslim listesi, kontrol ve değerlendirme için yetkiyi denetler:
// yalnızca ödevi veren öğretmen (sınıfı hâlâ yönetiyorsa) ve yönetim erişebilir.
// Aynı sınıfa giren diğer öğretmenler başkasının ödev teslimlerini göremez.
func (s *Service) canManageSubmissions(ctx context.Context, tenantID string, actor Actor, item domain.Assignment) bool {
	if actor.Admin {
		return true
	}
	return item.CreatedBy == actor.UserID && s.repo.TeacherCanManageClass(ctx, tenantID, actor.UserID, item.ClassID)
}

func isLate(submittedAt time.Time, dueDate string) bool {
	if len(dueDate) < 10 {
		return false
	}
	return submittedAt.Format("2006-01-02") > dueDate[:10]
}

func formatDueDate(value string) string {
	parsed, err := time.Parse("2006-01-02", value)
	if err != nil {
		return value
	}
	return parsed.Format("02.01.2006")
}
