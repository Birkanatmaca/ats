package httpx

import (
	"net/http/httptest"
	"testing"
)

func TestClientIPTrustedProxies(t *testing.T) {
	trusted := parseTrustedProxies(defaultTrustedCIDRs, "203.0.113.7, 198.51.100.0/24")
	cases := []struct {
		name   string
		remote string
		xff    string
		realIP string
		want   string
	}{
		{"untrusted peer ignores spoofed XFF", "8.8.8.8:5555", "1.1.1.1", "", "8.8.8.8"},
		{"untrusted peer ignores X-Real-IP", "8.8.8.8:5555", "", "1.1.1.1", "8.8.8.8"},
		{"docker nginx forwards client", "172.18.0.5:40000", "93.184.216.34", "", "93.184.216.34"},
		{"right-most untrusted wins over spoofed left value", "172.18.0.5:40000", "1.2.3.4, 93.184.216.34, 172.19.0.2", "", "93.184.216.34"},
		{"configured proxy is skipped", "127.0.0.1:1", "93.184.216.34, 203.0.113.7, 198.51.100.9", "", "93.184.216.34"},
		{"trusted peer without XFF uses X-Real-IP", "10.0.0.2:1", "", "93.184.216.34", "93.184.216.34"},
		{"garbage XFF falls back to peer", "10.0.0.2:1", "not-an-ip", "", "10.0.0.2"},
		{"loopback without headers", "127.0.0.1:9", "", "", "127.0.0.1"},
	}
	for _, tc := range cases {
		r := httptest.NewRequest("POST", "/api/v1/auth/login", nil)
		r.RemoteAddr = tc.remote
		if tc.xff != "" {
			r.Header.Set("X-Forwarded-For", tc.xff)
		}
		if tc.realIP != "" {
			r.Header.Set("X-Real-IP", tc.realIP)
		}
		if got := clientIPWith(r, trusted); got != tc.want {
			t.Errorf("%s: got %q, want %q", tc.name, got, tc.want)
		}
	}
}
