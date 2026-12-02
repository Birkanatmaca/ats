package middleware

import "testing"

func TestStaffMayAccess(t *testing.T) {
	cases := []struct {
		method, path string
		want         bool
	}{
		{"GET", "/api/v1/staff/tasks", true},
		{"PATCH", "/api/v1/staff/tasks/t-1", true},
		{"GET", "/api/v1/me/pages", true},
		{"GET", "/api/v1/announcements", true},
		{"POST", "/api/v1/announcements", false},
		{"GET", "/api/v1/students", false},
		{"GET", "/api/v1/principal/staff", false},
		{"GET", "/api/v1/billing/dashboard", false},
		{"GET", "/api/v1/observations", false},
		{"GET", "/api/v1/staff/../students", false},
	}
	for _, tc := range cases {
		if got := staffMayAccess(tc.method, tc.path); got != tc.want {
			t.Errorf("staffMayAccess(%s %s) = %v, want %v", tc.method, tc.path, got, tc.want)
		}
	}
}
