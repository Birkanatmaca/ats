package scheduling

import (
	"fmt"
	"sort"
	"time"
)

// DraftScheduleName, üretilen/klonlanan taslaklar için kalıcı Türkçe program adı üretir.
// Ad yayınlandıktan sonra da kullanıldığından "Taslak" kelimesi içermez.
func DraftScheduleName(now time.Time, version int) string {
	return fmt.Sprintf("Ders Programı — %s (v%d)", now.Format("02.01.2006"), version)
}

// SlotConfig, okul gününün ders saati yapısını tanımlar.
type SlotConfig struct {
	Days             []int // ISO gün numaraları (1=Pazartesi)
	DayStartMinutes  int   // ilk dersin başlangıcı (gece yarısından itibaren dakika)
	LessonMinutes    int   // ders süresi
	BreakMinutes     int   // teneffüs süresi
	LessonsPerDay    int   // günlük ders sayısı
	LunchAfterLesson int   // kaçıncı dersten sonra öğle arası verilir (0 = yok)
	LunchMinutes     int   // öğle arası süresi
}

// DefaultSlotConfig: 08:00 başlangıç, 40 dk ders, 10 dk teneffüs, günde 7 ders, 4. dersten sonra 40 dk öğle arası.
// Son ders 14:10'da biter; varsayılan öğretmen müsaitliği (08:00-15:00) içinde kalır.
func DefaultSlotConfig() SlotConfig {
	return SlotConfig{
		Days:             []int{1, 2, 3, 4, 5},
		DayStartMinutes:  8 * 60,
		LessonMinutes:    40,
		BreakMinutes:     10,
		LessonsPerDay:    7,
		LunchAfterLesson: 4,
		LunchMinutes:     40,
	}
}

// Slot, haftalık programdaki tek bir ders saatidir.
type Slot struct {
	DayOfWeek int
	Period    int // 1'den başlayan ders sırası
	Start     string
	End       string
	StartMin  int
	EndMin    int
}

// GenerateWeekSlots, birbiriyle asla çakışmayan haftalık ders saatlerini üretir.
// Günler sırayla, her gün içinde dersler kronolojik sıradadır.
func GenerateWeekSlots(cfg SlotConfig) []Slot {
	if cfg.LessonMinutes <= 0 || cfg.LessonsPerDay <= 0 {
		return nil
	}
	if cfg.BreakMinutes < 0 {
		cfg.BreakMinutes = 0
	}
	if cfg.LunchMinutes < 0 {
		cfg.LunchMinutes = 0
	}
	slots := make([]Slot, 0, len(cfg.Days)*cfg.LessonsPerDay)
	for _, day := range cfg.Days {
		cursor := cfg.DayStartMinutes
		for period := 1; period <= cfg.LessonsPerDay; period++ {
			end := cursor + cfg.LessonMinutes
			if end > 24*60 {
				break
			}
			slots = append(slots, Slot{
				DayOfWeek: day,
				Period:    period,
				Start:     minutesToClock(cursor),
				End:       minutesToClock(end),
				StartMin:  cursor,
				EndMin:    end,
			})
			cursor = end
			if period == cfg.LessonsPerDay {
				break
			}
			if cfg.LunchAfterLesson > 0 && period == cfg.LunchAfterLesson {
				cursor += cfg.LunchMinutes
			} else {
				cursor += cfg.BreakMinutes
			}
		}
	}
	return slots
}

func minutesToClock(total int) string {
	return fmt.Sprintf("%02d:%02d", total/60, total%60)
}

// SlotLoad, dağıtım için bir sınıfın gün bazlı ders yükünü ve aynı dersin hangi günlerde olduğunu tutar.
type SlotLoad struct {
	dayCount     map[string]map[int]int
	subjectOnDay map[string]map[int]int
}

func NewSlotLoad() *SlotLoad {
	return &SlotLoad{dayCount: map[string]map[int]int{}, subjectOnDay: map[string]map[int]int{}}
}

func (l *SlotLoad) Add(classID, subjectID string, day int) {
	if l.dayCount[classID] == nil {
		l.dayCount[classID] = map[int]int{}
	}
	l.dayCount[classID][day]++
	key := classID + ":" + subjectID
	if l.subjectOnDay[key] == nil {
		l.subjectOnDay[key] = map[int]int{}
	}
	l.subjectOnDay[key][day]++
}

// OrderSlotsForClass, slotları sınıfın en az yüklü gününden başlayacak şekilde sıralar;
// aynı dersin zaten bulunduğu günler sona itilir. Böylece dersler tüm okul günlerine yayılır.
func (l *SlotLoad) OrderSlotsForClass(slots []Slot, classID, subjectID string) []Slot {
	out := make([]Slot, len(slots))
	copy(out, slots)
	key := classID + ":" + subjectID
	sort.SliceStable(out, func(i, j int) bool {
		a, b := out[i], out[j]
		if sa, sb := l.subjectOnDay[key][a.DayOfWeek], l.subjectOnDay[key][b.DayOfWeek]; sa != sb {
			return sa < sb
		}
		if ca, cb := l.dayCount[classID][a.DayOfWeek], l.dayCount[classID][b.DayOfWeek]; ca != cb {
			return ca < cb
		}
		if a.DayOfWeek != b.DayOfWeek {
			return a.DayOfWeek < b.DayOfWeek
		}
		return a.Period < b.Period
	})
	return out
}
