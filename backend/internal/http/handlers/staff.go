package handlers

import (
	"context"
	"errors"
	"net/http"
	"sort"
	"strings"

	superadminapp "ots/backend/internal/app/superadmin"
	"ots/backend/internal/domain/identity"
	schooldomain "ots/backend/internal/domain/school"
	staffdomain "ots/backend/internal/domain/staff"
	superadmindomain "ots/backend/internal/domain/superadmin"
	"ots/backend/internal/platform/httpx"
)

// StaffStore personelin görev alanı bilgisini ve görevlerini saklar.
// Hesabın kendisi (e-posta, ad, durum) kurum kullanıcıları altında durur.
type StaffStore interface {
	UpsertStaffProfile(ctx context.Context, tenantID, userID, tag, title string) error
	ListStaffProfiles(ctx context.Context, tenantID string) (map[string]staffdomain.Profile, error)
	ResetStaffPassword(ctx context.Context, tenantID, userID string) (string, error)
	ListStaffTasks(ctx context.Context, tenantID, assigneeID string) ([]staffdomain.Task, error)
	CreateStaffTask(ctx context.Context, tenantID, createdBy string, input staffdomain.TaskInput) (staffdomain.Task, error)
	// UpdateStaffTask: onlyAssigneeID doluysa görev yalnızca o kişiye aitse güncellenir.
	UpdateStaffTask(ctx context.Context, tenantID, taskID, onlyAssigneeID string, input staffdomain.TaskUpdate) (staffdomain.Task, error)
	DeleteStaffTask(ctx context.Context, tenantID, taskID string) error
}

func (h *Handler) registerStaffRoutes(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/v1/principal/staff", h.listStaff)
	mux.HandleFunc("POST /api/v1/principal/staff", h.createStaff)
	mux.HandleFunc("PATCH /api/v1/principal/staff/{id}", h.updateStaff)
	mux.HandleFunc("POST /api/v1/principal/staff/{id}/reset-password", h.resetStaffPassword)
	mux.HandleFunc("GET /api/v1/principal/staff-tasks", h.listStaffTasks)
	mux.HandleFunc("POST /api/v1/principal/staff-tasks", h.createStaffTask)
	mux.HandleFunc("PATCH /api/v1/principal/staff-tasks/{id}", h.updateStaffTask)
	mux.HandleFunc("DELETE /api/v1/principal/staff-tasks/{id}", h.deleteStaffTask)
	// Personelin kendi ekranı.
	mux.HandleFunc("GET /api/v1/staff/me", h.staffMe)
	mux.HandleFunc("GET /api/v1/staff/tasks", h.myStaffTasks)
	mux.HandleFunc("PATCH /api/v1/staff/tasks/{id}", h.setMyStaffTaskStatus)
}

// requireStaffManager personeli yalnızca gerçek müdür ve sistem yöneticisi yönetir;
// devredilmiş yetkiyle çalışan öğretmen ya da personel yönetemez.
func (h *Handler) requireStaffManager(w http.ResponseWriter, r *http.Request) (identity.Principal, bool) {
	principal, ok := requireDelegator(w, r)
	if !ok {
		return identity.Principal{}, false
	}
	if h.staff == nil {
		httpx.WriteError(w, http.StatusServiceUnavailable, "STAFF_UNAVAILABLE", "Personel yönetimi şu an kullanılamıyor.", nil)
		return identity.Principal{}, false
	}
	return principal, true
}

func staffStatus(user superadmindomain.UserAccount) string {
	if user.Status == "passive" {
		return "passive"
	}
	return "active"
}

// staffMembers kurumdaki personel hesaplarını profil ve görev sayılarıyla birleştirir.
func (h *Handler) staffMembers(ctx context.Context, tenantID string) ([]staffdomain.Member, error) {
	users, err := h.superAdmin.InstitutionUsers(ctx, tenantID)
	if err != nil {
		return nil, err
	}
	profiles, err := h.staff.ListStaffProfiles(ctx, tenantID)
	if err != nil {
		return nil, err
	}
	tasks, err := h.staff.ListStaffTasks(ctx, tenantID, "")
	if err != nil {
		return nil, err
	}
	open, done := map[string]int{}, map[string]int{}
	for _, task := range tasks {
		if task.Status == staffdomain.TaskDone {
			done[task.AssigneeID]++
		} else {
			open[task.AssigneeID]++
		}
	}
	members := make([]staffdomain.Member, 0)
	for _, user := range users {
		if user.Role != string(identity.RoleStaff) {
			continue
		}
		profile := profiles[user.ID]
		tag := profile.Tag
		if tag == "" {
			tag = "other"
		}
		members = append(members, staffdomain.Member{
			UserID:             user.ID,
			FullName:           user.FullName,
			Email:              user.Email,
			Phone:              user.Phone,
			Status:             staffStatus(user),
			MustChangePassword: user.MustChangePassword,
			Tag:                tag,
			Title:              profile.Title,
			OpenTasks:          open[user.ID],
			DoneTasks:          done[user.ID],
			CreatedAt:          user.CreatedAt,
		})
	}
	sort.SliceStable(members, func(i, j int) bool { return members[i].FullName < members[j].FullName })
	return members, nil
}

func findStaff(members []staffdomain.Member, userID string) (staffdomain.Member, bool) {
	for _, member := range members {
		if member.UserID == userID {
			return member, true
		}
	}
	return staffdomain.Member{}, false
}

func (h *Handler) listStaff(w http.ResponseWriter, r *http.Request) {
	principal, ok := h.requireStaffManager(w, r)
	if !ok {
		return
	}
	members, err := h.staffMembers(r.Context(), principal.TenantID)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "STAFF_LIST_FAILED", "Personel listesi alınamadı.", nil)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, members, nil)
}

func (h *Handler) createStaff(w http.ResponseWriter, r *http.Request) {
	principal, ok := h.requireStaffManager(w, r)
	if !ok {
		return
	}
	var input staffdomain.CreateInput
	if err := httpx.DecodeJSON(r, &input); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "VALIDATION_ERROR", "Personel bilgileri okunamadı.", nil)
		return
	}
	email := strings.ToLower(strings.TrimSpace(input.Email))
	fullName := schooldomain.JoinFullName(input.FirstName, input.LastName)
	tag := staffdomain.NormalizeTag(input.Tag)
	if email == "" || !strings.Contains(email, "@") || fullName == "" || tag == "" {
		httpx.WriteError(w, http.StatusBadRequest, "VALIDATION_ERROR", "Geçerli ad, soyad, e-posta ve görev alanı gönderilmelidir.", nil)
		return
	}
	// E-posta kurumda zaten kullanılıyorsa ikinci hesap açılmaz (bellek içi depo bunu kendisi denetlemez).
	if existing, err := h.superAdmin.InstitutionUsers(r.Context(), principal.TenantID); err == nil {
		for _, user := range existing {
			if strings.EqualFold(strings.TrimSpace(user.Email), email) {
				httpx.WriteError(w, http.StatusConflict, "EMAIL_ALREADY_EXISTS", "Bu e-posta adresi zaten kayıtlı.", nil)
				return
			}
		}
	}
	cred, err := h.superAdmin.CreateInstitutionUser(r.Context(), principal, principal.TenantID, superadmindomain.CreateInstitutionUserInput{
		Email:    email,
		FullName: fullName,
		Role:     string(identity.RoleStaff),
	})
	if errors.Is(err, superadmindomain.ErrUserAlreadyExists) {
		httpx.WriteError(w, http.StatusConflict, "EMAIL_ALREADY_EXISTS", "Bu e-posta adresi zaten kayıtlı.", nil)
		return
	}
	if err != nil || cred.User.ID == "" {
		httpx.WriteError(w, http.StatusInternalServerError, "STAFF_CREATE_FAILED", "Personel hesabı oluşturulamadı.", nil)
		return
	}
	if err := h.staff.UpsertStaffProfile(r.Context(), principal.TenantID, cred.User.ID, tag, input.Title); err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "STAFF_CREATE_FAILED", "Personel görev alanı kaydedilemedi.", nil)
		return
	}
	if phone := strings.TrimSpace(input.Phone); phone != "" {
		// Telefon kaydedilemezse hesap yine de açılmıştır; müdür sonradan düzenleyebilir.
		_, _, _ = h.superAdmin.UpdateUser(r.Context(), principal, cred.User.ID, superadmindomain.UpdateUserInput{
			TenantID: principal.TenantID,
			Email:    email,
			FullName: fullName,
			Phone:    phone,
			Role:     string(identity.RoleStaff),
			Status:   "active",
		})
		cred.User.Phone = phone
	}
	httpx.WriteJSON(w, http.StatusCreated, staffdomain.Created{
		Member: staffdomain.Member{
			UserID:             cred.User.ID,
			FullName:           fullName,
			Email:              email,
			Phone:              cred.User.Phone,
			Status:             "active",
			MustChangePassword: true,
			Tag:                tag,
			Title:              strings.TrimSpace(input.Title),
			CreatedAt:          cred.User.CreatedAt,
		},
		TemporaryPassword: cred.TemporaryPassword,
	}, nil)
}

func (h *Handler) updateStaff(w http.ResponseWriter, r *http.Request) {
	principal, ok := h.requireStaffManager(w, r)
	if !ok {
		return
	}
	var input staffdomain.UpdateInput
	if err := httpx.DecodeJSON(r, &input); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "VALIDATION_ERROR", "Personel güncellemesi okunamadı.", nil)
		return
	}
	userID := strings.TrimSpace(r.PathValue("id"))
	members, err := h.staffMembers(r.Context(), principal.TenantID)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "STAFF_UPDATE_FAILED", "Personel okunamadı.", nil)
		return
	}
	member, found := findStaff(members, userID)
	if !found {
		httpx.WriteError(w, http.StatusNotFound, "STAFF_NOT_FOUND", "Personel bulunamadı.", nil)
		return
	}

	if input.Tag != nil || input.Title != nil {
		tag, title := member.Tag, member.Title
		if input.Tag != nil {
			if tag = staffdomain.NormalizeTag(*input.Tag); tag == "" {
				httpx.WriteError(w, http.StatusBadRequest, "VALIDATION_ERROR", "Bilinmeyen görev alanı.", nil)
				return
			}
		}
		if input.Title != nil {
			title = strings.TrimSpace(*input.Title)
		}
		if err := h.staff.UpsertStaffProfile(r.Context(), principal.TenantID, userID, tag, title); err != nil {
			httpx.WriteError(w, http.StatusInternalServerError, "STAFF_UPDATE_FAILED", "Görev alanı kaydedilemedi.", nil)
			return
		}
	}

	if input.FullName != nil || input.Phone != nil || input.Status != nil {
		fullName, phone, status := member.FullName, member.Phone, member.Status
		if input.FullName != nil {
			if fullName = strings.TrimSpace(*input.FullName); fullName == "" {
				httpx.WriteError(w, http.StatusBadRequest, "VALIDATION_ERROR", "Ad boş bırakılamaz.", nil)
				return
			}
		}
		if input.Phone != nil {
			phone = strings.TrimSpace(*input.Phone)
		}
		if input.Status != nil {
			status = strings.TrimSpace(*input.Status)
			if status != "active" && status != "passive" {
				httpx.WriteError(w, http.StatusBadRequest, "VALIDATION_ERROR", "Durum active ya da passive olmalıdır.", nil)
				return
			}
		}
		_, userFound, err := h.superAdmin.UpdateUser(r.Context(), principal, userID, superadmindomain.UpdateUserInput{
			TenantID: principal.TenantID,
			Email:    member.Email,
			FullName: fullName,
			Phone:    phone,
			Role:     string(identity.RoleStaff),
			Status:   status,
		})
		if errors.Is(err, superadminapp.ErrInvalidUser) || errors.Is(err, superadminapp.ErrProtectedUser) {
			httpx.WriteError(w, http.StatusBadRequest, "VALIDATION_ERROR", "Personel bilgileri geçersiz.", nil)
			return
		}
		if err != nil || !userFound {
			httpx.WriteError(w, http.StatusInternalServerError, "STAFF_UPDATE_FAILED", "Personel güncellenemedi.", nil)
			return
		}
	}

	members, err = h.staffMembers(r.Context(), principal.TenantID)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "STAFF_UPDATE_FAILED", "Personel okunamadı.", nil)
		return
	}
	updated, _ := findStaff(members, userID)
	httpx.WriteJSON(w, http.StatusOK, updated, nil)
}

func (h *Handler) resetStaffPassword(w http.ResponseWriter, r *http.Request) {
	principal, ok := h.requireStaffManager(w, r)
	if !ok {
		return
	}
	tempPassword, err := h.staff.ResetStaffPassword(r.Context(), principal.TenantID, strings.TrimSpace(r.PathValue("id")))
	if errors.Is(err, staffdomain.ErrNotFound) {
		httpx.WriteError(w, http.StatusNotFound, "STAFF_NOT_FOUND", "Personel bulunamadı.", nil)
		return
	}
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "STAFF_RESET_FAILED", "Şifre sıfırlanamadı.", nil)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]string{"temporaryPassword": tempPassword}, nil)
}

// withAssigneeNames görevlere personelin adını ekler.
func withAssigneeNames(tasks []staffdomain.Task, members []staffdomain.Member) []staffdomain.Task {
	names := map[string]string{}
	for _, member := range members {
		names[member.UserID] = member.FullName
	}
	for i := range tasks {
		tasks[i].AssigneeName = names[tasks[i].AssigneeID]
	}
	return tasks
}

func (h *Handler) listStaffTasks(w http.ResponseWriter, r *http.Request) {
	principal, ok := h.requireStaffManager(w, r)
	if !ok {
		return
	}
	tasks, err := h.staff.ListStaffTasks(r.Context(), principal.TenantID, strings.TrimSpace(r.URL.Query().Get("assigneeId")))
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "STAFF_TASKS_FAILED", "Görevler alınamadı.", nil)
		return
	}
	members, _ := h.staffMembers(r.Context(), principal.TenantID)
	httpx.WriteJSON(w, http.StatusOK, withAssigneeNames(tasks, members), nil)
}

func (h *Handler) createStaffTask(w http.ResponseWriter, r *http.Request) {
	principal, ok := h.requireStaffManager(w, r)
	if !ok {
		return
	}
	var input staffdomain.TaskInput
	if err := httpx.DecodeJSON(r, &input); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "VALIDATION_ERROR", "Görev bilgisi okunamadı.", nil)
		return
	}
	repeat, repeatOK := staffdomain.NormalizeRepeat(input.Repeat)
	title := strings.TrimSpace(input.Title)
	if title == "" || len(title) > 160 || len(input.Description) > 2000 || !repeatOK || !staffdomain.ValidDueDate(input.DueDate) {
		httpx.WriteError(w, http.StatusBadRequest, "VALIDATION_ERROR", "Görev başlığı zorunludur; tarih YYYY-AA-GG biçiminde olmalıdır.", nil)
		return
	}
	input.Repeat = repeat
	input.AssigneeID = strings.TrimSpace(input.AssigneeID)
	members, err := h.staffMembers(r.Context(), principal.TenantID)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "STAFF_TASK_FAILED", "Personel doğrulanamadı.", nil)
		return
	}
	if _, found := findStaff(members, input.AssigneeID); !found {
		httpx.WriteError(w, http.StatusNotFound, "STAFF_NOT_FOUND", "Görev verilecek personel bulunamadı.", nil)
		return
	}
	task, err := h.staff.CreateStaffTask(r.Context(), principal.TenantID, principal.UserID, input)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "STAFF_TASK_FAILED", "Görev oluşturulamadı.", nil)
		return
	}
	httpx.WriteJSON(w, http.StatusCreated, withAssigneeNames([]staffdomain.Task{task}, members)[0], nil)
}

// validTaskUpdate alanları doğrular ve normalleştirir.
func validTaskUpdate(input *staffdomain.TaskUpdate) bool {
	if input.Title != nil {
		if title := strings.TrimSpace(*input.Title); title == "" || len(title) > 160 {
			return false
		}
	}
	if input.Description != nil && len(*input.Description) > 2000 {
		return false
	}
	if input.DueDate != nil && !staffdomain.ValidDueDate(*input.DueDate) {
		return false
	}
	if input.Repeat != nil {
		repeat, ok := staffdomain.NormalizeRepeat(*input.Repeat)
		if !ok {
			return false
		}
		input.Repeat = &repeat
	}
	if input.Status != nil {
		status, ok := staffdomain.NormalizeTaskStatus(*input.Status)
		if !ok {
			return false
		}
		input.Status = &status
	}
	return true
}

func (h *Handler) updateStaffTask(w http.ResponseWriter, r *http.Request) {
	principal, ok := h.requireStaffManager(w, r)
	if !ok {
		return
	}
	var input staffdomain.TaskUpdate
	if err := httpx.DecodeJSON(r, &input); err != nil || !validTaskUpdate(&input) {
		httpx.WriteError(w, http.StatusBadRequest, "VALIDATION_ERROR", "Görev güncellemesi geçersiz.", nil)
		return
	}
	task, err := h.staff.UpdateStaffTask(r.Context(), principal.TenantID, r.PathValue("id"), "", input)
	if errors.Is(err, staffdomain.ErrNotFound) {
		httpx.WriteError(w, http.StatusNotFound, "STAFF_TASK_NOT_FOUND", "Görev bulunamadı.", nil)
		return
	}
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "STAFF_TASK_FAILED", "Görev güncellenemedi.", nil)
		return
	}
	members, _ := h.staffMembers(r.Context(), principal.TenantID)
	httpx.WriteJSON(w, http.StatusOK, withAssigneeNames([]staffdomain.Task{task}, members)[0], nil)
}

func (h *Handler) deleteStaffTask(w http.ResponseWriter, r *http.Request) {
	principal, ok := h.requireStaffManager(w, r)
	if !ok {
		return
	}
	err := h.staff.DeleteStaffTask(r.Context(), principal.TenantID, r.PathValue("id"))
	if errors.Is(err, staffdomain.ErrNotFound) {
		httpx.WriteError(w, http.StatusNotFound, "STAFF_TASK_NOT_FOUND", "Görev bulunamadı.", nil)
		return
	}
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "STAFF_TASK_FAILED", "Görev silinemedi.", nil)
		return
	}
	httpx.WriteJSON(w, http.StatusNoContent, nil, nil)
}

// requireStaffSelf yalnızca personel rolündeki oturumu geçirir (devredilmiş istek değil).
func (h *Handler) requireStaffSelf(w http.ResponseWriter, r *http.Request) (identity.Principal, bool) {
	principal, ok := requirePrincipalRole(w, r, identity.RoleStaff)
	if !ok {
		return identity.Principal{}, false
	}
	if h.staff == nil {
		httpx.WriteError(w, http.StatusServiceUnavailable, "STAFF_UNAVAILABLE", "Personel ekranı şu an kullanılamıyor.", nil)
		return identity.Principal{}, false
	}
	return principal, true
}

func (h *Handler) staffMe(w http.ResponseWriter, r *http.Request) {
	principal, ok := h.requireStaffSelf(w, r)
	if !ok {
		return
	}
	members, err := h.staffMembers(r.Context(), principal.TenantID)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "STAFF_ME_FAILED", "Personel bilgisi alınamadı.", nil)
		return
	}
	member, found := findStaff(members, principal.UserID)
	if !found {
		httpx.WriteError(w, http.StatusNotFound, "STAFF_NOT_FOUND", "Personel kaydı bulunamadı.", nil)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, member, nil)
}

func (h *Handler) myStaffTasks(w http.ResponseWriter, r *http.Request) {
	principal, ok := h.requireStaffSelf(w, r)
	if !ok {
		return
	}
	tasks, err := h.staff.ListStaffTasks(r.Context(), principal.TenantID, principal.UserID)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "STAFF_TASKS_FAILED", "Görevler alınamadı.", nil)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, tasks, nil)
}

// setMyStaffTaskStatus: personel yalnızca kendi görevinin durumunu değiştirebilir.
func (h *Handler) setMyStaffTaskStatus(w http.ResponseWriter, r *http.Request) {
	principal, ok := h.requireStaffSelf(w, r)
	if !ok {
		return
	}
	var input struct {
		Status string `json:"status"`
	}
	if err := httpx.DecodeJSON(r, &input); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "VALIDATION_ERROR", "Görev durumu okunamadı.", nil)
		return
	}
	status, valid := staffdomain.NormalizeTaskStatus(input.Status)
	if !valid {
		httpx.WriteError(w, http.StatusBadRequest, "VALIDATION_ERROR", "Durum todo ya da done olmalıdır.", nil)
		return
	}
	task, err := h.staff.UpdateStaffTask(r.Context(), principal.TenantID, r.PathValue("id"), principal.UserID, staffdomain.TaskUpdate{Status: &status})
	if errors.Is(err, staffdomain.ErrNotFound) {
		httpx.WriteError(w, http.StatusNotFound, "STAFF_TASK_NOT_FOUND", "Görev bulunamadı.", nil)
		return
	}
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "STAFF_TASK_FAILED", "Görev güncellenemedi.", nil)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, task, nil)
}
