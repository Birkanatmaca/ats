package delegation

import "testing"

func TestGrants(t *testing.T) {
	cases := []struct {
		name   string
		pages  []string
		method string
		path   string
		want   bool
	}{
		{"billing page opens billing endpoints", []string{PageBilling}, "POST", "/api/v1/billing/installments/i-1/payments", true},
		{"billing page does not open guardians", []string{PageBilling}, "GET", "/api/v1/principal/guardians", false},
		{"guardians exact and nested", []string{PageGuardians}, "PATCH", "/api/v1/principal/guardians/g-1", true},
		{"prefix must end at a segment", []string{PageStudents}, "GET", "/api/v1/students-export", false},
		{"any page may read lookup lists", []string{PageBilling}, "GET", "/api/v1/students", true},
		{"lookup lists are read only", []string{PageBilling}, "POST", "/api/v1/students", false},
		{"teacher list is readable, never writable", []string{PageSchedule}, "POST", "/api/v1/principal/teachers", false},
		{"permission endpoints are never delegated", Pages, "PUT", "/api/v1/principal/teachers/u-1/permissions", false},
		{"teacher management is never delegated", Pages, "POST", "/api/v1/teachers/u-1/reset-password", false},
		{"no pages, no access", nil, "GET", "/api/v1/students", false},
		{"path traversal is rejected", []string{PageBilling}, "GET", "/api/v1/billing/../principal/teachers", false},
	}
	for _, tc := range cases {
		if got := Grants(tc.pages, tc.method, tc.path); got != tc.want {
			t.Errorf("%s: Grants(%v, %s %s) = %v, want %v", tc.name, tc.pages, tc.method, tc.path, got, tc.want)
		}
	}
}

func TestNormalize(t *testing.T) {
	got := Normalize([]string{"billing", "teachers", " students ", "billing", ""})
	if len(got) != 2 || got[0] != "billing" || got[1] != "students" {
		t.Fatalf("Normalize = %v", got)
	}
}
