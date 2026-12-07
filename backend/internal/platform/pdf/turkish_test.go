package pdf

import (
	"bytes"
	"regexp"
	"testing"
	"time"
)

func TestTurkishPDFTextEncodesTurkishLetters(t *testing.T) {
	got := turkishPDFText("ğĞşŞıİçÇöÖüÜ · ₺")
	want := "\xf0\xd0\xfe\xde\xfd\xdd\xe7\xc7\xf6\xd6\xfc\xdc \xb7 TL"
	if got != want {
		t.Fatalf("turkishPDFText = %q, want %q", got, want)
	}
}

func TestReportUsesTurkishEncoding(t *testing.T) {
	content, err := NewReportGenerator().GenerateAttendanceReportPDF(AttendanceReportInput{
		SchoolName:  "Özel Atlas Koleji",
		StudentName: "Şükrü Çağlar Işık",
		GeneratedAt: time.Date(2026, 12, 7, 10, 0, 0, 0, time.UTC),
	})
	if err != nil {
		t.Fatal(err)
	}
	if bytes.Contains(content, []byte("/Encoding /WinAnsiEncoding\n")) {
		t.Fatal("core fonts still reference plain WinAnsiEncoding")
	}
	match := regexp.MustCompile(`(\d+) 0 obj\s*<</Type /Encoding /BaseEncoding /WinAnsiEncoding /Differences \[208 /Gbreve`).FindSubmatch(content)
	if match == nil {
		t.Fatal("turkish encoding object missing")
	}
	if !bytes.Contains(content, []byte("/Encoding "+string(match[1])+" 0 R")) {
		t.Fatal("fonts do not reference the turkish encoding object")
	}
}

func TestTurkishGlyphWidthsUsedForMeasurement(t *testing.T) {
	p := newTurkishPDF("P", "pt", "A4")
	p.SetFont(reportFontFamily, "", 1000)
	if got := p.GetStringWidth(turkishPDFText("ğşı")); got != 556+500+278 {
		t.Fatalf("regular width = %v", got)
	}
	p.SetFont(reportFontFamily, "B", 1000)
	if got := p.GetStringWidth(turkishPDFText("ĞŞİ")); got != 778+667+278 {
		t.Fatalf("bold width = %v", got)
	}
}
