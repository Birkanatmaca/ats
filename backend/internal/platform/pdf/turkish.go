package pdf

import (
	"bytes"
	"encoding/json"
	"fmt"
	"regexp"
	"strings"
	"sync"

	"github.com/jung-kurt/gofpdf"
)

// Türkçe karakter desteği
//
// Raporlar PDF'in standart Type1 fontlarını (Helvetica ailesi) kullanır; böylece
// dosyaya font gömülmez ve çalışma zamanında dış bir dosyaya ihtiyaç duyulmaz.
// WinAnsiEncoding içinde ç ö ü Ç Ö Ü zaten vardır; ğ ş ı Ğ Ş İ yoktur. Bu yüzden
// fontlara /BaseEncoding /WinAnsiEncoding + /Differences içeren özel bir kodlama
// sözlüğü verilir ve Windows-1254 (Türkçe) kod sayfasındaki konumlar kullanılır:
//
//	0xD0 Ğ  0xDD İ  0xDE Ş  0xF0 ğ  0xFD ı  0xFE ş
//
// Bu konumlarda WinAnsi'de Ð Ý Þ ð ý þ bulunur; raporlarda kullanılmadıkları için
// yeniden atanmaları güvenlidir. Glif adları (gbreve, Scedilla, dotlessi ...) Adobe
// Glyph List'te tanımlı olduğundan Acrobat, Chrome (pdfium) ve macOS Preview
// karakterleri doğru çizer ve metin kopyalama/arama doğru Unicode döndürür.

// turkishDifferences, /Differences dizisinin içeriğidir (gofpdf biçiminde).
const turkishDifferences = "208 /Gbreve 221 /Idotaccent 222 /Scedilla 240 /gbreve 253 /dotlessi 254 /scedilla"

// reportFontFamily, raporlarda kullanılan font ailesidir (gofpdf'te Arial = Helvetica).
const reportFontFamily = "Helvetica"

// turkishGlyphWidths, Helvetica AFM dosyalarındaki glif genişlikleridir (1/1000 em).
// Normal ve Oblique aynı, Bold ve BoldOblique aynı metrikleri paylaşır.
var turkishGlyphWidths = map[bool]map[byte]int{
	false: {0xD0: 778, 0xDD: 278, 0xDE: 667, 0xF0: 556, 0xFD: 278, 0xFE: 500},
	true:  {0xD0: 778, 0xDD: 278, 0xDE: 667, 0xF0: 611, 0xFD: 278, 0xFE: 556},
}

var turkishFontStyles = []string{"", "B", "I", "BI"}

var (
	turkishFontDefsOnce sync.Once
	turkishFontDefs     map[string][]byte
	turkishFontDefsErr  error
)

// coreFontJSON, gofpdf'in gömülü Helvetica tanımıyla aynı alanları taşır.
type coreFontJSON struct {
	Tp   string
	Name string
	Up   int
	Ut   int
	Cw   []int
	Diff string
}

// buildTurkishFontDefs, her stil için Türkçe genişlikleri ve Differences bilgisini
// içeren font tanımlarını bir kez üretir. Temel genişlikler gofpdf'in kendi çekirdek
// font tablosundan okunur, yalnızca yeniden atanan 6 konum değiştirilir.
func buildTurkishFontDefs() (map[string][]byte, error) {
	names := map[string]string{
		"":   "Helvetica",
		"B":  "Helvetica-Bold",
		"I":  "Helvetica-Oblique",
		"BI": "Helvetica-BoldOblique",
	}
	out := make(map[string][]byte, len(turkishFontStyles))
	for _, style := range turkishFontStyles {
		probe := gofpdf.New("P", "pt", "A4", "")
		// 1000 pt boyutunda ve pt biriminde dize genişliği = glif genişliği.
		probe.SetFont(reportFontFamily, style, 1000)
		def := coreFontJSON{Tp: "Core", Name: names[style], Up: -100, Ut: 50, Cw: make([]int, 256), Diff: turkishDifferences}
		for code := 0; code < 256; code++ {
			def.Cw[code] = probe.GetStringSymbolWidth(string([]byte{byte(code)}))
		}
		if err := probe.Error(); err != nil {
			return nil, fmt.Errorf("pdf font metrics: %w", err)
		}
		for code, width := range turkishGlyphWidths[strings.Contains(style, "B")] {
			def.Cw[code] = width
		}
		raw, err := json.Marshal(def)
		if err != nil {
			return nil, err
		}
		out[style] = raw
	}
	return out, nil
}

// newTurkishPDF, Türkçe kodlamalı Helvetica fontları kayıtlı yeni bir belge döndürür.
// Metinler gofpdf'e verilmeden önce turkishPDFText ile kodlanmalıdır.
func newTurkishPDF(orientation, unit, size string) *gofpdf.Fpdf {
	turkishFontDefsOnce.Do(func() {
		turkishFontDefs, turkishFontDefsErr = buildTurkishFontDefs()
	})
	p := gofpdf.New(orientation, unit, size, "")
	if turkishFontDefsErr != nil {
		p.SetError(turkishFontDefsErr)
		return p
	}
	for _, style := range turkishFontStyles {
		// "helvetica" anahtarı ile kaydedilir; SetFont("Arial"/"Helvetica") bunları seçer.
		p.AddFontFromReader("helvetica", style, bytes.NewReader(turkishFontDefs[style]))
	}
	return p
}

// outputTurkishPDF, belgeyi üretir ve çekirdek font sözlüklerindeki sabit
// "/Encoding /WinAnsiEncoding" girdisini özel kodlama nesnesine yönlendirir.
// gofpdf çekirdek fontlar için Differences yazmadığından bu düzeltme gereklidir.
// Değişiklik aynı bayt uzunluğunda yapılır (boşlukla doldurulur), böylece xref
// tablosundaki ofsetler geçerli kalır.
func outputTurkishPDF(p *gofpdf.Fpdf) ([]byte, error) {
	buf := new(bytes.Buffer)
	if err := p.Output(buf); err != nil {
		return nil, fmt.Errorf("pdf generation failed: %w", err)
	}
	return patchTurkishEncoding(buf.Bytes())
}

var turkishEncodingObjRe = regexp.MustCompile(`(\d+) 0 obj\s*<</Type /Encoding /BaseEncoding /WinAnsiEncoding /Differences \[` + regexp.QuoteMeta(turkishDifferences) + `\]>>`)

func patchTurkishEncoding(content []byte) ([]byte, error) {
	match := turkishEncodingObjRe.FindSubmatch(content)
	if match == nil {
		// Hiç font kullanılmamışsa kodlama nesnesi de yoktur.
		if !bytes.Contains(content, []byte("/Type /Font")) {
			return content, nil
		}
		return nil, fmt.Errorf("pdf generation failed: turkish encoding object not found")
	}
	oldEntry := []byte("/Subtype /Type1\n/Encoding /WinAnsiEncoding")
	newEntry := []byte(fmt.Sprintf("/Subtype /Type1\n/Encoding %s 0 R", match[1]))
	if len(newEntry) > len(oldEntry) {
		return nil, fmt.Errorf("pdf generation failed: encoding reference too long")
	}
	newEntry = append(newEntry, bytes.Repeat([]byte(" "), len(oldEntry)-len(newEntry))...)
	return bytes.ReplaceAll(content, oldEntry, newEntry), nil
}

// turkishRuneBytes, WinAnsi'nin 0x80-0x9F aralığındaki karakterler ile Türkçe
// harflerin bayt karşılıklarıdır. 0xA0-0xFF arası Latin-1 ile aynıdır (Türkçe
// harflerle yeniden atanan 6 konum hariç).
var turkishRuneBytes = map[rune]byte{
	'Ğ': 0xD0, 'İ': 0xDD, 'Ş': 0xDE, 'ğ': 0xF0, 'ı': 0xFD, 'ş': 0xFE,
	'€': 0x80, '‚': 0x82, 'ƒ': 0x83, '„': 0x84, '…': 0x85, '†': 0x86, '‡': 0x87,
	'ˆ': 0x88, '‰': 0x89, 'Š': 0x8A, '‹': 0x8B, 'Œ': 0x8C, 'Ž': 0x8E,
	'‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97,
	'˜': 0x98, '™': 0x99, 'š': 0x9A, '›': 0x9B, 'œ': 0x9C, 'ž': 0x9E, 'Ÿ': 0x9F,
}

// turkishRuneFallbacks, kodlamada karşılığı olmayan karakterler için yaklaşık yazımlardır.
var turkishRuneFallbacks = map[rune]string{
	0x00D0: "D", 0x00DD: "Y", 0x00DE: "Th", 0x00F0: "d", 0x00FD: "y", 0x00FE: "th",
	0x20BA: "TL", 0x2212: "-", 0x2010: "-", 0x2011: "-", 0x2192: "->", 0x2190: "<-", 0x2265: ">=", 0x2264: "<=",
	0x2713: "+", 0x2714: "+", 0x2717: "x",
	0x00A0: " ", 0x202F: " ", 0x2009: " ", 0x200B: "", 0xFEFF: "",
}

// turkishPDFText, UTF-8 metni raporlarda kullanılan Türkçe Helvetica kodlamasına çevirir.
func turkishPDFText(value string) string {
	var out strings.Builder
	out.Grow(len(value))
	for _, r := range value {
		if b, ok := turkishRuneBytes[r]; ok {
			out.WriteByte(b)
			continue
		}
		if fallback, ok := turkishRuneFallbacks[r]; ok {
			out.WriteString(fallback)
			continue
		}
		switch {
		case r == '\n' || r == '\t':
			out.WriteByte(byte(r))
		case r == '\r':
			// gofpdf satır sonlarını \n ile işler.
		case r >= 0x20 && r < 0x7F:
			out.WriteByte(byte(r))
		case r >= 0xA0 && r <= 0xFF:
			out.WriteByte(byte(r))
		default:
			out.WriteByte('?')
		}
	}
	return out.String()
}
