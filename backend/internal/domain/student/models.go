package student

// Profile, giriş yapan öğrencinin kendi kimlik ve sınıf bilgisidir.
type Profile struct {
	StudentID    string `json:"studentId"`
	FullName     string `json:"fullName"`
	ClassID      string `json:"classId"`
	ClassName    string `json:"className"`
	SchoolNumber string `json:"schoolNumber"`
}

// Account, bir öğrenci kaydına bağlı giriş hesabının özetidir.
type Account struct {
	StudentID string `json:"studentId"`
	UserID    string `json:"userId"`
	Email     string `json:"email"`
	Status    string `json:"status"`
}

type ProvisionAccountInput struct {
	Email string `json:"email"`
}

type ProvisionAccountResult struct {
	StudentID         string `json:"studentId"`
	UserID            string `json:"userId"`
	Email             string `json:"email"`
	TemporaryPassword string `json:"temporaryPassword"`
}
