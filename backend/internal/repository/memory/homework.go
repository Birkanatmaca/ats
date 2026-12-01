package memory

import (
	"context"
	"fmt"
	"sort"
	"sync"
	"time"

	domain "ots/backend/internal/domain/homework"
)

// HomeworkStore is an in-memory implementation of homework.Repository.
type HomeworkStore struct {
	mu             sync.RWMutex
	assignments    []domain.Assignment
	submissions    []domain.Submission
	checks         []domain.Check
	studentClass   map[string]string
	teacherClasses map[string]map[string]struct{}
	clock          func() time.Time
	// source, sınıf listesi/isim ve bildirimler için ana bellek deposudur (testlerde nil olabilir).
	source *Store
	seq    int
}

func NewHomeworkStore(clock func() time.Time) *HomeworkStore {
	if clock == nil {
		clock = time.Now
	}
	return &HomeworkStore{clock: clock, studentClass: make(map[string]string), teacherClasses: make(map[string]map[string]struct{})}
}

func NewSeededHomeworkStore(source *Store, clock func() time.Time) *HomeworkStore {
	store := NewHomeworkStore(clock)
	if source == nil {
		return store
	}

	source.mu.RLock()
	studentClasses := make(map[string]string, len(source.students))
	for _, student := range source.students {
		if student.ID != "" && student.ClassID != "" {
			studentClasses[student.ID] = student.ClassID
		}
	}
	teacherClasses := make(map[string]map[string]struct{})
	collectLesson := func(teacherID, classID string) {
		if teacherID == "" || classID == "" {
			return
		}
		if teacherClasses[teacherID] == nil {
			teacherClasses[teacherID] = map[string]struct{}{}
		}
		teacherClasses[teacherID][classID] = struct{}{}
	}
	for _, lesson := range source.schedule.Lessons {
		collectLesson(lesson.TeacherID, lesson.ClassID)
	}
	for _, schedule := range source.schedules {
		for _, lesson := range schedule.Lessons {
			collectLesson(lesson.TeacherID, lesson.ClassID)
		}
	}
	source.mu.RUnlock()

	store.mu.Lock()
	store.studentClass = studentClasses
	store.teacherClasses = teacherClasses
	store.source = source
	store.seedDemoLocked()
	store.mu.Unlock()
	return store
}

func (h *HomeworkStore) BindStudentToClass(studentID, classID string) {
	h.mu.Lock()
	defer h.mu.Unlock()
	h.studentClass[studentID] = classID
}

func (h *HomeworkStore) BindTeacherToClass(teacherUserID, classID string) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.teacherClasses[teacherUserID] == nil {
		h.teacherClasses[teacherUserID] = map[string]struct{}{}
	}
	h.teacherClasses[teacherUserID][classID] = struct{}{}
}

func (h *HomeworkStore) CreateAssignment(_ context.Context, item domain.Assignment) (domain.Assignment, error) {
	h.mu.Lock()
	defer h.mu.Unlock()
	h.seq++
	item.ID = fmt.Sprintf("hw-%d", h.seq)
	h.assignments = append([]domain.Assignment{item}, h.assignments...)
	return h.decorateLocked(item), nil
}

func (h *HomeworkStore) ListAssignments(_ context.Context, tenantID, classID string) ([]domain.Assignment, error) {
	h.mu.RLock()
	defer h.mu.RUnlock()
	out := make([]domain.Assignment, 0, len(h.assignments))
	for _, a := range h.assignments {
		if a.TenantID != tenantID {
			continue
		}
		if classID != "" && a.ClassID != classID {
			continue
		}
		out = append(out, h.decorateLocked(a))
	}
	return out, nil
}

func (h *HomeworkStore) GetAssignment(_ context.Context, tenantID, assignmentID string) (domain.Assignment, bool, error) {
	h.mu.RLock()
	defer h.mu.RUnlock()
	for _, a := range h.assignments {
		if a.TenantID == tenantID && a.ID == assignmentID {
			return h.decorateLocked(a), true, nil
		}
	}
	return domain.Assignment{}, false, nil
}

func (h *HomeworkStore) SubmitAssignment(_ context.Context, sub domain.Submission) (domain.Submission, error) {
	h.mu.Lock()
	defer h.mu.Unlock()
	// upsert: aynı öğrenci+ödev için yeniden teslim, önceki değerlendirmeyi sıfırlar
	for i, s := range h.submissions {
		if s.TenantID == sub.TenantID && s.AssignmentID == sub.AssignmentID && s.StudentID == sub.StudentID {
			sub.ID = s.ID
			h.submissions[i] = sub
			return sub, nil
		}
	}
	h.seq++
	sub.ID = fmt.Sprintf("hws-%d", h.seq)
	h.submissions = append([]domain.Submission{sub}, h.submissions...)
	return sub, nil
}

func (h *HomeworkStore) CountSubmissions(_ context.Context, tenantID, assignmentID string) (int, error) {
	h.mu.RLock()
	defer h.mu.RUnlock()
	return h.countLocked(assignmentID), nil
}

// liveStudentClass, ana depo bağlıysa güncel öğrenci→sınıf eşlemesini döndürür.
func (h *HomeworkStore) liveStudentClassLocked() map[string]string {
	if h.source == nil {
		return h.studentClass
	}
	h.source.mu.RLock()
	defer h.source.mu.RUnlock()
	out := make(map[string]string, len(h.source.students))
	for _, student := range h.source.students {
		if student.ID != "" && student.ClassID != "" {
			out[student.ID] = student.ClassID
		}
	}
	return out
}

func (h *HomeworkStore) TeacherCanManageClass(_ context.Context, _, teacherUserID, classID string) bool {
	h.mu.RLock()
	defer h.mu.RUnlock()
	if len(h.teacherClasses) == 0 {
		return true
	}
	classes, ok := h.teacherClasses[teacherUserID]
	if !ok {
		return false
	}
	_, ok = classes[classID]
	return ok
}

func (h *HomeworkStore) StudentCurrentClassID(_ context.Context, _, studentID string) (string, bool) {
	h.mu.RLock()
	defer h.mu.RUnlock()
	classID, ok := h.liveStudentClassLocked()[studentID]
	return classID, ok && classID != ""
}

func (h *HomeworkStore) StudentCanAccessAssignment(_ context.Context, _, studentID, assignmentID string) bool {
	h.mu.RLock()
	defer h.mu.RUnlock()
	assignmentClassID := ""
	for _, a := range h.assignments {
		if a.ID == assignmentID {
			assignmentClassID = a.ClassID
			break
		}
	}
	if assignmentClassID == "" {
		return false
	}
	studentClassID, ok := h.liveStudentClassLocked()[studentID]
	if !ok || studentClassID == "" {
		return false
	}
	return studentClassID == assignmentClassID
}

func (h *HomeworkStore) RecordHomeworkAudit(_ context.Context, _, _, _, _, _ string) {}

func (h *HomeworkStore) countLocked(assignmentID string) int {
	n := 0
	for _, s := range h.submissions {
		if s.AssignmentID == assignmentID {
			n++
		}
	}
	return n
}

func (h *HomeworkStore) decorateLocked(a domain.Assignment) domain.Assignment {
	a.SubmissionCount = h.countLocked(a.ID)
	a.GradedCount = 0
	for _, s := range h.submissions {
		if s.AssignmentID == a.ID && s.GradedAt != nil {
			a.GradedCount++
		}
	}
	a.StudentCount = 0
	for _, classID := range h.liveStudentClassLocked() {
		if classID == a.ClassID {
			a.StudentCount++
		}
	}
	if h.source != nil {
		h.source.mu.RLock()
		if class, ok := h.source.classByIDLocked(a.ClassID); ok {
			a.ClassName = class.Name
		}
		for _, user := range h.source.users {
			if user.ID == a.CreatedBy {
				a.CreatedByName = user.FullName
				break
			}
		}
		h.source.mu.RUnlock()
	}
	return a
}

func (h *HomeworkStore) DeleteAssignment(_ context.Context, tenantID, assignmentID string) error {
	h.mu.Lock()
	defer h.mu.Unlock()
	kept := h.assignments[:0]
	for _, a := range h.assignments {
		if a.TenantID == tenantID && a.ID == assignmentID {
			continue
		}
		kept = append(kept, a)
	}
	h.assignments = kept
	subs := h.submissions[:0]
	for _, s := range h.submissions {
		if s.TenantID == tenantID && s.AssignmentID == assignmentID {
			continue
		}
		subs = append(subs, s)
	}
	h.submissions = subs
	return nil
}

func (h *HomeworkStore) ListSubmissions(_ context.Context, tenantID, assignmentID string) ([]domain.Submission, error) {
	h.mu.RLock()
	defer h.mu.RUnlock()
	out := []domain.Submission{}
	for _, s := range h.submissions {
		if s.TenantID == tenantID && s.AssignmentID == assignmentID {
			out = append(out, s)
		}
	}
	return out, nil
}

func (h *HomeworkStore) ListStudentSubmissions(_ context.Context, tenantID, studentID string) ([]domain.Submission, error) {
	h.mu.RLock()
	defer h.mu.RUnlock()
	out := []domain.Submission{}
	for _, s := range h.submissions {
		if s.TenantID == tenantID && s.StudentID == studentID {
			out = append(out, s)
		}
	}
	return out, nil
}

func (h *HomeworkStore) GetSubmission(_ context.Context, tenantID, submissionID string) (domain.Submission, bool, error) {
	h.mu.RLock()
	defer h.mu.RUnlock()
	for _, s := range h.submissions {
		if s.TenantID == tenantID && s.ID == submissionID {
			return s, true, nil
		}
	}
	return domain.Submission{}, false, nil
}

func (h *HomeworkStore) GradeSubmission(_ context.Context, tenantID, submissionID string, score *float64, feedback, gradedBy string, at time.Time) (domain.Submission, error) {
	h.mu.Lock()
	defer h.mu.Unlock()
	for i, s := range h.submissions {
		if s.TenantID != tenantID || s.ID != submissionID {
			continue
		}
		if score != nil {
			value := *score
			s.Score = &value
		} else {
			s.Score = nil
		}
		s.Feedback = feedback
		s.GradedBy = gradedBy
		gradedAt := at
		s.GradedAt = &gradedAt
		h.submissions[i] = s
		return s, nil
	}
	return domain.Submission{}, fmt.Errorf("submission not found")
}

func (h *HomeworkStore) ListClassRoster(_ context.Context, _, classID string) ([]domain.StudentRef, error) {
	h.mu.RLock()
	ids := make([]string, 0)
	for studentID, studentClassID := range h.liveStudentClassLocked() {
		if studentClassID == classID {
			ids = append(ids, studentID)
		}
	}
	source := h.source
	h.mu.RUnlock()

	out := make([]domain.StudentRef, 0, len(ids))
	if source != nil {
		source.mu.RLock()
		defer source.mu.RUnlock()
	}
	for _, id := range ids {
		ref := domain.StudentRef{ID: id, Name: id}
		if source != nil {
			student, ok := source.studentByIDLocked(id)
			if !ok || (student.Status != "" && student.Status != "active") {
				continue
			}
			ref.Name = student.FullName
			ref.Number = student.Number
		}
		out = append(out, ref)
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Name < out[j].Name })
	return out, nil
}

func (h *HomeworkStore) NotifyHomeworkClass(_ context.Context, tenantID, classID, title, body, kind string) {
	h.mu.RLock()
	source := h.source
	ids := make([]string, 0)
	for studentID, studentClassID := range h.liveStudentClassLocked() {
		if studentClassID == classID {
			ids = append(ids, studentID)
		}
	}
	h.mu.RUnlock()
	if source == nil {
		return
	}
	source.notifyStudentsAndGuardians(tenantID, ids, title, body, kind)
}

func (h *HomeworkStore) NotifyHomeworkStudent(_ context.Context, tenantID, studentID, title, body, kind string) {
	h.mu.RLock()
	source := h.source
	h.mu.RUnlock()
	if source == nil {
		return
	}
	source.notifyStudentsAndGuardians(tenantID, []string{studentID}, title, body, kind)
}

// seedDemoLocked, kalıcı olmayan demo modunda ödev ekranlarının boş açılmaması için
// 5/A sınıfına farklı durumlarda örnek ödevler ekler.
func (h *HomeworkStore) seedDemoLocked() {
	const (
		teacherID = "00000000-0000-0000-0000-000000010112"
		classID   = "class-5a"
	)
	if h.source == nil {
		return
	}
	if _, ok := h.teacherClasses[teacherID][classID]; !ok {
		return
	}
	tenantID := h.source.tenant.ID
	now := h.clock()
	day := func(offset int) string { return now.AddDate(0, 0, offset).Format("2006-01-02") }
	add := func(course, title, description string, createdOffset, dueOffset int) string {
		h.seq++
		id := fmt.Sprintf("hw-%d", h.seq)
		created := now.AddDate(0, 0, createdOffset)
		h.assignments = append([]domain.Assignment{{
			ID: id, TenantID: tenantID, ClassID: classID, Course: course, Title: title, Description: description,
			DueDate: day(dueOffset), CreatedBy: teacherID, CreatedAt: created, UpdatedAt: created,
		}}, h.assignments...)
		return id
	}
	submit := func(assignmentID, studentID, content string, daysAgo int, score *float64, feedback string) {
		h.seq++
		sub := domain.Submission{
			ID: fmt.Sprintf("hws-%d", h.seq), TenantID: tenantID, AssignmentID: assignmentID, StudentID: studentID,
			Content: content, SubmittedAt: now.AddDate(0, 0, -daysAgo),
		}
		if score != nil || feedback != "" {
			gradedAt := now.AddDate(0, 0, -daysAgo+1)
			sub.Score, sub.Feedback, sub.GradedAt, sub.GradedBy = score, feedback, &gradedAt, teacherID
		}
		h.submissions = append(h.submissions, sub)
	}
	score := func(v float64) *float64 { return &v }

	graded := add("Matematik", "Kesirlerde toplama ve çıkarma", "Ders kitabı sayfa 42-44, alıştırma 1-12. İşlem adımlarını gösterin.", -9, -4)
	submit(graded, "student-1", "Tüm alıştırmaları çözdüm, 7. soruda payda eşitlemeyi kullandım.", 5, score(92), "Çok düzenli bir çalışma, eline sağlık.")
	submit(graded, "student-2", "1-10 arası tamam, 11 ve 12'de zorlandım.", 5, score(70), "Son iki soruyu derste birlikte çözelim; payda eşitlemeyi tekrar et.")

	overdue := add("Matematik", "Ondalık gösterim çalışma kağıdı", "Dağıtılan çalışma kağıdındaki 15 soruyu çözün.", -6, -1)
	submit(overdue, "student-1", "Çalışma kağıdını tamamladım.", 2, nil, "")

	add("Matematik", "Problem çözme: yüzdeler", "Günlük hayattan 5 yüzde problemi yazın ve çözün. Çözüm yolunu açıklayın.", -1, 5)
}

func (s *HomeworkStore) SaveChecks(_ context.Context, _ string, checks []domain.Check) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, check := range checks {
		replaced := false
		for i := range s.checks {
			if s.checks[i].AssignmentID == check.AssignmentID && s.checks[i].StudentID == check.StudentID {
				s.checks[i] = check
				replaced = true
				break
			}
		}
		if !replaced {
			s.checks = append(s.checks, check)
		}
	}
	return nil
}

func (s *HomeworkStore) ListChecks(_ context.Context, _ string, assignmentID string) ([]domain.Check, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	out := []domain.Check{}
	for _, check := range s.checks {
		if check.AssignmentID == assignmentID {
			out = append(out, check)
		}
	}
	return out, nil
}

func (s *HomeworkStore) ListStudentChecks(_ context.Context, _ string, studentID string) ([]domain.Check, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	out := []domain.Check{}
	for _, check := range s.checks {
		if check.StudentID == studentID {
			out = append(out, check)
		}
	}
	return out, nil
}
