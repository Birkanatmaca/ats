package postgres

import (
	"context"
	"database/sql"
	"errors"

	studentapp "ots/backend/internal/app/student"
	"ots/backend/internal/domain/identity"
	studentdomain "ots/backend/internal/domain/student"
	superadmindomain "ots/backend/internal/domain/superadmin"
)

func (s *Store) StudentProfileForUser(ctx context.Context, tenantID, userID string) (studentdomain.Profile, bool) {
	var profile studentdomain.Profile
	err := s.db.QueryRowContext(ctx, `
SELECT
	st.id::text,
	st.full_name,
	COALESCE(active_class.class_id::text, ''),
	COALESCE(c.name, ''),
	st.student_number
FROM students st
LEFT JOIN LATERAL (
	SELECT cs.class_id
	FROM class_students cs
	WHERE cs.tenant_id = st.tenant_id
	  AND cs.student_id = st.id
	  AND (cs.ends_on IS NULL OR cs.ends_on >= CURRENT_DATE)
	ORDER BY cs.starts_on DESC NULLS LAST
	LIMIT 1
) active_class ON true
LEFT JOIN classes c ON c.id = active_class.class_id AND c.tenant_id = st.tenant_id
WHERE st.tenant_id = $1::uuid
  AND st.user_id = $2::uuid
  AND st.status = 'active'
  AND st.deleted_at IS NULL`, tenantID, userID).Scan(
		&profile.StudentID, &profile.FullName, &profile.ClassID, &profile.ClassName, &profile.SchoolNumber)
	if err != nil {
		return studentdomain.Profile{}, false
	}
	return profile, true
}

func (s *Store) ListStudentAccounts(ctx context.Context, tenantID string) ([]studentdomain.Account, error) {
	rows, err := s.db.QueryContext(ctx, `
SELECT st.id::text, u.id::text, COALESCE(u.email, ''),
       CASE WHEN NOT u.is_active THEN 'passive'
            WHEN u.must_change_password THEN 'first_login'
            ELSE 'active' END
FROM students st
JOIN users u ON u.id = st.user_id
WHERE st.tenant_id = $1::uuid AND st.deleted_at IS NULL
ORDER BY st.full_name`, tenantID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]studentdomain.Account, 0)
	for rows.Next() {
		var item studentdomain.Account
		if err := rows.Scan(&item.StudentID, &item.UserID, &item.Email, &item.Status); err != nil {
			return nil, err
		}
		out = append(out, item)
	}
	return out, rows.Err()
}

func (s *Store) ProvisionStudentAccount(ctx context.Context, tenantID, studentID, email string) (studentdomain.ProvisionAccountResult, error) {
	var fullName string
	var linkedUserID sql.NullString
	err := s.db.QueryRowContext(ctx, `
SELECT full_name, user_id::text
FROM students
WHERE tenant_id = $1::uuid AND id = $2::uuid AND deleted_at IS NULL`, tenantID, studentID).Scan(&fullName, &linkedUserID)
	if err != nil {
		// Geçersiz UUID veya bulunamayan kayıt: ikisi de "öğrenci yok" olarak yanıtlanır.
		return studentdomain.ProvisionAccountResult{}, studentapp.ErrStudentNotFound
	}
	if linkedUserID.Valid && linkedUserID.String != "" {
		return studentdomain.ProvisionAccountResult{}, studentapp.ErrAccountExists
	}

	cred, err := s.CreateInstitutionUser(ctx, identity.Principal{TenantID: tenantID}, tenantID, superadmindomain.CreateInstitutionUserInput{
		Email:    email,
		FullName: fullName,
		Role:     string(identity.RoleStudent),
	})
	if errors.Is(err, superadmindomain.ErrUserAlreadyExists) {
		return studentdomain.ProvisionAccountResult{}, studentapp.ErrDuplicateEmail
	}
	if err != nil {
		return studentdomain.ProvisionAccountResult{}, err
	}

	result, err := s.db.ExecContext(ctx, `
UPDATE students SET user_id = $3::uuid
WHERE tenant_id = $1::uuid AND id = $2::uuid AND user_id IS NULL`, tenantID, studentID, cred.User.ID)
	if err != nil {
		return studentdomain.ProvisionAccountResult{}, err
	}
	if affected, _ := result.RowsAffected(); affected == 0 {
		return studentdomain.ProvisionAccountResult{}, studentapp.ErrAccountExists
	}
	return studentdomain.ProvisionAccountResult{
		StudentID:         studentID,
		UserID:            cred.User.ID,
		Email:             email,
		TemporaryPassword: cred.TemporaryPassword,
	}, nil
}
