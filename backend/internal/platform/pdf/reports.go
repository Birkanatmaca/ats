package pdf

import (
	"fmt"
	"sort"
	"strings"
	"time"

	"github.com/jung-kurt/gofpdf"
)

type AttendanceReportInput struct {
	SchoolName   string
	StudentName  string
	StudentID    string
	SchoolNumber string
	ClassName    string
	GeneratedAt  time.Time
	Present      int
	Absent       int
	Late         int
	Excused      int
	Records      []AttendanceRecordRow
}

type AttendanceRecordRow struct {
	Date        string
	SubjectName string
	ClassName   string
	Status      string
}

type BillingReceiptInput struct {
	SchoolName      string
	StudentName     string
	SchoolNumber    string
	ClassName       string
	ReceiptNo       string
	GeneratedAt     time.Time
	PlanName        string
	InstallmentID   string
	InstallmentDue  string
	InstallmentCost float64
	PaymentID       string
	PaymentAmount   float64
	PaymentMethod   string
	PaidAt          time.Time
	Note            string
	Currency        string
	RecordedBy      string
}

type GuidanceCaseSummaryInput struct {
	SchoolName  string
	GeneratedAt time.Time
	CaseID      string
	StudentName string
	ClassName   string
	OwnerName   string
	Title       string
	Status      string
	Priority    string
	Sensitivity string
	OpenedAt    time.Time
	ClosedAt    *time.Time
	Summary     string
	Timeline    []GuidanceTimelineRow
}

type GuidanceTimelineRow struct {
	Date      time.Time
	Type      string
	Title     string
	Body      string
	ActorName string
}

type StudentDevelopmentReportInput struct {
	SchoolName      string
	GeneratedAt     time.Time
	StudentName     string
	StudentID       string
	SchoolNumber    string
	ClassName       string
	AveragePercent  float64
	AssessmentCount int
	Subjects        []AcademicSubjectRow
	RecentResults   []AcademicResultRow
	Outcomes        []AcademicOutcomeRow
	SupportSignals  []string
	AIWeeklySummary string
	Attendance      AttendanceReportInput
	CounselorNote   string
	TeacherNote     string
}

type AcademicSubjectRow struct {
	SubjectName     string
	AveragePercent  float64
	AssessmentCount int
	Trend           string
	NeedsSupport    bool
}

type AcademicResultRow struct {
	Date           string
	AssessmentName string
	SubjectName    string
	Score          float64
	MaxScore       float64
	Percent        float64
	Note           string
}

type AcademicOutcomeRow struct {
	SubjectName  string
	OutcomeCode  string
	OutcomeTitle string
	Status       string
	Evidence     string
}

type ServiceTripReportInput struct {
	SchoolName    string
	GeneratedAt   time.Time
	TripID        string
	RouteName     string
	DriverName    string
	Direction     string
	Status        string
	StartedAt     time.Time
	EndedAt       *time.Time
	LastSeenAt    *time.Time
	LocationCount int
	EventCount    int
	Timeline      []ServiceTimelineRow
}

type ServiceTimelineRow struct {
	Date        time.Time
	Type        string
	Description string
}

func (g *ReportGenerator) GenerateAttendanceReportPDF(input AttendanceReportInput) ([]byte, error) {
	doc := newReportDoc(input.SchoolName, "Devamsızlık Raporu", input.GeneratedAt)
	doc.keyValueGrid([][2]string{
		{"Öğrenci", input.StudentName},
		{"Okul No", input.SchoolNumber},
		{"Sınıf", input.ClassName},
		{"Öğrenci ID", input.StudentID},
	})
	doc.section("Özet")
	doc.table([]string{"Geldi", "Devamsız", "Geç", "Mazeretli"}, [][]string{{
		fmt.Sprint(input.Present),
		fmt.Sprint(input.Absent),
		fmt.Sprint(input.Late),
		fmt.Sprint(input.Excused),
	}}, []float64{42, 42, 42, 42})
	doc.section("Kayıtlar")
	rows := make([][]string, 0, len(input.Records))
	for _, item := range input.Records {
		rows = append(rows, []string{item.Date, item.SubjectName, item.ClassName, statusLabel(item.Status)})
	}
	if len(rows) == 0 {
		doc.paragraph("Kayıt bulunmuyor.")
	} else {
		doc.table([]string{"Tarih", "Ders", "Sınıf", "Durum"}, rows, []float64{32, 58, 50, 40})
	}
	return doc.bytes()
}

func (g *ReportGenerator) GenerateBillingReceiptPDF(input BillingReceiptInput) ([]byte, error) {
	doc := newReportDoc(input.SchoolName, "Tahsilat Makbuzu", input.GeneratedAt)
	doc.keyValueGrid([][2]string{
		{"Makbuz No", input.ReceiptNo},
		{"Öğrenci", input.StudentName},
		{"Okul No", input.SchoolNumber},
		{"Sınıf", input.ClassName},
		{"Ödeme Tarihi", formatDateTime(input.PaidAt)},
		{"Yöntem", paymentMethodLabel(input.PaymentMethod)},
	})
	doc.section("Ödeme Detayı")
	doc.table([]string{"Plan", "Taksit Vadesi", "Taksit Tutarı", "Ödenen", "Para Birimi"}, [][]string{{
		input.PlanName,
		input.InstallmentDue,
		money(input.InstallmentCost),
		money(input.PaymentAmount),
		emptyDefault(input.Currency, "TRY"),
	}}, []float64{48, 36, 34, 34, 28})
	doc.keyValueGrid([][2]string{
		{"Ödeme ID", input.PaymentID},
		{"Taksit ID", input.InstallmentID},
		{"Kaydeden", input.RecordedBy},
	})
	if strings.TrimSpace(input.Note) != "" {
		doc.section("Not")
		doc.paragraph(input.Note)
	}
	return doc.bytes()
}

func (g *ReportGenerator) GenerateGuidanceCaseSummaryPDF(input GuidanceCaseSummaryInput) ([]byte, error) {
	doc := newReportDoc(input.SchoolName, "Rehberlik Vaka Özeti", input.GeneratedAt)
	closedAt := ""
	if input.ClosedAt != nil {
		closedAt = formatDateTime(*input.ClosedAt)
	}
	doc.keyValueGrid([][2]string{
		{"Vaka", input.Title},
		{"Öğrenci", input.StudentName},
		{"Sınıf", input.ClassName},
		{"Sorumlu", input.OwnerName},
		{"Durum", guidanceStatusLabel(input.Status)},
		{"Öncelik", priorityLabel(input.Priority)},
		{"Açılış", formatDateTime(input.OpenedAt)},
		{"Kapanış", closedAt},
	})
	doc.section("Özet")
	doc.paragraph(input.Summary)
	doc.section("Zaman Çizelgesi")
	rows := make([][]string, 0, len(input.Timeline))
	for _, item := range input.Timeline {
		body := strings.TrimSpace(item.Body)
		if len([]rune(body)) > 120 {
			body = string([]rune(body)[:120]) + "..."
		}
		rows = append(rows, []string{formatDateTime(item.Date), guidanceEventTypeLabel(item.Type), item.Title, body})
	}
	if len(rows) == 0 {
		doc.paragraph("Zaman çizelgesi kaydı yok.")
	} else {
		doc.table([]string{"Tarih", "Tür", "Başlık", "İçerik"}, rows, []float64{34, 30, 48, 70})
	}
	return doc.bytes()
}

func (g *ReportGenerator) GenerateStudentDevelopmentReportPDF(input StudentDevelopmentReportInput) ([]byte, error) {
	doc := newReportDoc(input.SchoolName, "Öğrenci Gelişim Raporu", input.GeneratedAt)
	doc.keyValueGrid([][2]string{
		{"Öğrenci", input.StudentName},
		{"Okul No", input.SchoolNumber},
		{"Sınıf", input.ClassName},
		{"Değerlendirme Sayısı", fmt.Sprint(input.AssessmentCount)},
		{"Akademik Ortalama", percentText(input.AveragePercent)},
		{"Devamsızlık", fmt.Sprintf("%d devamsız, %d geç", input.Attendance.Absent, input.Attendance.Late)},
	})
	doc.section("Ders Bazlı Özet")
	subjectRows := make([][]string, 0, len(input.Subjects))
	for _, item := range input.Subjects {
		support := "Hayır"
		if item.NeedsSupport {
			support = "Evet"
		}
		subjectRows = append(subjectRows, []string{item.SubjectName, percentText(item.AveragePercent), fmt.Sprint(item.AssessmentCount), trendLabel(item.Trend), support})
	}
	if len(subjectRows) == 0 {
		doc.paragraph("Akademik ders özeti bulunmuyor.")
	} else {
		doc.table([]string{"Ders", "Ortalama", "Ölçüm", "Eğilim", "Destek"}, subjectRows, []float64{56, 32, 26, 34, 30})
	}
	doc.section("Son Sonuçlar")
	resultRows := make([][]string, 0, len(input.RecentResults))
	for _, item := range input.RecentResults {
		resultRows = append(resultRows, []string{item.Date, item.SubjectName, item.AssessmentName, fmt.Sprintf("%.1f/%.1f", item.Score, item.MaxScore), percentText(item.Percent)})
	}
	if len(resultRows) == 0 {
		doc.paragraph("Sonuç kaydı bulunmuyor.")
	} else {
		doc.table([]string{"Tarih", "Ders", "Ölçüm", "Puan", "%"}, resultRows, []float64{28, 42, 54, 28, 24})
	}
	if len(input.SupportSignals) > 0 {
		doc.section("Destek Sinyalleri")
		doc.bullets(input.SupportSignals)
	}
	if strings.TrimSpace(input.AIWeeklySummary) != "" {
		doc.section("Haftalık Özet")
		doc.paragraph(input.AIWeeklySummary)
	}
	if strings.TrimSpace(input.TeacherNote) != "" || strings.TrimSpace(input.CounselorNote) != "" {
		doc.section("Notlar")
		if strings.TrimSpace(input.TeacherNote) != "" {
			doc.paragraph("Öğretmen Notu: " + input.TeacherNote)
		}
		if strings.TrimSpace(input.CounselorNote) != "" {
			doc.paragraph("Rehberlik Notu: " + input.CounselorNote)
		}
	}
	return doc.bytes()
}

func (g *ReportGenerator) GenerateServiceTripReportPDF(input ServiceTripReportInput) ([]byte, error) {
	doc := newReportDoc(input.SchoolName, "Servis Raporu", input.GeneratedAt)
	endedAt := ""
	if input.EndedAt != nil {
		endedAt = formatDateTime(*input.EndedAt)
	}
	lastSeen := ""
	if input.LastSeenAt != nil {
		lastSeen = formatDateTime(*input.LastSeenAt)
	}
	doc.keyValueGrid([][2]string{
		{"Sefer", input.TripID},
		{"Rota", input.RouteName},
		{"Şoför", input.DriverName},
		{"Yön", directionLabel(input.Direction)},
		{"Durum", tripStatusLabel(input.Status)},
		{"Başlangıç", formatDateTime(input.StartedAt)},
		{"Bitiş", endedAt},
		{"Son Konum", lastSeen},
		{"Konum Sayısı", fmt.Sprint(input.LocationCount)},
		{"Olay Sayısı", fmt.Sprint(input.EventCount)},
	})
	doc.section("Zaman Çizelgesi")
	rows := make([][]string, 0, len(input.Timeline))
	sort.Slice(input.Timeline, func(i, j int) bool {
		return input.Timeline[i].Date.After(input.Timeline[j].Date)
	})
	for _, item := range input.Timeline {
		rows = append(rows, []string{formatDateTime(item.Date), serviceTimelineTypeLabel(item.Type), item.Description})
	}
	if len(rows) == 0 {
		doc.paragraph("Sefer zaman çizelgesi kaydı yok.")
	} else {
		doc.table([]string{"Tarih", "Tür", "Açıklama"}, rows, []float64{38, 36, 106})
	}
	return doc.bytes()
}

type reportDoc struct {
	pdf *gofpdf.Fpdf
	tr  func(string) string
}

func newReportDoc(schoolName, title string, generatedAt time.Time) *reportDoc {
	if generatedAt.IsZero() {
		generatedAt = time.Now()
	}
	p := newTurkishPDF("P", "mm", "A4")
	p.SetMargins(14, 14, 14)
	p.SetAutoPageBreak(true, 16)
	p.AddPage()
	p.SetFont(reportFontFamily, "B", 15)
	doc := &reportDoc{pdf: p, tr: turkishPDFText}
	doc.cell(0, 8, emptyDefault(schoolName, "OGTA"))
	p.Ln(9)
	p.SetFont(reportFontFamily, "B", 13)
	doc.cell(0, 8, title)
	p.Ln(7)
	p.SetFont(reportFontFamily, "", 9)
	doc.cell(0, 6, "Oluşturma: "+formatDateTime(generatedAt))
	p.Ln(9)
	doc.line()
	return doc
}

func (d *reportDoc) section(title string) {
	d.pdf.Ln(4)
	d.pdf.SetFont(reportFontFamily, "B", 11)
	d.cell(0, 7, title)
	d.pdf.Ln(8)
}

func (d *reportDoc) paragraph(text string) {
	d.pdf.SetFont(reportFontFamily, "", 9)
	d.pdf.MultiCell(182, 5, d.tr(emptyDefault(text, "-")), "", "L", false)
	d.pdf.Ln(2)
}

func (d *reportDoc) bullets(items []string) {
	d.pdf.SetFont(reportFontFamily, "", 9)
	for _, item := range items {
		d.pdf.MultiCell(182, 5, d.tr("- "+item), "", "L", false)
	}
	d.pdf.Ln(2)
}

// keyValueGrid, etiket/değer çiftlerini iki sütunlu bir ızgarada yazar. Etiket
// genişliği en uzun etikete göre ölçülür (etiket ile değer üst üste binmez);
// uzun değerler kendi sütunu içinde alt satıra kaydırılır.
func (d *reportDoc) keyValueGrid(items [][2]string) {
	const (
		columnWidth = 91.0
		lineHeight  = 4.5
		minLabel    = 22.0
		maxLabel    = 42.0
	)
	d.pdf.SetFont(reportFontFamily, "B", 8)
	labelWidth := minLabel
	for _, item := range items {
		if w := d.pdf.GetStringWidth(d.tr(item[0]+":")) + 2; w > labelWidth {
			labelWidth = w
		}
	}
	if labelWidth > maxLabel {
		labelWidth = maxLabel
	}
	valueWidth := columnWidth - labelWidth - 1
	left := d.pdf.GetX()
	for start := 0; start < len(items); start += 2 {
		end := start + 2
		if end > len(items) {
			end = len(items)
		}
		pair := items[start:end]
		// Satır yüksekliği, çiftteki en çok satıra yayılan etiket/değere göre belirlenir.
		maxLines := 1
		for _, item := range pair {
			d.pdf.SetFont(reportFontFamily, "B", 8)
			if n := len(d.pdf.SplitLines([]byte(d.tr(item[0]+":")), labelWidth)); n > maxLines {
				maxLines = n
			}
			d.pdf.SetFont(reportFontFamily, "", 8)
			if n := len(d.pdf.SplitLines([]byte(d.tr(emptyDefault(item[1], "-"))), valueWidth)); n > maxLines {
				maxLines = n
			}
		}
		height := float64(maxLines)*lineHeight + 1.5
		if d.pdf.GetY()+height > 281 {
			d.pdf.AddPage()
		}
		y := d.pdf.GetY()
		for index, item := range pair {
			x := left + float64(index)*(columnWidth+1)
			d.pdf.SetXY(x, y)
			d.pdf.SetFont(reportFontFamily, "B", 8)
			d.pdf.MultiCell(labelWidth, lineHeight, d.tr(item[0]+":"), "", "L", false)
			d.pdf.SetXY(x+labelWidth, y)
			d.pdf.SetFont(reportFontFamily, "", 8)
			d.pdf.MultiCell(valueWidth, lineHeight, d.tr(emptyDefault(item[1], "-")), "", "L", false)
		}
		d.pdf.SetXY(left, y+height)
	}
	d.pdf.Ln(2)
}

func (d *reportDoc) table(headers []string, rows [][]string, widths []float64) {
	d.pdf.SetFont(reportFontFamily, "B", 8)
	d.pdf.SetFillColor(238, 242, 247)
	for index, header := range headers {
		d.pdf.CellFormat(widths[index], 7, d.tr(header), "1", 0, "L", true, 0, "")
	}
	d.pdf.Ln(-1)
	d.pdf.SetFont(reportFontFamily, "", 8)
	for _, row := range rows {
		maxLines := 1
		for index, value := range row {
			lines := d.pdf.SplitLines([]byte(d.tr(emptyDefault(value, "-"))), widths[index]-2)
			if len(lines) > maxLines {
				maxLines = len(lines)
			}
		}
		height := float64(maxLines)*4 + 2
		if d.pdf.GetY()+height > 281 {
			d.pdf.AddPage()
		}
		x := d.pdf.GetX()
		y := d.pdf.GetY()
		for index, value := range row {
			d.pdf.Rect(x, y, widths[index], height, "")
			d.pdf.SetXY(x+1, y+1)
			d.pdf.MultiCell(widths[index]-2, 4, d.tr(emptyDefault(value, "-")), "", "L", false)
			x += widths[index]
			d.pdf.SetXY(x, y)
		}
		d.pdf.SetXY(14, y+height)
	}
	d.pdf.Ln(3)
}

func (d *reportDoc) line() {
	d.pdf.SetDrawColor(226, 232, 240)
	d.pdf.Line(14, d.pdf.GetY(), 196, d.pdf.GetY())
	d.pdf.Ln(3)
}

func (d *reportDoc) cell(w, h float64, text string) {
	d.pdf.Cell(w, h, d.tr(text))
}

func (d *reportDoc) bytes() ([]byte, error) {
	return outputTurkishPDF(d.pdf)
}

func emptyDefault(value, fallback string) string {
	if strings.TrimSpace(value) == "" {
		return fallback
	}
	return value
}

func formatDateTime(value time.Time) string {
	if value.IsZero() {
		return "-"
	}
	return value.Format("02.01.2006 15:04")
}

func money(value float64) string {
	return fmt.Sprintf("%.2f", value)
}

// percentText, yüzdeyi Türkçe yazım kuralına göre ("%85.0") biçimlendirir.
func percentText(value float64) string {
	return fmt.Sprintf("%%%.1f", value)
}

func statusLabel(value string) string {
	switch value {
	case "present":
		return "Geldi"
	case "absent":
		return "Devamsız"
	case "late":
		return "Geç"
	case "excused":
		return "Mazeretli"
	case "unknown":
		return "Belirsiz"
	default:
		return emptyDefault(value, "-")
	}
}

func paymentMethodLabel(value string) string {
	switch value {
	case "cash":
		return "Nakit"
	case "bank_transfer":
		return "Banka Havalesi"
	case "card":
		return "Kart"
	case "other":
		return "Diğer"
	default:
		return emptyDefault(value, "-")
	}
}

// guidanceStatusLabel, web panelindeki caseStatusLabel ile aynı etiketleri kullanır.
func guidanceStatusLabel(value string) string {
	switch value {
	case "open":
		return "Açık"
	case "monitoring":
		return "İzleniyor"
	case "closed":
		return "Kapalı"
	default:
		return emptyDefault(value, "-")
	}
}

func priorityLabel(value string) string {
	switch value {
	case "low":
		return "Düşük"
	case "medium":
		return "Orta"
	case "high":
		return "Yüksek"
	case "critical":
		return "Kritik"
	default:
		return emptyDefault(value, "-")
	}
}

// guidanceEventTypeLabel, vaka zaman çizelgesindeki olay ve not türlerini
// web panelindeki etiketlerle (caseEventTypeLabel, guidanceNoteTypes) eşler.
func guidanceEventTypeLabel(value string) string {
	switch value {
	case "note":
		return "Not"
	case "meeting":
		return "Görüşme"
	case "plan":
		return "Plan"
	case "risk":
		return "Risk"
	case "status_change":
		return "Durum"
	case "file":
		return "Dosya"
	case "follow_up":
		return "Takip"
	case "parent_contact":
		return "Veli görüşmesi"
	case "observation":
		return "Gözlem"
	case "report":
		return "İzleme raporu"
	default:
		return emptyDefault(value, "-")
	}
}

// trendLabel, web panelindeki (PrincipalAcademicPage) eğilim etiketleriyle aynıdır.
func trendLabel(value string) string {
	switch value {
	case "up", "rising":
		return "Yükseliyor"
	case "down", "falling":
		return "Düşüyor"
	case "stable", "flat":
		return "Stabil"
	case "not_enough_data", "":
		return "Veri bekliyor"
	default:
		return "Veri bekliyor"
	}
}

func directionLabel(value string) string {
	switch value {
	case "morning":
		return "Sabah"
	case "evening":
		return "Akşam"
	case "both":
		return "Çift Yön"
	default:
		return emptyDefault(value, "-")
	}
}

func tripStatusLabel(value string) string {
	switch value {
	case "active":
		return "Aktif"
	case "completed":
		return "Tamamlandı"
	case "canceled":
		return "İptal"
	default:
		return emptyDefault(value, "-")
	}
}

func serviceTimelineTypeLabel(value string) string {
	switch value {
	case "location":
		return "Konum"
	case "event":
		return "Olay"
	default:
		return emptyDefault(value, "-")
	}
}
