package memory

import (
	"context"
	"fmt"
	"sort"
	"strings"

	studentapp "ots/backend/internal/app/student"
	guardiandomain "ots/backend/internal/domain/guardian"
	"ots/backend/internal/domain/identity"
	"ots/backend/internal/domain/scheduling"
	studentdomain "ots/backend/internal/domain/student"
	superadmindomain "ots/backend/internal/domain/superadmin"
)

const (
	demoStudentUserID = "00000000-0000-0000-0000-000000010115"
	demoStudentID     = "student-2"
)

func (s *Store) studentIDForUserLocked(tenantID, userID string) (string, bool) {
	if tenantID != s.tenant.ID {
		return "", false
	}
	studentID, ok := s.studentAccounts[userID]
	return studentID, ok && studentID != ""
}

func (s *Store) StudentProfileForUser(_ context.Context, tenantID, userID string) (studentdomain.Profile, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	studentID, ok := s.studentIDForUserLocked(tenantID, userID)
	if !ok {
		return studentdomain.Profile{}, false
	}
	student, ok := s.studentByIDLocked(studentID)
	if !ok || (student.Status != "" && student.Status != "active") {
		return studentdomain.Profile{}, false
	}
	profile := studentdomain.Profile{
		StudentID:    student.ID,
		FullName:     student.FullName,
		ClassID:      student.ClassID,
		SchoolNumber: student.Number,
	}
	if class, found := s.classByIDLocked(student.ClassID); found {
		profile.ClassName = class.Name
	}
	return profile, true
}

func (s *Store) StudentScheduleByID(_ context.Context, tenantID, studentID string) (guardiandomain.StudentSchedule, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	if tenantID != s.tenant.ID {
		return guardiandomain.StudentSchedule{}, false
	}
	return s.studentScheduleLocked(studentID)
}

func (s *Store) studentScheduleLocked(studentID string) (guardiandomain.StudentSchedule, bool) {
	student, ok := s.studentByIDLocked(studentID)
	if !ok {
		return guardiandomain.StudentSchedule{}, false
	}
	lessons := make([]scheduling.Lesson, 0)
	for _, lesson := range s.schedule.Lessons {
		if lesson.ClassID == student.ClassID {
			lessons = append(lessons, lesson)
		}
	}
	return guardiandomain.StudentSchedule{StudentID: studentID, Lessons: lessons}, true
}

func (s *Store) StudentAttendanceByID(_ context.Context, tenantID, studentID string) (guardiandomain.StudentAttendance, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	if tenantID != s.tenant.ID {
		return guardiandomain.StudentAttendance{}, false
	}
	if _, ok := s.studentByIDLocked(studentID); !ok {
		return guardiandomain.StudentAttendance{}, false
	}
	return s.studentAttendanceLocked(studentID), true
}

func (s *Store) studentAttendanceLocked(studentID string) guardiandomain.StudentAttendance {
	records := make([]guardiandomain.AttendanceRecord, 0)
	for _, session := range s.sessions {
		if session.FinalizedAt == nil {
			continue
		}
		lesson, hasLesson := s.lessonByID(session.LessonID)
		for _, record := range session.Records {
			if record.StudentID != studentID {
				continue
			}
			item := guardiandomain.AttendanceRecord{
				ID:     fmt.Sprintf("%s-%s", session.ID, record.StudentID),
				Date:   session.StartedAt.Format("2006-01-02"),
				Lesson: session.SubjectName,
				Status: record.Status,
				Note:   record.Note,
			}
			if hasLesson {
				item.StartTime = lesson.StartTime
				item.EndTime = lesson.EndTime
				item.DayOfWeek = lesson.DayOfWeek
			}
			records = append(records, item)
		}
	}
	sort.Slice(records, func(i, j int) bool { return records[i].Date > records[j].Date })
	return guardiandomain.StudentAttendance{StudentID: studentID, Records: records}
}

func (s *Store) ListStudentAccounts(_ context.Context, tenantID string) ([]studentdomain.Account, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	out := make([]studentdomain.Account, 0, len(s.studentAccounts))
	if tenantID != s.tenant.ID {
		return out, nil
	}
	for userID, studentID := range s.studentAccounts {
		for _, user := range s.users {
			if user.ID == userID && user.TenantID == tenantID {
				out = append(out, studentdomain.Account{StudentID: studentID, UserID: userID, Email: user.Email, Status: userStatus(user)})
				break
			}
		}
	}
	sort.Slice(out, func(i, j int) bool { return out[i].StudentID < out[j].StudentID })
	return out, nil
}

func (s *Store) ProvisionStudentAccount(ctx context.Context, tenantID, studentID, email string) (studentdomain.ProvisionAccountResult, error) {
	s.mu.Lock()
	if tenantID != s.tenant.ID {
		s.mu.Unlock()
		return studentdomain.ProvisionAccountResult{}, studentapp.ErrStudentNotFound
	}
	student, ok := s.studentByIDLocked(studentID)
	if !ok {
		s.mu.Unlock()
		return studentdomain.ProvisionAccountResult{}, studentapp.ErrStudentNotFound
	}
	for _, linked := range s.studentAccounts {
		if linked == studentID {
			s.mu.Unlock()
			return studentdomain.ProvisionAccountResult{}, studentapp.ErrAccountExists
		}
	}
	for _, user := range s.users {
		if strings.EqualFold(user.Email, email) {
			s.mu.Unlock()
			return studentdomain.ProvisionAccountResult{}, studentapp.ErrDuplicateEmail
		}
	}
	s.mu.Unlock()

	cred, err := s.CreateInstitutionUser(ctx, identity.Principal{TenantID: tenantID}, tenantID, superadmindomain.CreateInstitutionUserInput{
		Email:    email,
		FullName: student.FullName,
		Role:     string(identity.RoleStudent),
	})
	if err != nil {
		return studentdomain.ProvisionAccountResult{}, err
	}
	if cred.User.ID == "" {
		return studentdomain.ProvisionAccountResult{}, studentapp.ErrStudentNotFound
	}

	s.mu.Lock()
	defer s.mu.Unlock()
	if s.studentAccounts == nil {
		s.studentAccounts = map[string]string{}
	}
	s.studentAccounts[cred.User.ID] = studentID
	return studentdomain.ProvisionAccountResult{
		StudentID:         studentID,
		UserID:            cred.User.ID,
		Email:             email,
		TemporaryPassword: cred.TemporaryPassword,
	}, nil
}

// notifyStudentsAndGuardians, verilen öğrencilerin kendi hesaplarına ve velilerine uygulama içi bildirim yazar.
// Aynı (kullanıcı, kind) çifti için ikinci kez bildirim üretmez.
func (s *Store) notifyStudentsAndGuardians(tenantID string, studentIDs []string, title, body, kind string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if tenantID != s.tenant.ID {
		return
	}
	wanted := make(map[string]struct{}, len(studentIDs))
	for _, id := range studentIDs {
		wanted[id] = struct{}{}
	}
	userIDs := map[string]struct{}{}
	for userID, studentID := range s.studentAccounts {
		if _, ok := wanted[studentID]; ok {
			userIDs[userID] = struct{}{}
		}
	}
	for _, link := range s.studentGuardians {
		if _, ok := wanted[link.StudentID]; ok {
			userIDs[link.GuardianUserID] = struct{}{}
		}
	}
	s.insertLifeNotificationsLocked(tenantID, userIDs, title, body, kind)
}
