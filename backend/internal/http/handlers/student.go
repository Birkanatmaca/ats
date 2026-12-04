package handlers

import (
	"errors"
	"net/http"

	academicapp "ots/backend/internal/app/academic"
	studentapp "ots/backend/internal/app/student"
	homeworkdomain "ots/backend/internal/domain/homework"
	"ots/backend/internal/domain/identity"
	studentdomain "ots/backend/internal/domain/student"
	"ots/backend/internal/platform/httpx"
)

// Öğrenci self-servis uçları. Hiçbiri istekten öğrenci kimliği almaz:
// öğrenci her zaman oturumdaki kullanıcıya bağlı kayıttan çözülür.
func (h *Handler) registerStudentRoutes(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/v1/student/me", h.studentMe)
	mux.HandleFunc("GET /api/v1/student/schedule", h.studentSchedule)
	mux.HandleFunc("GET /api/v1/student/attendance", h.studentAttendance)
	mux.HandleFunc("GET /api/v1/student/academic", h.studentAcademic)
	mux.HandleFunc("GET /api/v1/student/homework", h.studentHomework)
	mux.HandleFunc("POST /api/v1/student/homework/{id}/submit", h.studentHomeworkSubmit)

	mux.HandleFunc("GET /api/v1/principal/student-accounts", h.principalStudentAccounts)
	mux.HandleFunc("POST /api/v1/principal/students/{id}/account", h.provisionPrincipalStudentAccount)
}

// studentProfile, oturumdaki öğrenci kullanıcısının bağlı öğrenci kaydını çözer; yoksa 403 yazar.
func (h *Handler) studentProfile(w http.ResponseWriter, r *http.Request, principal identity.Principal) (studentdomain.Profile, bool) {
	if h.student == nil {
		httpx.WriteError(w, http.StatusServiceUnavailable, "STUDENT_DISABLED", "Öğrenci servisi aktif değil.", nil)
		return studentdomain.Profile{}, false
	}
	profile, err := h.student.Profile(r.Context(), principal.TenantID, principal.UserID)
	if err != nil {
		httpx.WriteError(w, http.StatusForbidden, "STUDENT_NOT_LINKED", "Hesabınız aktif bir öğrenci kaydına bağlı değil. Okul yönetimine başvurun.", nil)
		return studentdomain.Profile{}, false
	}
	return profile, true
}

func (h *Handler) requireStudent(w http.ResponseWriter, r *http.Request) (identity.Principal, studentdomain.Profile, bool) {
	principal, ok := requirePrincipalRole(w, r, identity.RoleStudent)
	if !ok {
		return identity.Principal{}, studentdomain.Profile{}, false
	}
	profile, ok := h.studentProfile(w, r, principal)
	return principal, profile, ok
}

func (h *Handler) studentMe(w http.ResponseWriter, r *http.Request) {
	_, profile, ok := h.requireStudent(w, r)
	if !ok {
		return
	}
	httpx.WriteJSON(w, http.StatusOK, profile, nil)
}

func (h *Handler) studentSchedule(w http.ResponseWriter, r *http.Request) {
	principal, _, ok := h.requireStudent(w, r)
	if !ok {
		return
	}
	schedule, err := h.student.Schedule(r.Context(), principal.TenantID, principal.UserID)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "STUDENT_SCHEDULE_FAILED", "Ders programı alınamadı.", nil)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, schedule, nil)
}

func (h *Handler) studentAttendance(w http.ResponseWriter, r *http.Request) {
	principal, _, ok := h.requireStudent(w, r)
	if !ok {
		return
	}
	attendance, err := h.student.Attendance(r.Context(), principal.TenantID, principal.UserID)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "STUDENT_ATTENDANCE_FAILED", "Devamsızlık kayıtları alınamadı.", nil)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, attendance, nil)
}

func (h *Handler) studentAcademic(w http.ResponseWriter, r *http.Request) {
	principal, profile, ok := h.requireStudent(w, r)
	if !ok {
		return
	}
	if h.academic == nil {
		httpx.WriteError(w, http.StatusServiceUnavailable, "ACADEMIC_DISABLED", "Akademik servis aktif değil.", nil)
		return
	}
	summary, err := h.academic.SelfSummary(r.Context(), principal.TenantID, profile.StudentID)
	if errors.Is(err, academicapp.ErrStudentNotFound) {
		httpx.WriteError(w, http.StatusNotFound, "STUDENT_NOT_FOUND", "Öğrenci bulunamadı.", nil)
		return
	}
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "ACADEMIC_STUDENT_SUMMARY_FAILED", "Akademik özet okunamadı.", nil)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, summary, nil)
}

func (h *Handler) studentHomework(w http.ResponseWriter, r *http.Request) {
	principal, profile, ok := h.requireStudent(w, r)
	if !ok {
		return
	}
	if h.homework == nil {
		httpx.WriteError(w, http.StatusServiceUnavailable, "HOMEWORK_DISABLED", "Ödev servisi aktif değil.", nil)
		return
	}
	items, err := h.homework.StudentAssignments(r.Context(), principal.TenantID, profile.StudentID)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "HOMEWORK_LIST_FAILED", "Ödev listesi alınamadı.", nil)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, items, nil)
}

func (h *Handler) studentHomeworkSubmit(w http.ResponseWriter, r *http.Request) {
	principal, profile, ok := h.requireStudent(w, r)
	if !ok {
		return
	}
	if h.homework == nil {
		httpx.WriteError(w, http.StatusServiceUnavailable, "HOMEWORK_DISABLED", "Ödev servisi aktif değil.", nil)
		return
	}
	var input homeworkdomain.SubmitAssignmentInput
	if err := httpx.DecodeJSON(r, &input); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "VALIDATION_ERROR", "Teslim girdisi okunamadı.", nil)
		return
	}
	input.StudentID = profile.StudentID
	h.writeHomeworkSubmission(w, r, principal, r.PathValue("id"), input)
}

func (h *Handler) principalStudentAccounts(w http.ResponseWriter, r *http.Request) {
	principal, ok := requirePrincipalRole(w, r, identity.RolePrincipal, identity.RoleSystemAdmin)
	if !ok {
		return
	}
	if h.student == nil {
		httpx.WriteError(w, http.StatusServiceUnavailable, "STUDENT_DISABLED", "Öğrenci servisi aktif değil.", nil)
		return
	}
	items, err := h.student.ListAccounts(r.Context(), principal.TenantID)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "STUDENT_ACCOUNTS_FAILED", "Öğrenci hesapları okunamadı.", nil)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, items, nil)
}

func (h *Handler) provisionPrincipalStudentAccount(w http.ResponseWriter, r *http.Request) {
	principal, ok := requirePrincipalRole(w, r, identity.RolePrincipal, identity.RoleSystemAdmin)
	if !ok {
		return
	}
	if denyDelegated(w, principal) {
		return
	}
	if h.student == nil {
		httpx.WriteError(w, http.StatusServiceUnavailable, "STUDENT_DISABLED", "Öğrenci servisi aktif değil.", nil)
		return
	}
	var input studentdomain.ProvisionAccountInput
	if err := httpx.DecodeJSON(r, &input); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "VALIDATION_ERROR", "Hesap bilgileri okunamadı.", nil)
		return
	}
	result, err := h.student.ProvisionAccount(r.Context(), principal.TenantID, r.PathValue("id"), input)
	switch {
	case errors.Is(err, studentapp.ErrInvalidInput):
		httpx.WriteError(w, http.StatusBadRequest, "VALIDATION_ERROR", "Geçerli bir e-posta adresi zorunludur.", nil)
	case errors.Is(err, studentapp.ErrStudentNotFound):
		httpx.WriteError(w, http.StatusNotFound, "STUDENT_NOT_FOUND", "Öğrenci bulunamadı.", nil)
	case errors.Is(err, studentapp.ErrAccountExists):
		httpx.WriteError(w, http.StatusConflict, "STUDENT_ACCOUNT_EXISTS", "Bu öğrencinin zaten bir giriş hesabı var.", nil)
	case errors.Is(err, studentapp.ErrDuplicateEmail):
		httpx.WriteError(w, http.StatusConflict, "DUPLICATE_EMAIL", "Bu e-posta adresi başka bir hesapta kullanılıyor.", nil)
	case err != nil:
		httpx.WriteError(w, http.StatusInternalServerError, "STUDENT_ACCOUNT_FAILED", "Öğrenci hesabı oluşturulamadı.", nil)
	default:
		httpx.WriteJSON(w, http.StatusCreated, result, nil)
	}
}
