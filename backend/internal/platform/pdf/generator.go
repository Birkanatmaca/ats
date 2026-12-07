package pdf

import (
	"fmt"
	"time"

	"github.com/google/uuid"
)

// ReportGenerator produces PDF documents from structured data
type ReportGenerator struct{}

// GuidanceNoteInput defines data for generating guidance note PDF
type GuidanceNoteInput struct {
	StudentName     string
	StudentID       string
	SchoolName      string
	DateCreated     time.Time
	CounselorName   string
	Title           string
	Content         string
	Confidentiality string // "public", "staff", "restricted"
}

// StudentProgressInput defines data for generating progress report PDF
type StudentProgressInput struct {
	StudentName     string
	StudentID       string
	SchoolName      string
	PeriodStartDate time.Time
	PeriodEndDate   time.Time
	Subjects        []SubjectGrade
	BehaviorNotes   string
	Summary         string
}

type SubjectGrade struct {
	SubjectName string
	Grade       string
	Teacher     string
}

// NewReportGenerator creates a new PDF report generator
func NewReportGenerator() *ReportGenerator {
	return &ReportGenerator{}
}

// GenerateGuidanceNotePDF creates a PDF from guidance note data
func (g *ReportGenerator) GenerateGuidanceNotePDF(input GuidanceNoteInput) ([]byte, error) {
	pdf := newTurkishPDF("P", "mm", "A4")
	tr := turkishPDFText
	pdf.AddPage()
	pdf.SetFont(reportFontFamily, "B", 16)

	// Header
	pdf.Cell(190, 10, tr(input.SchoolName))
	pdf.Ln(15)

	// Title
	pdf.SetFont(reportFontFamily, "B", 14)
	pdf.Cell(190, 10, tr("Rehberlik Notu"))
	pdf.Ln(10)

	// Student info
	pdf.SetFont(reportFontFamily, "", 11)
	pdf.Cell(95, 8, tr(fmt.Sprintf("Öğrenci: %s", input.StudentName)))
	pdf.Cell(95, 8, tr(fmt.Sprintf("Tarih: %s", input.DateCreated.Format("02.01.2006"))))
	pdf.Ln(10)

	pdf.Cell(95, 8, tr(fmt.Sprintf("Kimlik No: %s", input.StudentID)))
	pdf.Cell(95, 8, tr(fmt.Sprintf("Rehber: %s", input.CounselorName)))
	pdf.Ln(15)

	// Content
	pdf.SetFont(reportFontFamily, "", 10)
	pdf.MultiCell(190, 5, tr(input.Content), "", "L", false)
	pdf.Ln(10)

	// Footer
	pdf.SetFont(reportFontFamily, "I", 9)
	pdf.Cell(190, 8, tr("Gizlilik Seviyesi: "+confidentialityLabel(input.Confidentiality)))

	// Belgeyi üret (Türkçe kodlama düzeltmesiyle)
	return outputTurkishPDF(pdf)
}

// GenerateProgressReportPDF creates a PDF from student progress data
func (g *ReportGenerator) GenerateProgressReportPDF(input StudentProgressInput) ([]byte, error) {
	pdf := newTurkishPDF("P", "mm", "A4")
	tr := turkishPDFText
	pdf.AddPage()

	// Header
	pdf.SetFont(reportFontFamily, "B", 16)
	pdf.Cell(190, 10, tr(input.SchoolName))
	pdf.Ln(15)

	// Title
	pdf.SetFont(reportFontFamily, "B", 14)
	pdf.Cell(190, 10, tr("Dönemlik Başarı Raporu"))
	pdf.Ln(10)

	// Student info
	pdf.SetFont(reportFontFamily, "", 11)
	pdf.Cell(95, 8, tr(fmt.Sprintf("Öğrenci: %s", input.StudentName)))
	pdf.Cell(95, 8, tr(fmt.Sprintf("Kimlik: %s", input.StudentID)))
	pdf.Ln(10)

	pdf.Cell(190, 8, tr(fmt.Sprintf("Dönem: %s - %s",
		input.PeriodStartDate.Format("02.01.2006"),
		input.PeriodEndDate.Format("02.01.2006"))))
	pdf.Ln(15)

	// Grades table
	pdf.SetFont(reportFontFamily, "B", 10)
	pdf.Cell(60, 8, tr("Ders"))
	pdf.Cell(40, 8, tr("Not"))
	pdf.Cell(90, 8, tr("Öğretmen"))
	pdf.Ln(10)

	pdf.SetFont(reportFontFamily, "", 10)
	for _, sg := range input.Subjects {
		pdf.Cell(60, 8, tr(sg.SubjectName))
		pdf.Cell(40, 8, tr(sg.Grade))
		pdf.Cell(90, 8, tr(sg.Teacher))
		pdf.Ln(8)
	}

	pdf.Ln(8)

	// Behavior notes
	pdf.SetFont(reportFontFamily, "B", 10)
	pdf.Cell(190, 8, tr("Davranış Notları:"))
	pdf.Ln(8)

	pdf.SetFont(reportFontFamily, "", 10)
	pdf.MultiCell(190, 5, tr(input.BehaviorNotes), "", "L", false)
	pdf.Ln(10)

	// Summary
	pdf.SetFont(reportFontFamily, "B", 10)
	pdf.Cell(190, 8, tr("Özet:"))
	pdf.Ln(8)

	pdf.SetFont(reportFontFamily, "", 10)
	pdf.MultiCell(190, 5, tr(input.Summary), "", "L", false)

	// Belgeyi üret (Türkçe kodlama düzeltmesiyle)
	return outputTurkishPDF(pdf)
}

// confidentialityLabel, gizlilik seviyesi kodunu Türkçe etikete çevirir.
func confidentialityLabel(value string) string {
	switch value {
	case "public":
		return "Genel"
	case "staff":
		return "Personel"
	case "restricted":
		return "Kısıtlı"
	default:
		return emptyDefault(value, "-")
	}
}

// GenerateReportMetadata creates metadata for a generated PDF
func GenerateReportMetadata(reportType, title, resourceType, resourceID string) map[string]interface{} {
	return map[string]interface{}{
		"reportType":      reportType,
		"reportTitle":     title,
		"generatedAt":     time.Now(),
		"generatedBy":     "system",
		"resourceType":    resourceType,
		"resourceID":      resourceID,
		"documentID":      uuid.New().String(),
		"version":         "1.0",
		"confidentiality": "staff",
	}
}
