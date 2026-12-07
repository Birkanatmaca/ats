package transport

import (
	"errors"
	"testing"
	"time"

	transportdomain "ots/backend/internal/domain/transport"
)

func TestSelectDriverRoute(t *testing.T) {
	morning := transportdomain.Route{ID: "r-sabah", Direction: transportdomain.DirectionMorning, Status: transportdomain.StatusActive}
	evening := transportdomain.Route{ID: "r-aksam", Direction: transportdomain.DirectionEvening, Status: transportdomain.StatusActive}
	both := transportdomain.Route{ID: "r-cift", Direction: transportdomain.DirectionBoth, Status: transportdomain.StatusActive}
	passiveEvening := transportdomain.Route{ID: "r-pasif", Direction: transportdomain.DirectionEvening, Status: transportdomain.StatusPassive}
	at := func(hour int) time.Time { return time.Date(2026, 12, 7, hour, 0, 0, 0, schoolLocation) }

	tests := []struct {
		name    string
		routes  []transportdomain.Route
		routeID string
		now     time.Time
		wantID  string
		wantOK  bool
	}{
		{name: "rota yok", routes: nil, now: at(8), wantOK: false},
		{name: "sabah saatinde sabah rotası", routes: []transportdomain.Route{evening, morning}, now: at(7), wantID: "r-sabah", wantOK: true},
		{name: "akşam saatinde akşam rotası", routes: []transportdomain.Route{morning, evening}, now: at(16), wantID: "r-aksam", wantOK: true},
		{name: "öğlen 12:00 akşam sayılır", routes: []transportdomain.Route{morning, evening}, now: at(12), wantID: "r-aksam", wantOK: true},
		{name: "akşam rotası yoksa çift yönlü", routes: []transportdomain.Route{morning, both}, now: at(17), wantID: "r-cift", wantOK: true},
		{name: "uygun yön yoksa ilk rota", routes: []transportdomain.Route{morning}, now: at(17), wantID: "r-sabah", wantOK: true},
		{name: "pasif rota tercih edilmez", routes: []transportdomain.Route{passiveEvening, morning}, now: at(17), wantID: "r-sabah", wantOK: true},
		{name: "açık routeId saate baskın gelir", routes: []transportdomain.Route{morning, evening}, routeID: "r-aksam", now: at(7), wantID: "r-aksam", wantOK: true},
		{name: "şoföre ait olmayan routeId", routes: []transportdomain.Route{morning, evening}, routeID: "baska", now: at(7), wantOK: false},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got, ok := selectDriverRoute(tc.routes, tc.routeID, tc.now)
			if ok != tc.wantOK {
				t.Fatalf("ok=%v, beklenen %v", ok, tc.wantOK)
			}
			if ok && got.ID != tc.wantID {
				t.Fatalf("rota=%s, beklenen %s", got.ID, tc.wantID)
			}
		})
	}
}

func TestDirectionForTimeUsesSchoolTimezone(t *testing.T) {
	// 08:30 UTC = 11:30 Türkiye saati → sabah; 09:30 UTC = 12:30 → akşam.
	if got := directionForTime(time.Date(2026, 12, 7, 8, 30, 0, 0, time.UTC)); got != transportdomain.DirectionMorning {
		t.Fatalf("beklenen sabah, gelen %s", got)
	}
	if got := directionForTime(time.Date(2026, 12, 7, 9, 30, 0, 0, time.UTC)); got != transportdomain.DirectionEvening {
		t.Fatalf("beklenen akşam, gelen %s", got)
	}
}

func TestNormalizeCapturedAt(t *testing.T) {
	now := time.Date(2026, 12, 7, 9, 0, 0, 0, time.UTC)
	tests := []struct {
		name    string
		raw     string
		want    time.Time
		wantErr bool
	}{
		{name: "boş → sunucu saati", raw: "", want: now},
		{name: "geçmiş birkaç saniye kabul", raw: "2026-12-07T08:59:50Z", want: now.Add(-10 * time.Second)},
		{name: "1 dk ileri sunucu saatine sabitlenir", raw: "2026-12-07T09:01:00Z", want: now},
		{name: "2030 reddedilir", raw: "2030-01-01T00:00:00Z", wantErr: true},
		{name: "3 dk ileri reddedilir", raw: "2026-12-07T09:03:00Z", wantErr: true},
		{name: "24 saatten eski reddedilir", raw: "2026-12-06T08:00:00Z", wantErr: true},
		{name: "bozuk biçim", raw: "dün", wantErr: true},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got, err := normalizeCapturedAt(tc.raw, now)
			if tc.wantErr {
				if !errors.Is(err, ErrInvalidInput) {
					t.Fatalf("ErrInvalidInput bekleniyordu, gelen %v", err)
				}
				return
			}
			if err != nil {
				t.Fatalf("beklenmeyen hata: %v", err)
			}
			if !got.Equal(tc.want) {
				t.Fatalf("zaman=%s, beklenen %s", got, tc.want)
			}
		})
	}
}

func TestNormalizeStopTimeAndTripEvents(t *testing.T) {
	for raw, want := range map[string]string{"07:45": "07:45", "7:05": "07:05", "08:15:00": "08:15"} {
		if got, ok := normalizeStopTime(raw); !ok || got != want {
			t.Fatalf("%q → %q,%v beklenen %q", raw, got, ok, want)
		}
	}
	for _, raw := range []string{"25:61", "24:00", "abc"} {
		if _, ok := normalizeStopTime(raw); ok {
			t.Fatalf("%q reddedilmeliydi", raw)
		}
	}
	if got := normalizeTripEventType("student_absent"); got != "student_absent" {
		t.Fatalf("student_absent desteklenmeli, gelen %q", got)
	}
	if got := normalizeTripEventType("absent"); got != "student_absent" {
		t.Fatalf("absent takma adı desteklenmeli, gelen %q", got)
	}
}
