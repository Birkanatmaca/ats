package postgres

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"strings"
	"time"

	domain "ots/backend/internal/domain/homework"
)

const assignmentSelect = `
SELECT
    a.id::text, a.tenant_id::text, COALESCE(a.class_id::text,''), a.course,
    a.title, a.description, a.due_date::text, a.created_by::text,
    a.attachment_keys, a.created_at, a.updated_at,
    COUNT(s.id) AS submission_count,
    COUNT(s.id) FILTER (WHERE s.graded_at IS NOT NULL) AS graded_count,
    COALESCE(c.name, ''), COALESCE(u.full_name, ''),
    (SELECT COUNT(*)
       FROM class_students cs
       JOIN students st ON st.id = cs.student_id AND st.tenant_id = cs.tenant_id
      WHERE cs.tenant_id = a.tenant_id AND cs.class_id = a.class_id
        AND (cs.ends_on IS NULL OR cs.ends_on >= CURRENT_DATE)
        AND st.status = 'active' AND st.deleted_at IS NULL) AS student_count
FROM homework_assignments a
LEFT JOIN homework_submissions s ON s.assignment_id = a.id AND s.tenant_id = a.tenant_id
LEFT JOIN classes c ON c.id = a.class_id AND c.tenant_id = a.tenant_id
LEFT JOIN users u ON u.id = a.created_by`

func (s *Store) CreateAssignment(ctx context.Context, item domain.Assignment) (domain.Assignment, error) {
	attachmentsJSON, _ := json.Marshal(item.AttachmentKeys)
	var newID string
	err := s.db.QueryRowContext(ctx, `
INSERT INTO homework_assignments (
    id, tenant_id, class_id, course, title, description, due_date,
    created_by, attachment_keys, created_at, updated_at
) VALUES (
    gen_random_uuid(), $1::uuid, NULLIF($2, '')::uuid, $3, $4, $5, $6::date,
    $7::uuid, $8::jsonb, $9, $9
)
RETURNING id::text`,
		item.TenantID,
		item.ClassID,
		item.Course,
		item.Title,
		item.Description,
		item.DueDate,
		item.CreatedBy,
		string(attachmentsJSON),
		item.CreatedAt,
	).Scan(&newID)
	if err != nil {
		return domain.Assignment{}, err
	}
	saved, found, err := s.GetAssignment(ctx, item.TenantID, newID)
	if err != nil || !found {
		item.ID = newID
		return item, nil
	}
	return saved, nil
}

func (s *Store) ListAssignments(ctx context.Context, tenantID, classID string) ([]domain.Assignment, error) {
	query := assignmentSelect + `
WHERE a.tenant_id = $1`

	args := []any{tenantID}
	if classID != "" {
		query += ` AND a.class_id = $2::uuid`
		args = append(args, classID)
	}
	query += ` GROUP BY a.id, c.name, u.full_name ORDER BY a.due_date DESC, a.created_at DESC`

	rows, err := s.db.QueryContext(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var out []domain.Assignment
	for rows.Next() {
		item, err := scanAssignmentRow(rows)
		if err != nil {
			continue
		}
		out = append(out, item)
	}
	if out == nil {
		out = []domain.Assignment{}
	}
	return out, rows.Err()
}

func (s *Store) GetAssignment(ctx context.Context, tenantID, assignmentID string) (domain.Assignment, bool, error) {
	if !isUUID(assignmentID) {
		return domain.Assignment{}, false, nil
	}
	row := s.db.QueryRowContext(ctx, assignmentSelect+`
WHERE a.tenant_id = $1 AND a.id = $2::uuid
GROUP BY a.id, c.name, u.full_name`, tenantID, assignmentID)

	item, err := scanAssignmentRow(row)
	if err == sql.ErrNoRows {
		return domain.Assignment{}, false, nil
	}
	if err != nil {
		return domain.Assignment{}, false, err
	}
	return item, true, nil
}

func (s *Store) SubmitAssignment(ctx context.Context, sub domain.Submission) (domain.Submission, error) {
	var newID string
	err := s.db.QueryRowContext(ctx, `
INSERT INTO homework_submissions (
    id, tenant_id, assignment_id, student_id, content, file_key, submitted_at, updated_at
) VALUES (
    gen_random_uuid(), $1::uuid, $2::uuid, $3::uuid, $4, $5, $6, $6
)
ON CONFLICT (tenant_id, assignment_id, student_id)
DO UPDATE SET
    content      = EXCLUDED.content,
    file_key     = EXCLUDED.file_key,
    submitted_at = EXCLUDED.submitted_at,
    score        = NULL,
    feedback     = '',
    graded_at    = NULL,
    graded_by    = NULL,
    updated_at   = now()
WHERE homework_submissions.graded_at IS NULL
RETURNING id::text`,
		sub.TenantID,
		sub.AssignmentID,
		sub.StudentID,
		sub.Content,
		sub.FileKey,
		sub.SubmittedAt,
	).Scan(&newID)
	if errors.Is(err, sql.ErrNoRows) {
		// Öğretmen notladıktan sonra yeniden teslim, notu ve geri bildirimi silemez.
		return domain.Submission{}, domain.ErrSubmissionGraded
	}
	if err != nil {
		return domain.Submission{}, err
	}
	sub.ID = newID
	return sub, nil
}

func (s *Store) CountSubmissions(ctx context.Context, tenantID, assignmentID string) (int, error) {
	var count int
	err := s.db.QueryRowContext(ctx, `
SELECT COUNT(*) FROM homework_submissions
WHERE tenant_id = $1 AND assignment_id = $2::uuid`, tenantID, assignmentID).Scan(&count)
	return count, err
}

func (s *Store) TeacherCanManageClass(ctx context.Context, tenantID, teacherUserID, classID string) bool {
	var exists bool
	err := s.db.QueryRowContext(ctx, `
SELECT EXISTS (
  SELECT 1
  FROM schedule_lessons sl
  JOIN schedules sch ON sch.id = sl.schedule_id AND sch.tenant_id = sl.tenant_id
  JOIN teachers t ON t.id = sl.teacher_id AND t.tenant_id = sl.tenant_id
  WHERE sl.tenant_id = $1
    AND t.user_id = $2
    AND sch.status = 'published'
    AND sl.class_id = NULLIF($3, '')::uuid
)`, tenantID, teacherUserID, classID).Scan(&exists)
	return err == nil && exists
}

func (s *Store) StudentCurrentClassID(ctx context.Context, tenantID, studentID string) (string, bool) {
	var classID string
	err := s.db.QueryRowContext(ctx, `
SELECT cs.class_id::text
FROM class_students cs
WHERE cs.tenant_id = $1::uuid
  AND cs.student_id = $2::uuid
  AND (cs.ends_on IS NULL OR cs.ends_on >= CURRENT_DATE)
ORDER BY cs.starts_on DESC NULLS LAST
LIMIT 1`, tenantID, studentID).Scan(&classID)
	if err == sql.ErrNoRows {
		return "", false
	}
	if err != nil {
		return "", false
	}
	return classID, true
}

func (s *Store) StudentCanAccessAssignment(ctx context.Context, tenantID, studentID, assignmentID string) bool {
	var exists bool
	err := s.db.QueryRowContext(ctx, `
SELECT EXISTS (
  SELECT 1
  FROM homework_assignments a
  JOIN class_students cs
    ON cs.tenant_id = a.tenant_id
   AND cs.class_id = a.class_id
   AND cs.student_id = $2::uuid
   AND (cs.ends_on IS NULL OR cs.ends_on >= CURRENT_DATE)
  WHERE a.tenant_id = $1::uuid
    AND a.id = $3::uuid
)`, tenantID, studentID, assignmentID).Scan(&exists)
	return err == nil && exists
}

type assignmentScanner interface {
	Scan(dest ...any) error
}

func scanAssignmentRow(row assignmentScanner) (domain.Assignment, error) {
	var item domain.Assignment
	var attachmentsRaw string
	if err := row.Scan(
		&item.ID,
		&item.TenantID,
		&item.ClassID,
		&item.Course,
		&item.Title,
		&item.Description,
		&item.DueDate,
		&item.CreatedBy,
		&attachmentsRaw,
		&item.CreatedAt,
		&item.UpdatedAt,
		&item.SubmissionCount,
		&item.GradedCount,
		&item.ClassName,
		&item.CreatedByName,
		&item.StudentCount,
	); err != nil {
		return domain.Assignment{}, err
	}
	if err := json.Unmarshal([]byte(attachmentsRaw), &item.AttachmentKeys); err != nil {
		item.AttachmentKeys = []string{}
	}
	if item.AttachmentKeys == nil {
		item.AttachmentKeys = []string{}
	}
	return item, nil
}

// RecordHomeworkAudit satisfies the homework.Repository interface.
func (s *Store) RecordHomeworkAudit(ctx context.Context, tenantID, actorID, action, resourceType, resourceID string) {
	s.RecordOperationalAudit(ctx, tenantID, actorID, action, resourceType, strings.TrimSpace(resourceID), "{}")
}

func (s *Store) DeleteAssignment(ctx context.Context, tenantID, assignmentID string) error {
	if !isUUID(assignmentID) {
		return nil
	}
	_, err := s.db.ExecContext(ctx, `
DELETE FROM homework_assignments WHERE tenant_id = $1::uuid AND id = $2::uuid`, tenantID, assignmentID)
	return err
}

const submissionSelect = `
SELECT id::text, tenant_id::text, assignment_id::text, student_id::text, content, file_key,
       submitted_at, feedback, score::float8, graded_at, COALESCE(graded_by::text, '')
FROM homework_submissions`

func scanSubmissionRow(row assignmentScanner) (domain.Submission, error) {
	var item domain.Submission
	var score sql.NullFloat64
	var gradedAt sql.NullTime
	if err := row.Scan(&item.ID, &item.TenantID, &item.AssignmentID, &item.StudentID, &item.Content, &item.FileKey,
		&item.SubmittedAt, &item.Feedback, &score, &gradedAt, &item.GradedBy); err != nil {
		return domain.Submission{}, err
	}
	if score.Valid {
		value := score.Float64
		item.Score = &value
	}
	if gradedAt.Valid {
		value := gradedAt.Time
		item.GradedAt = &value
	}
	return item, nil
}

func (s *Store) listSubmissions(ctx context.Context, where string, args ...any) ([]domain.Submission, error) {
	rows, err := s.db.QueryContext(ctx, submissionSelect+where, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []domain.Submission{}
	for rows.Next() {
		item, err := scanSubmissionRow(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, item)
	}
	return out, rows.Err()
}

func (s *Store) ListSubmissions(ctx context.Context, tenantID, assignmentID string) ([]domain.Submission, error) {
	return s.listSubmissions(ctx, `
WHERE tenant_id = $1::uuid AND assignment_id = $2::uuid
ORDER BY submitted_at DESC`, tenantID, assignmentID)
}

func (s *Store) ListStudentSubmissions(ctx context.Context, tenantID, studentID string) ([]domain.Submission, error) {
	return s.listSubmissions(ctx, `
WHERE tenant_id = $1::uuid AND student_id = $2::uuid
ORDER BY submitted_at DESC`, tenantID, studentID)
}

func (s *Store) GetSubmission(ctx context.Context, tenantID, submissionID string) (domain.Submission, bool, error) {
	if !isUUID(submissionID) {
		return domain.Submission{}, false, nil
	}
	item, err := scanSubmissionRow(s.db.QueryRowContext(ctx, submissionSelect+`
WHERE tenant_id = $1::uuid AND id = $2::uuid`, tenantID, submissionID))
	if err == sql.ErrNoRows {
		return domain.Submission{}, false, nil
	}
	if err != nil {
		return domain.Submission{}, false, err
	}
	return item, true, nil
}

func (s *Store) GradeSubmission(ctx context.Context, tenantID, submissionID string, score *float64, feedback, gradedBy string, at time.Time) (domain.Submission, error) {
	var scoreArg any
	if score != nil {
		scoreArg = *score
	}
	_, err := s.db.ExecContext(ctx, `
UPDATE homework_submissions
SET score = $3, feedback = $4, graded_by = $5::uuid, graded_at = $6, updated_at = now()
WHERE tenant_id = $1::uuid AND id = $2::uuid`, tenantID, submissionID, scoreArg, feedback, gradedBy, at)
	if err != nil {
		return domain.Submission{}, err
	}
	item, found, err := s.GetSubmission(ctx, tenantID, submissionID)
	if err != nil {
		return domain.Submission{}, err
	}
	if !found {
		return domain.Submission{}, sql.ErrNoRows
	}
	return item, nil
}

func (s *Store) ListClassRoster(ctx context.Context, tenantID, classID string) ([]domain.StudentRef, error) {
	out := []domain.StudentRef{}
	if !isUUID(classID) {
		return out, nil
	}
	rows, err := s.db.QueryContext(ctx, `
SELECT st.id::text, st.full_name, st.student_number
FROM class_students cs
JOIN students st ON st.id = cs.student_id AND st.tenant_id = cs.tenant_id
WHERE cs.tenant_id = $1::uuid AND cs.class_id = $2::uuid
  AND (cs.ends_on IS NULL OR cs.ends_on >= CURRENT_DATE)
  AND st.status = 'active' AND st.deleted_at IS NULL
ORDER BY st.full_name`, tenantID, classID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var item domain.StudentRef
		if err := rows.Scan(&item.ID, &item.Name, &item.Number); err != nil {
			return nil, err
		}
		out = append(out, item)
	}
	return out, rows.Err()
}

// homeworkRecipientsQuery: öğrencinin kendi hesabı + velilerinin hesapları.
const homeworkRecipientsQuery = `
SELECT DISTINCT recipient FROM (
	SELECT st.user_id::text AS recipient
	FROM students st
	WHERE st.tenant_id = $1::uuid AND st.user_id IS NOT NULL AND st.id = ANY($2::uuid[])
	UNION
	SELECT g.user_id::text
	FROM student_guardians sg
	JOIN guardians g ON g.id = sg.guardian_id AND g.tenant_id = sg.tenant_id
	WHERE sg.tenant_id = $1::uuid AND g.user_id IS NOT NULL AND sg.student_id = ANY($2::uuid[])
) recipients`

func (s *Store) notifyHomework(ctx context.Context, tenantID string, studentIDs []string, title, body, kind string) {
	if len(studentIDs) == 0 {
		return
	}
	rows, err := s.db.QueryContext(ctx, homeworkRecipientsQuery, tenantID, "{"+strings.Join(studentIDs, ",")+"}")
	if err != nil {
		return
	}
	defer rows.Close()
	_, _ = s.insertLifeNotificationsFromRows(ctx, rows, tenantID, title, body, kind)
}

func (s *Store) NotifyHomeworkClass(ctx context.Context, tenantID, classID, title, body, kind string) {
	roster, err := s.ListClassRoster(ctx, tenantID, classID)
	if err != nil {
		return
	}
	ids := make([]string, 0, len(roster))
	for _, student := range roster {
		ids = append(ids, student.ID)
	}
	s.notifyHomework(ctx, tenantID, ids, title, body, kind)
}

func (s *Store) NotifyHomeworkStudent(ctx context.Context, tenantID, studentID, title, body, kind string) {
	if !isUUID(studentID) {
		return
	}
	s.notifyHomework(ctx, tenantID, []string{studentID}, title, body, kind)
}

// isUUID, istemciden gelen kimliklerin ::uuid dönüşümünde 500 üretmemesi için ön kontrol yapar.
func isUUID(value string) bool {
	if len(value) != 36 {
		return false
	}
	for i, r := range value {
		switch i {
		case 8, 13, 18, 23:
			if r != '-' {
				return false
			}
		default:
			if !((r >= '0' && r <= '9') || (r >= 'a' && r <= 'f') || (r >= 'A' && r <= 'F')) {
				return false
			}
		}
	}
	return true
}

// SaveChecks öğretmenin ödev kontrolünü yazar; aynı öğrenci için kayıt varsa günceller.
func (s *Store) SaveChecks(ctx context.Context, tenantID string, checks []domain.Check) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()
	for _, check := range checks {
		if !isUUID(check.AssignmentID) || !isUUID(check.StudentID) {
			continue
		}
		var checkedBy any
		if isUUID(check.CheckedBy) {
			checkedBy = check.CheckedBy
		}
		if _, err := tx.ExecContext(ctx, `
INSERT INTO homework_checks (tenant_id, assignment_id, student_id, status, note, checked_by, checked_at)
VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6::uuid, $7)
ON CONFLICT (tenant_id, assignment_id, student_id)
DO UPDATE SET status = EXCLUDED.status, note = EXCLUDED.note, checked_by = EXCLUDED.checked_by, checked_at = EXCLUDED.checked_at`,
			tenantID, check.AssignmentID, check.StudentID, check.Status, check.Note, checkedBy, check.CheckedAt); err != nil {
			return err
		}
	}
	return tx.Commit()
}

func (s *Store) listChecks(ctx context.Context, where string, args ...any) ([]domain.Check, error) {
	rows, err := s.db.QueryContext(ctx, `
SELECT assignment_id::text, student_id::text, status, note, COALESCE(checked_by::text, ''), checked_at
FROM homework_checks
`+where, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []domain.Check{}
	for rows.Next() {
		var item domain.Check
		if err := rows.Scan(&item.AssignmentID, &item.StudentID, &item.Status, &item.Note, &item.CheckedBy, &item.CheckedAt); err != nil {
			return nil, err
		}
		out = append(out, item)
	}
	return out, rows.Err()
}

func (s *Store) ListChecks(ctx context.Context, tenantID, assignmentID string) ([]domain.Check, error) {
	if !isUUID(assignmentID) {
		return []domain.Check{}, nil
	}
	return s.listChecks(ctx, `WHERE tenant_id = $1::uuid AND assignment_id = $2::uuid`, tenantID, assignmentID)
}

func (s *Store) ListStudentChecks(ctx context.Context, tenantID, studentID string) ([]domain.Check, error) {
	if !isUUID(studentID) {
		return []domain.Check{}, nil
	}
	return s.listChecks(ctx, `WHERE tenant_id = $1::uuid AND student_id = $2::uuid`, tenantID, studentID)
}
