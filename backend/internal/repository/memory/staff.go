package memory

import (
	"context"
	"fmt"
	"sort"
	"strings"

	"ots/backend/internal/domain/identity"
	staffdomain "ots/backend/internal/domain/staff"
)

type staffTaskRow struct {
	tenantID string
	task     staffdomain.Task
}

func staffKey(tenantID, userID string) string { return tenantID + "|" + userID }

func (s *Store) UpsertStaffProfile(_ context.Context, tenantID, userID, tag, title string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.staffProfiles == nil {
		s.staffProfiles = map[string]staffdomain.Profile{}
	}
	s.staffProfiles[staffKey(tenantID, userID)] = staffdomain.Profile{UserID: userID, Tag: tag, Title: strings.TrimSpace(title)}
	return nil
}

func (s *Store) ListStaffProfiles(_ context.Context, tenantID string) (map[string]staffdomain.Profile, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	out := map[string]staffdomain.Profile{}
	prefix := tenantID + "|"
	for key, profile := range s.staffProfiles {
		if strings.HasPrefix(key, prefix) {
			out[profile.UserID] = profile
		}
	}
	return out, nil
}

func (s *Store) ResetStaffPassword(_ context.Context, tenantID, userID string) (string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for i := range s.users {
		user := &s.users[i]
		if user.ID != userID || user.TenantID != tenantID || user.Role != identity.RoleStaff {
			continue
		}
		tempPassword := "OtsTemp!2026"
		user.PasswordSalt = fmt.Sprintf("memory-%d", s.clock().UnixNano())
		user.PasswordHash = hashPassword(user.PasswordSalt, tempPassword)
		user.MustChangePassword = true
		return tempPassword, nil
	}
	return "", staffdomain.ErrNotFound
}

func (s *Store) ListStaffTasks(_ context.Context, tenantID, assigneeID string) ([]staffdomain.Task, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	out := make([]staffdomain.Task, 0)
	for _, row := range s.staffTasks {
		if row.tenantID != tenantID || (assigneeID != "" && row.task.AssigneeID != assigneeID) {
			continue
		}
		out = append(out, row.task)
	}
	sort.SliceStable(out, func(i, j int) bool { return out[i].CreatedAt.After(out[j].CreatedAt) })
	return out, nil
}

func (s *Store) CreateStaffTask(_ context.Context, tenantID, _ string, input staffdomain.TaskInput) (staffdomain.Task, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.staffTaskSeq++
	task := staffdomain.Task{
		ID:          fmt.Sprintf("staff-task-%d", s.staffTaskSeq),
		AssigneeID:  input.AssigneeID,
		Title:       strings.TrimSpace(input.Title),
		Description: strings.TrimSpace(input.Description),
		DueDate:     strings.TrimSpace(input.DueDate),
		Repeat:      input.Repeat,
		Status:      staffdomain.TaskTodo,
		CreatedAt:   s.clock(),
	}
	s.staffTasks = append(s.staffTasks, staffTaskRow{tenantID: tenantID, task: task})
	return task, nil
}

func (s *Store) UpdateStaffTask(_ context.Context, tenantID, taskID, onlyAssigneeID string, input staffdomain.TaskUpdate) (staffdomain.Task, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for i := range s.staffTasks {
		row := &s.staffTasks[i]
		if row.tenantID != tenantID || row.task.ID != taskID || (onlyAssigneeID != "" && row.task.AssigneeID != onlyAssigneeID) {
			continue
		}
		if input.Title != nil {
			row.task.Title = strings.TrimSpace(*input.Title)
		}
		if input.Description != nil {
			row.task.Description = strings.TrimSpace(*input.Description)
		}
		if input.DueDate != nil {
			row.task.DueDate = strings.TrimSpace(*input.DueDate)
		}
		if input.Repeat != nil {
			row.task.Repeat = *input.Repeat
		}
		if input.Status != nil && *input.Status != row.task.Status {
			row.task.Status = *input.Status
			row.task.CompletedAt = nil
			if row.task.Status == staffdomain.TaskDone {
				now := s.clock()
				row.task.CompletedAt = &now
			}
		}
		return row.task, nil
	}
	return staffdomain.Task{}, staffdomain.ErrNotFound
}

func (s *Store) DeleteStaffTask(_ context.Context, tenantID, taskID string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	for i, row := range s.staffTasks {
		if row.tenantID == tenantID && row.task.ID == taskID {
			s.staffTasks = append(s.staffTasks[:i], s.staffTasks[i+1:]...)
			return nil
		}
	}
	return staffdomain.ErrNotFound
}
