package scheduling

import (
	"strings"
	"testing"
	"time"
)

func TestGenerateWeekSlotsNeverOverlap(t *testing.T) {
	cfg := DefaultSlotConfig()
	slots := GenerateWeekSlots(cfg)
	if len(slots) != len(cfg.Days)*cfg.LessonsPerDay {
		t.Fatalf("beklenen slot sayısı %d, gelen %d", len(cfg.Days)*cfg.LessonsPerDay, len(slots))
	}
	for i := 0; i < len(slots); i++ {
		if slots[i].EndMin-slots[i].StartMin != cfg.LessonMinutes {
			t.Fatalf("ders süresi hatalı: %+v", slots[i])
		}
		for j := i + 1; j < len(slots); j++ {
			if slots[i].DayOfWeek == slots[j].DayOfWeek && IntervalsOverlap(slots[i].StartMin, slots[i].EndMin, slots[j].StartMin, slots[j].EndMin) {
				t.Fatalf("slotlar çakışıyor: %+v / %+v", slots[i], slots[j])
			}
		}
	}
}

func TestGenerateWeekSlotsRespectsBreakAndLunch(t *testing.T) {
	cfg := SlotConfig{Days: []int{1}, DayStartMinutes: 8 * 60, LessonMinutes: 40, BreakMinutes: 10, LessonsPerDay: 6, LunchAfterLesson: 3, LunchMinutes: 45}
	slots := GenerateWeekSlots(cfg)
	want := []string{"08:00-08:40", "08:50-09:30", "09:40-10:20", "11:05-11:45", "11:55-12:35", "12:45-13:25"}
	if len(slots) != len(want) {
		t.Fatalf("beklenen %d slot, gelen %d", len(want), len(slots))
	}
	for i, slot := range slots {
		if got := slot.Start + "-" + slot.End; got != want[i] {
			t.Fatalf("slot %d: beklenen %s, gelen %s", i+1, want[i], got)
		}
	}
	// Varsayılan yapı 08:00-15:00 öğretmen müsaitliği içinde bitmeli.
	def := GenerateWeekSlots(DefaultSlotConfig())
	if last := def[len(def)-1]; last.EndMin > 15*60 {
		t.Fatalf("son ders 15:00'i aşıyor: %s", last.End)
	}
}

func TestSlotLoadSpreadsLessonsAcrossAllDays(t *testing.T) {
	slots := GenerateWeekSlots(DefaultSlotConfig())
	load := NewSlotLoad()
	busy := map[string]bool{}
	perDay := map[int]int{}
	// 5 ders x 5 saat = 25 saat; her gün 5 ders düşmeli.
	for _, subject := range []string{"MAT", "TRK", "FEN", "SOS", "ING"} {
		for h := 0; h < 5; h++ {
			for _, slot := range load.OrderSlotsForClass(slots, "5a", subject) {
				key := slot.Start + string(rune('0'+slot.DayOfWeek))
				if busy[key] {
					continue
				}
				busy[key] = true
				load.Add("5a", subject, slot.DayOfWeek)
				perDay[slot.DayOfWeek]++
				break
			}
		}
	}
	for day := 1; day <= 5; day++ {
		if perDay[day] != 5 {
			t.Fatalf("dersler günlere eşit dağılmadı: %v", perDay)
		}
	}
}

func TestDraftScheduleNameHasNoDraftWord(t *testing.T) {
	name := DraftScheduleName(time.Date(2026, 12, 7, 10, 0, 0, 0, time.UTC), 3)
	if name != "Ders Programı — 07.12.2026 (v3)" || strings.Contains(name, "Taslak") {
		t.Fatalf("beklenmeyen ad: %s", name)
	}
}
