package homework

import "time"

// Öğrencinin bir ödeve göre durumu.
const (
	StatusPending   = "pending"   // teslim bekleniyor, süresi var
	StatusOverdue   = "overdue"   // süresi geçti, teslim yok
	StatusSubmitted = "submitted" // teslim edildi, değerlendirme bekliyor
	StatusGraded    = "graded"    // değerlendirildi
)

// Öğretmenin sınıfta yaptığı ödev kontrolünün sonucu (dijital teslimden bağımsızdır).
const (
	CheckDone    = "done"    // tamamlandı
	CheckPartial = "partial" // yarım
	CheckMissing = "missing" // yapılmadı
)

// Check, öğretmenin bir öğrencinin ödevini kontrol edip düştüğü kayıttır.
type Check struct {
	AssignmentID string    `json:"assignmentId"`
	StudentID    string    `json:"studentId"`
	Status       string    `json:"status"`
	Note         string    `json:"note,omitempty"`
	CheckedBy    string    `json:"checkedBy,omitempty"`
	CheckedAt    time.Time `json:"checkedAt"`
}

type CheckInput struct {
	StudentID string `json:"studentId"`
	Status    string `json:"status"`
	Note      string `json:"note"`
}

type SaveChecksInput struct {
	Checks []CheckInput `json:"checks"`
}

type Assignment struct {
	ID              string    `json:"id"`
	TenantID        string    `json:"tenantId"`
	ClassID         string    `json:"classId"`
	ClassName       string    `json:"className,omitempty"`
	Course          string    `json:"course"`
	Title           string    `json:"title"`
	Description     string    `json:"description"`
	DueDate         string    `json:"dueDate"`
	CreatedBy       string    `json:"createdBy"`
	CreatedByName   string    `json:"createdByName,omitempty"`
	CreatedAt       time.Time `json:"createdAt"`
	UpdatedAt       time.Time `json:"updatedAt"`
	AttachmentKeys  []string  `json:"attachmentKeys,omitempty"`
	SubmissionCount int       `json:"submissionCount"`
	GradedCount     int       `json:"gradedCount"`
	StudentCount    int       `json:"studentCount"`
}

type Submission struct {
	ID           string     `json:"id"`
	TenantID     string     `json:"tenantId"`
	AssignmentID string     `json:"assignmentId"`
	StudentID    string     `json:"studentId"`
	Content      string     `json:"content"`
	FileKey      string     `json:"fileKey,omitempty"`
	SubmittedAt  time.Time  `json:"submittedAt"`
	Late         bool       `json:"late"`
	Feedback     string     `json:"feedback,omitempty"`
	Score        *float64   `json:"score,omitempty"`
	GradedAt     *time.Time `json:"gradedAt,omitempty"`
	GradedBy     string     `json:"gradedBy,omitempty"`
}

type CreateAssignmentInput struct {
	ClassID        string   `json:"classId"`
	Course         string   `json:"course"`
	Title          string   `json:"title"`
	Description    string   `json:"description"`
	DueDate        string   `json:"dueDate"`
	AttachmentKeys []string `json:"attachmentKeys,omitempty"`
}

type SubmitAssignmentInput struct {
	StudentID string `json:"studentId"`
	Content   string `json:"content"`
	FileKey   string `json:"fileKey,omitempty"`
}

type GradeSubmissionInput struct {
	Score    *float64 `json:"score"`
	Feedback string   `json:"feedback"`
}

// StudentRef, bir sınıf listesindeki öğrencinin ödev ekranlarında gösterilen kimliği.
type StudentRef struct {
	ID     string `json:"id"`
	Name   string `json:"name"`
	Number string `json:"number"`
}

// RosterEntry, öğretmenin teslim takibi ekranındaki tek öğrenci satırı.
type RosterEntry struct {
	StudentID     string      `json:"studentId"`
	StudentName   string      `json:"studentName"`
	StudentNumber string      `json:"studentNumber"`
	Status        string      `json:"status"`
	Submission    *Submission `json:"submission,omitempty"`
	Check         *Check      `json:"check,omitempty"`
}

type RosterSummary struct {
	Total     int `json:"total"`
	Submitted int `json:"submitted"`
	Graded    int `json:"graded"`
	Missing   int `json:"missing"`
	// Öğretmen kontrolü sayıları.
	Checked        int `json:"checked"`
	CheckedDone    int `json:"checkedDone"`
	CheckedPartial int `json:"checkedPartial"`
	CheckedMissing int `json:"checkedMissing"`
}

type AssignmentRoster struct {
	Assignment Assignment    `json:"assignment"`
	Summary    RosterSummary `json:"summary"`
	Entries    []RosterEntry `json:"entries"`
}

// StudentAssignment, öğrencinin (veya velisinin) gördüğü ödev + kendi teslim durumu.
type StudentAssignment struct {
	Assignment Assignment  `json:"assignment"`
	Status     string      `json:"status"`
	Submission *Submission `json:"submission,omitempty"`
	Check      *Check      `json:"check,omitempty"`
}
