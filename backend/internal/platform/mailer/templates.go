package mailer

import (
	"html"
	"net/url"
	"strconv"
	"strings"
)

// PasswordReset şifre sıfırlama iletisini hazırlar. panelURL web panelinin adresidir.
func PasswordReset(to string, panelURL string, token string) Message {
	link := strings.TrimRight(panelURL, "/") + "/reset-password?token=" + url.QueryEscape(token)
	text := "Merhaba,\n\n" +
		"OGTA hesabınız için şifre sıfırlama isteği aldık. Yeni şifrenizi belirlemek için aşağıdaki bağlantıyı açın:\n\n" +
		link + "\n\n" +
		"Bağlantı 30 dakika geçerlidir ve yalnızca bir kez kullanılabilir.\n" +
		"Bu isteği siz yapmadıysanız bu iletiyi dikkate almayın; şifreniz değişmez.\n\n" +
		"OGTA"
	return Message{
		To:      to,
		Subject: "OGTA şifre sıfırlama",
		Text:    text,
		HTML: layout("Şifrenizi sıfırlayın",
			"<p>OGTA hesabınız için şifre sıfırlama isteği aldık. Yeni şifrenizi belirlemek için aşağıdaki düğmeyi kullanın.</p>"+
				button(link, "Yeni şifre belirle")+
				"<p style=\"font-size:13px;color:#5d6180\">Bağlantı 30 dakika geçerlidir ve yalnızca bir kez kullanılabilir. Düğme çalışmazsa şu adresi tarayıcınıza yapıştırın:<br><span style=\"word-break:break-all\">"+html.EscapeString(link)+"</span></p>"+
				"<p style=\"font-size:13px;color:#5d6180\">Bu isteği siz yapmadıysanız bu iletiyi dikkate almayın; şifreniz değişmez.</p>"),
	}
}

// TwoFactorCode iki adımlı doğrulama kodunu taşıyan iletidir. minutes kodun geçerlilik süresidir.
func TwoFactorCode(to string, code string, minutes int) Message {
	valid := strconv.Itoa(minutes)
	return Message{
		To:      to,
		Subject: "OGTA doğrulama kodunuz: " + code,
		Text: "Merhaba,\n\n" +
			"OGTA doğrulama kodunuz: " + code + "\n\n" +
			"Kod " + valid + " dakika geçerlidir ve yalnızca bir kez kullanılabilir.\n" +
			"Bu kodu kimseyle paylaşmayın; OGTA ekibi sizden asla kod istemez.\n" +
			"Giriş yapmaya çalışan siz değilseniz şifrenizi hemen değiştirin.\n\n" +
			"OGTA",
		HTML: layout("Doğrulama kodunuz",
			"<p>OGTA hesabınıza giriş için doğrulama kodunuz:</p>"+
				`<p style="margin:20px 0;font-size:32px;font-weight:700;letter-spacing:.3em;font-family:Menlo,Consolas,monospace;color:#1b1d3a">`+html.EscapeString(code)+"</p>"+
				"<p style=\"font-size:13px;color:#5d6180\">Kod "+valid+" dakika geçerlidir ve yalnızca bir kez kullanılabilir. Bu kodu kimseyle paylaşmayın; OGTA ekibi sizden asla kod istemez.</p>"+
				"<p style=\"font-size:13px;color:#5d6180\">Giriş yapmaya çalışan siz değilseniz şifrenizi hemen değiştirin.</p>"),
	}
}

// Test ayarların çalıştığını doğrulamak için gönderilen deneme iletisidir.
func Test(to string) Message {
	return Message{
		To:      to,
		Subject: "OGTA e-posta ayarları çalışıyor",
		Text:    "Bu bir deneme iletisidir. OGTA e-posta gönderimi doğru yapılandırılmış.",
		HTML:    layout("E-posta ayarları çalışıyor", "<p>Bu bir deneme iletisidir. OGTA e-posta gönderimi doğru yapılandırılmış.</p>"),
	}
}

func button(link string, label string) string {
	return `<p style="margin:24px 0"><a href="` + html.EscapeString(link) + `" style="display:inline-block;padding:12px 22px;border-radius:10px;background:#5b5fc7;color:#ffffff;font-weight:600;text-decoration:none">` + html.EscapeString(label) + `</a></p>`
}

func layout(title string, body string) string {
	return `<!doctype html><html lang="tr"><body style="margin:0;padding:24px;background:#f4f3fd;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#1b1d3a">` +
		`<div style="max-width:520px;margin:0 auto;padding:28px;border-radius:16px;background:#ffffff;font-size:15px;line-height:1.6">` +
		`<p style="margin:0 0 4px;font-size:13px;font-weight:700;letter-spacing:.08em;color:#5b5fc7">OGTA</p>` +
		`<h1 style="margin:0 0 16px;font-size:20px">` + html.EscapeString(title) + `</h1>` + body +
		`</div></body></html>`
}
