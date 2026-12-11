// Package mailer, platformun e-postalarını (şifre sıfırlama gibi) bir SMTP sunucusu üzerinden gönderir.
// Sağlayıcıdan bağımsızdır: SMTP bilgisi veren her servis (Brevo, Resend, Amazon SES, Mailgun…) kullanılabilir.
package mailer

import (
	"context"
	"crypto/rand"
	"crypto/tls"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"mime"
	"net"
	"net/mail"
	"net/smtp"
	"strconv"
	"strings"
	"time"
)

// Config bir SMTP hesabının bağlantı bilgileridir.
type Config struct {
	Host      string
	Port      int
	Username  string
	Password  string
	FromName  string
	FromEmail string
	// UseTLS: 587 gibi portlarda STARTTLS zorunlu tutulur. 465 portu her zaman doğrudan TLS ile açılır.
	UseTLS bool
}

// Message gönderilecek e-postadır. HTML boşsa yalnızca düz metin gider.
type Message struct {
	To      string
	Subject string
	Text    string
	HTML    string
}

var ErrNotConfigured = errors.New("mailer: SMTP ayarları eksik")

const sendTimeout = 20 * time.Second

// Send e-postayı gönderir. Kimlik bilgisi yalnızca şifreli bağlantı üzerinden yollanır.
func Send(ctx context.Context, cfg Config, msg Message) error {
	if strings.TrimSpace(cfg.Host) == "" || strings.TrimSpace(cfg.FromEmail) == "" {
		return ErrNotConfigured
	}
	if _, err := mail.ParseAddress(msg.To); err != nil {
		return fmt.Errorf("mailer: geçersiz alıcı: %w", err)
	}
	port := cfg.Port
	if port <= 0 {
		port = 587
	}
	address := net.JoinHostPort(cfg.Host, strconv.Itoa(port))
	deadline := time.Now().Add(sendTimeout)
	if ctxDeadline, ok := ctx.Deadline(); ok && ctxDeadline.Before(deadline) {
		deadline = ctxDeadline
	}
	tlsConfig := &tls.Config{ServerName: cfg.Host, MinVersion: tls.VersionTLS12}

	dialer := &net.Dialer{Deadline: deadline}
	var conn net.Conn
	var err error
	if port == 465 {
		conn, err = tls.DialWithDialer(dialer, "tcp", address, tlsConfig)
	} else {
		conn, err = dialer.DialContext(ctx, "tcp", address)
	}
	if err != nil {
		return fmt.Errorf("mailer: sunucuya bağlanılamadı: %w", err)
	}
	_ = conn.SetDeadline(deadline)
	client, err := smtp.NewClient(conn, cfg.Host)
	if err != nil {
		_ = conn.Close()
		return fmt.Errorf("mailer: SMTP oturumu açılamadı: %w", err)
	}
	defer client.Close()

	encrypted := port == 465
	if !encrypted {
		if ok, _ := client.Extension("STARTTLS"); ok {
			if err := client.StartTLS(tlsConfig); err != nil {
				return fmt.Errorf("mailer: TLS başlatılamadı: %w", err)
			}
			encrypted = true
		} else if cfg.UseTLS {
			return errors.New("mailer: sunucu şifreli bağlantıyı (STARTTLS) desteklemiyor")
		}
	}
	if cfg.Username != "" {
		if !encrypted {
			return errors.New("mailer: şifreli olmayan bağlantıda kimlik bilgisi gönderilmez")
		}
		if err := client.Auth(smtp.PlainAuth("", cfg.Username, cfg.Password, cfg.Host)); err != nil {
			return fmt.Errorf("mailer: kimlik doğrulama başarısız: %w", err)
		}
	}
	if err := client.Mail(cfg.FromEmail); err != nil {
		return fmt.Errorf("mailer: gönderen reddedildi: %w", err)
	}
	if err := client.Rcpt(msg.To); err != nil {
		return fmt.Errorf("mailer: alıcı reddedildi: %w", err)
	}
	writer, err := client.Data()
	if err != nil {
		return fmt.Errorf("mailer: ileti gönderilemedi: %w", err)
	}
	if _, err := writer.Write(Build(cfg, msg, time.Now())); err != nil {
		return fmt.Errorf("mailer: ileti yazılamadı: %w", err)
	}
	if err := writer.Close(); err != nil {
		return fmt.Errorf("mailer: ileti kabul edilmedi: %w", err)
	}
	return client.Quit()
}

// Build iletinin ham (RFC 5322) halini üretir.
func Build(cfg Config, msg Message, now time.Time) []byte {
	from := (&mail.Address{Name: cfg.FromName, Address: cfg.FromEmail}).String()
	domain := cfg.FromEmail
	if at := strings.LastIndex(domain, "@"); at >= 0 {
		domain = domain[at+1:]
	}
	id := make([]byte, 12)
	_, _ = rand.Read(id)

	var b strings.Builder
	header := func(key, value string) { b.WriteString(key + ": " + value + "\r\n") }
	header("From", from)
	header("To", msg.To)
	header("Subject", mime.QEncoding.Encode("utf-8", sanitizeHeader(msg.Subject)))
	header("Date", now.Format(time.RFC1123Z))
	header("Message-ID", "<"+hex.EncodeToString(id)+"@"+domain+">")
	header("MIME-Version", "1.0")
	// Otomatik ileti: tatil yanıtları ve döngüler tetiklenmesin.
	header("Auto-Submitted", "auto-generated")

	if strings.TrimSpace(msg.HTML) == "" {
		header("Content-Type", `text/plain; charset="utf-8"`)
		header("Content-Transfer-Encoding", "base64")
		b.WriteString("\r\n" + wrapBase64(msg.Text))
		return []byte(b.String())
	}
	boundary := "ogta-" + hex.EncodeToString(id)
	header("Content-Type", `multipart/alternative; boundary="`+boundary+`"`)
	b.WriteString("\r\n")
	for _, part := range []struct{ kind, body string }{{"text/plain", msg.Text}, {"text/html", msg.HTML}} {
		b.WriteString("--" + boundary + "\r\n")
		b.WriteString("Content-Type: " + part.kind + `; charset="utf-8"` + "\r\n")
		b.WriteString("Content-Transfer-Encoding: base64\r\n\r\n")
		b.WriteString(wrapBase64(part.body))
	}
	b.WriteString("--" + boundary + "--\r\n")
	return []byte(b.String())
}

// sanitizeHeader başlığa satır sonu sokularak ek başlık yazılmasını engeller.
func sanitizeHeader(value string) string {
	return strings.NewReplacer("\r", " ", "\n", " ").Replace(value)
}

func wrapBase64(text string) string {
	encoded := base64.StdEncoding.EncodeToString([]byte(text))
	var b strings.Builder
	for len(encoded) > 76 {
		b.WriteString(encoded[:76] + "\r\n")
		encoded = encoded[76:]
	}
	b.WriteString(encoded + "\r\n")
	return b.String()
}
