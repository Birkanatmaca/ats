package httpx

import (
	"net"
	"net/http"
	"os"
	"strings"
	"sync"
)

// Güvenilir vekil listesi: geri döngü ve özel ağ aralıkları (Docker ağı, aynı sunucudaki
// nginx/Caddy) her zaman güvenilir sayılır; TRUSTED_PROXIES ortam değişkeni (virgülle ayrılmış
// IP ya da CIDR) ek vekiller tanımlar.
var (
	defaultTrustedCIDRs = []string{
		"127.0.0.0/8", "::1/128",
		"10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16",
		"fc00::/7", "fe80::/10",
	}
	trustedOnce sync.Once
	trustedNets []*net.IPNet
)

func loadTrustedProxies() []*net.IPNet {
	trustedOnce.Do(func() {
		trustedNets = parseTrustedProxies(defaultTrustedCIDRs, os.Getenv("TRUSTED_PROXIES"))
	})
	return trustedNets
}

func parseTrustedProxies(defaults []string, extra string) []*net.IPNet {
	entries := append([]string(nil), defaults...)
	for _, item := range strings.Split(extra, ",") {
		if item = strings.TrimSpace(item); item != "" {
			entries = append(entries, item)
		}
	}
	nets := make([]*net.IPNet, 0, len(entries))
	for _, entry := range entries {
		if !strings.Contains(entry, "/") {
			ip := net.ParseIP(entry)
			if ip == nil {
				continue
			}
			bits := 128
			if ip.To4() != nil {
				ip = ip.To4()
				bits = 32
			}
			nets = append(nets, &net.IPNet{IP: ip, Mask: net.CIDRMask(bits, bits)})
			continue
		}
		if _, network, err := net.ParseCIDR(entry); err == nil {
			nets = append(nets, network)
		}
	}
	return nets
}

func isTrusted(ip net.IP, nets []*net.IPNet) bool {
	if ip == nil {
		return false
	}
	for _, network := range nets {
		if network.Contains(ip) {
			return true
		}
	}
	return false
}

// ClientIP, isteğin gerçek istemci adresini döner. X-Forwarded-For ve X-Real-IP başlıklarına
// yalnızca doğrudan bağlanan taraf (RemoteAddr) güvenilir bir vekilse bakılır; bu durumda
// X-Forwarded-For zincirinde sağdan sola ilerlenir ve güvenilir olmayan ilk adres alınır.
// Böylece istemcinin kendi yazdığı başlıkla hız sınırını aşması engellenir.
func ClientIP(r *http.Request) string {
	return clientIPWith(r, loadTrustedProxies())
}

func clientIPWith(r *http.Request, trusted []*net.IPNet) string {
	peer := strings.TrimSpace(r.RemoteAddr)
	if host, _, err := net.SplitHostPort(peer); err == nil {
		peer = host
	}
	if !isTrusted(net.ParseIP(peer), trusted) {
		return peer
	}
	if forwarded := r.Header.Values("X-Forwarded-For"); len(forwarded) > 0 {
		hops := make([]string, 0, 4)
		for _, value := range forwarded {
			for _, hop := range strings.Split(value, ",") {
				hops = append(hops, strings.TrimSpace(hop))
			}
		}
		for i := len(hops) - 1; i >= 0; i-- {
			ip := net.ParseIP(stripPort(hops[i]))
			if ip == nil {
				// Bozuk bir değer: zincirin bundan sonrasına güvenilemez; son geçerli adreste dur.
				break
			}
			if !isTrusted(ip, trusted) {
				return ip.String()
			}
			peer = ip.String()
		}
		return peer
	}
	if realIP := net.ParseIP(strings.TrimSpace(r.Header.Get("X-Real-IP"))); realIP != nil {
		return realIP.String()
	}
	return peer
}

// stripPort "1.2.3.4:5678" ya da "[::1]:80" biçimindeki adreslerden portu ayıklar.
func stripPort(value string) string {
	if host, _, err := net.SplitHostPort(value); err == nil {
		return host
	}
	return strings.Trim(value, "[]")
}
