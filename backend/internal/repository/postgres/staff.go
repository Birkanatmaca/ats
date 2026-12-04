package postgres

import (
	"context"
	"database/sql"
	"errors"
	"strings"
	"time"

	staffdomain "ots/backend/internal/domain/staff"
)

func (s *Store) UpsertStaffProfile(ctx context.Context, tenantID, userID, tag, title string) error {
	_, err := s.db.ExecContext(ctx, `
INSERT INTO staff_profiles (tenant_id, user_id, tag, title)
VALUES ($1::uuid, $2::uuid, $3, $4)
ON CONFLICT (tenant_id, user_id) DO UPDATE SET tag = EXCLUDED.tag, title = EXCLUDED.title`,
		tenantID, userID, tag, strings.TrimSpace(title))
	return err
}

func (s *Store) ListStaffProfiles(ctx context.Context, tenantID string) (map[string]staffdomain.Profile, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT user_id::text, tag, title FROM staff_profiles WHERE tenant_id = $1::uuid`, tenantID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[string]staffdomain.Profile{}
	for rows.Next() {
		var profile staffdomain.Profile
		if err := rows.Scan(&profile.UserID, &profile.Tag, &profile.Title); err != nil {
			return nil, err
		}
		out[profile.UserID] = profile
	}
	return out, rows.Err()
}

// ResetStaffPassword yalnızca bu kurumdaki personel rolündeki kullanıcının şifresini sıfırlar.
func (s *Store) ResetStaffPassword(ctx context.Context, tenantID, userID string) (string, error) {
	tempPassword, err := temporaryPassword()
	if err != nil {
		return "", err
	}
	passwordHash, err := hashPassword(tempPassword)
	if err != nil {
		return "", err
	}
	res, err := s.db.ExecContext(ctx, `
UPDATE users SET password_hash = $1, must_change_password = true, sessions_valid_after = now() - interval '2 seconds', updated_at = now()
WHERE id = $2::uuid
  AND EXISTS (
    SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id
    WHERE ur.tenant_id = $3::uuid AND ur.user_id = users.id AND r.code = 'staff'
  )`, passwordHash, userID, tenantID)
	if err != nil {
		return "", err
	}
	if affected, _ := res.RowsAffected(); affected == 0 {
		return "", staffdomain.ErrNotFound
	}
	return tempPassword, nil
}

const staffTaskColumns = `id::text, assignee_id::text, title, description, COALESCE(to_char(due_date, 'YYYY-MM-DD'), ''), repeat, status, completed_at, created_at`

func scanStaffTask(scan func(dest ...any) error) (staffdomain.Task, error) {
	var task staffdomain.Task
	var completedAt sql.NullTime
	if err := scan(&task.ID, &task.AssigneeID, &task.Title, &task.Description, &task.DueDate, &task.Repeat, &task.Status, &completedAt, &task.CreatedAt); err != nil {
		return staffdomain.Task{}, err
	}
	if completedAt.Valid {
		value := completedAt.Time
		task.CompletedAt = &value
	}
	return task, nil
}

func (s *Store) ListStaffTasks(ctx context.Context, tenantID, assigneeID string) ([]staffdomain.Task, error) {
	rows, err := s.db.QueryContext(ctx, `
SELECT `+staffTaskColumns+`
FROM staff_tasks
WHERE tenant_id = $1::uuid AND ($2 = '' OR assignee_id::text = $2)
ORDER BY created_at DESC`, tenantID, assigneeID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]staffdomain.Task, 0)
	for rows.Next() {
		task, err := scanStaffTask(rows.Scan)
		if err != nil {
			return nil, err
		}
		out = append(out, task)
	}
	return out, rows.Err()
}

func (s *Store) CreateStaffTask(ctx context.Context, tenantID, createdBy string, input staffdomain.TaskInput) (staffdomain.Task, error) {
	row := s.db.QueryRowContext(ctx, `
INSERT INTO staff_tasks (tenant_id, assignee_id, title, description, due_date, repeat, created_by)
VALUES ($1::uuid, $2::uuid, $3, $4, NULLIF($5, '')::date, $6, NULLIF($7, '')::uuid)
RETURNING `+staffTaskColumns,
		tenantID, input.AssigneeID, strings.TrimSpace(input.Title), strings.TrimSpace(input.Description), strings.TrimSpace(input.DueDate), input.Repeat, createdBy)
	return scanStaffTask(row.Scan)
}

func (s *Store) UpdateStaffTask(ctx context.Context, tenantID, taskID, onlyAssigneeID string, input staffdomain.TaskUpdate) (staffdomain.Task, error) {
	current, err := scanStaffTask(s.db.QueryRowContext(ctx, `
SELECT `+staffTaskColumns+`
FROM staff_tasks
WHERE tenant_id = $1::uuid AND id::text = $2 AND ($3 = '' OR assignee_id::text = $3)`, tenantID, taskID, onlyAssigneeID).Scan)
	if errors.Is(err, sql.ErrNoRows) {
		return staffdomain.Task{}, staffdomain.ErrNotFound
	}
	if err != nil {
		return staffdomain.Task{}, err
	}
	if input.Title != nil {
		current.Title = strings.TrimSpace(*input.Title)
	}
	if input.Description != nil {
		current.Description = strings.TrimSpace(*input.Description)
	}
	if input.DueDate != nil {
		current.DueDate = strings.TrimSpace(*input.DueDate)
	}
	if input.Repeat != nil {
		current.Repeat = *input.Repeat
	}
	var completedAt *time.Time = current.CompletedAt
	if input.Status != nil && *input.Status != current.Status {
		current.Status = *input.Status
		completedAt = nil
		if current.Status == staffdomain.TaskDone {
			now := s.clock()
			completedAt = &now
		}
	}
	row := s.db.QueryRowContext(ctx, `
UPDATE staff_tasks
SET title = $3, description = $4, due_date = NULLIF($5, '')::date, repeat = $6, status = $7, completed_at = $8
WHERE tenant_id = $1::uuid AND id::text = $2
RETURNING `+staffTaskColumns,
		tenantID, taskID, current.Title, current.Description, current.DueDate, current.Repeat, current.Status, completedAt)
	return scanStaffTask(row.Scan)
}

func (s *Store) DeleteStaffTask(ctx context.Context, tenantID, taskID string) error {
	res, err := s.db.ExecContext(ctx, `DELETE FROM staff_tasks WHERE tenant_id = $1::uuid AND id::text = $2`, tenantID, taskID)
	if err != nil {
		return err
	}
	if affected, _ := res.RowsAffected(); affected == 0 {
		return staffdomain.ErrNotFound
	}
	return nil
}
