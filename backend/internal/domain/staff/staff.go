// Package staff, okulun öğretmen dışındaki personelini (temizlik, yemekhane, servis, güvenlik…)
// ve müdürün onlara verdiği görevleri tanımlar.
package staff

import (
	"errors"
	"strings"
	"time"
)

// Tags personelin görev alanı etiketleri. "other" için serbest unvan yazılır.
var Tags = []string{"cleaning", "cafeteria", "transport", "security", "office", "maintenance", "health", "other"}

var (
	ErrInvalidInput = errors.New("invalid staff input")
	ErrNotFound     = errors.New("staff record not found")
)

const (
	TaskTodo = "todo"
	TaskDone = "done"
)

func NormalizeTag(tag string) string {
	tag = strings.ToLower(strings.TrimSpace(tag))
	for _, known := range Tags {
		if tag == known {
			return tag
		}
	}
	return ""
}

// Profile personelin hesabına eklenen okul bilgisi.
type Profile struct {
	UserID string `json:"userId"`
	Tag    string `json:"tag"`
	// Title serbest unvan (ör. "Kat görevlisi"); boşsa etiketin adı gösterilir.
	Title string `json:"title"`
}

// Member müdürün listesindeki personel: hesap + profil + açık görev sayısı.
type Member struct {
	UserID             string    `json:"userId"`
	FullName           string    `json:"fullName"`
	Email              string    `json:"email"`
	Phone              string    `json:"phone"`
	Status             string    `json:"status"`
	MustChangePassword bool      `json:"mustChangePassword"`
	Tag                string    `json:"tag"`
	Title              string    `json:"title"`
	OpenTasks          int       `json:"openTasks"`
	DoneTasks          int       `json:"doneTasks"`
	CreatedAt          time.Time `json:"createdAt"`
}

type CreateInput struct {
	Email     string `json:"email"`
	FirstName string `json:"firstName"`
	LastName  string `json:"lastName"`
	Phone     string `json:"phone"`
	Tag       string `json:"tag"`
	Title     string `json:"title"`
}

type UpdateInput struct {
	FullName *string `json:"fullName"`
	Phone    *string `json:"phone"`
	Tag      *string `json:"tag"`
	Title    *string `json:"title"`
	Status   *string `json:"status"`
}

type Created struct {
	Member            Member `json:"member"`
	TemporaryPassword string `json:"temporaryPassword"`
}

// Task müdürün bir personele verdiği görev.
type Task struct {
	ID           string `json:"id"`
	AssigneeID   string `json:"assigneeId"`
	AssigneeName string `json:"assigneeName,omitempty"`
	Title        string `json:"title"`
	Description  string `json:"description"`
	// DueDate "YYYY-MM-DD"; boşsa tarihsiz görev.
	DueDate string `json:"dueDate"`
	// Repeat: "" tek seferlik, "daily" her gün, "weekly" her hafta. Bilgi amaçlıdır.
	Repeat      string     `json:"repeat"`
	Status      string     `json:"status"`
	CompletedAt *time.Time `json:"completedAt,omitempty"`
	CreatedAt   time.Time  `json:"createdAt"`
}

type TaskInput struct {
	AssigneeID  string `json:"assigneeId"`
	Title       string `json:"title"`
	Description string `json:"description"`
	DueDate     string `json:"dueDate"`
	Repeat      string `json:"repeat"`
}

type TaskUpdate struct {
	Title       *string `json:"title"`
	Description *string `json:"description"`
	DueDate     *string `json:"dueDate"`
	Repeat      *string `json:"repeat"`
	Status      *string `json:"status"`
}

func NormalizeRepeat(value string) (string, bool) {
	switch strings.ToLower(strings.TrimSpace(value)) {
	case "":
		return "", true
	case "daily":
		return "daily", true
	case "weekly":
		return "weekly", true
	default:
		return "", false
	}
}

func NormalizeTaskStatus(value string) (string, bool) {
	switch strings.ToLower(strings.TrimSpace(value)) {
	case TaskTodo:
		return TaskTodo, true
	case TaskDone:
		return TaskDone, true
	default:
		return "", false
	}
}

// ValidDueDate boş ya da YYYY-MM-DD biçimindeki tarihi kabul eder.
func ValidDueDate(value string) bool {
	value = strings.TrimSpace(value)
	if value == "" {
		return true
	}
	_, err := time.Parse("2006-01-02", value)
	return err == nil
}
