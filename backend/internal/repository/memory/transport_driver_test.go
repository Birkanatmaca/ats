package memory

import (
	"context"
	"errors"
	"testing"
	"time"

	transportapp "ots/backend/internal/app/transport"
	transportdomain "ots/backend/internal/domain/transport"
)

const demoDriverUserID = "00000000-0000-0000-0000-000000010114"

// İki rotası (sabah + akşam) olan şoför, routeId ile veya saate göre doğru rotayı başlatabilmeli.
func TestDriverSharingRouteSelection(t *testing.T) {
	ctx := context.Background()
	istanbul := time.FixedZone("TRT", 3*60*60)

	setup := func(t *testing.T, now time.Time) (*transportapp.Service, transportdomain.Route) {
		t.Helper()
		store := NewStore(func() time.Time { return now })
		service := transportapp.NewService(store, func() time.Time { return now })
		evening, err := service.CreateRoute(ctx, demoTenantID, demoPrincipalUserID, transportdomain.CreateRouteInput{
			Name:      "5/A Akşam Servisi",
			Direction: transportdomain.DirectionEvening,
			DriverID:  "service-staff-driver-1",
			Stops:     []transportdomain.RouteStopInput{{Name: "Okul", PlannedTime: "16:10"}},
		})
		if err != nil {
			t.Fatalf("akşam rotası oluşturulamadı: %v", err)
		}
		return service, evening
	}

	tests := []struct {
		name      string
		hour      int
		routeID   func(evening transportdomain.Route) string
		wantRoute func(evening transportdomain.Route) string
		wantErr   error
	}{
		{name: "sabah otomatik → sabah rotası", hour: 7, routeID: func(transportdomain.Route) string { return "" }, wantRoute: func(transportdomain.Route) string { return "service-route-5a-morning" }},
		{name: "akşam otomatik → akşam rotası", hour: 16, routeID: func(transportdomain.Route) string { return "" }, wantRoute: func(r transportdomain.Route) string { return r.ID }},
		{name: "sabah saatinde açık akşam rotası", hour: 7, routeID: func(r transportdomain.Route) string { return r.ID }, wantRoute: func(r transportdomain.Route) string { return r.ID }},
		{name: "olmayan rota 404", hour: 7, routeID: func(transportdomain.Route) string { return "yok-boyle-rota" }, wantErr: transportapp.ErrNotFound},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			now := time.Date(2026, 12, 7, tc.hour, 0, 0, 0, istanbul)
			service, evening := setup(t, now)
			_, trip, err := service.StartDriverSharing(ctx, demoTenantID, demoDriverUserID, demoDriverUserID, tc.routeID(evening))
			if tc.wantErr != nil {
				if !errors.Is(err, tc.wantErr) {
					t.Fatalf("beklenen %v, gelen %v", tc.wantErr, err)
				}
				return
			}
			if err != nil {
				t.Fatalf("paylaşım başlatılamadı: %v", err)
			}
			if trip == nil || trip.RouteID != tc.wantRoute(evening) {
				t.Fatalf("yanlış rota başlatıldı: %+v", trip)
			}
		})
	}

	t.Run("başka şoförün rotası 403", func(t *testing.T) {
		now := time.Date(2026, 12, 7, 7, 0, 0, 0, istanbul)
		store := NewStore(func() time.Time { return now })
		service := transportapp.NewService(store, func() time.Time { return now })
		other, err := service.CreateStaff(ctx, demoTenantID, demoPrincipalUserID, transportdomain.CreateStaffInput{FullName: "Diğer Şoför", Role: transportdomain.StaffDriver})
		if err != nil {
			t.Fatalf("personel oluşturulamadı: %v", err)
		}
		foreign, err := service.CreateRoute(ctx, demoTenantID, demoPrincipalUserID, transportdomain.CreateRouteInput{Name: "Başka Rota", DriverID: other.ID})
		if err != nil {
			t.Fatalf("rota oluşturulamadı: %v", err)
		}
		if _, _, err := service.StartDriverSharing(ctx, demoTenantID, demoDriverUserID, demoDriverUserID, foreign.ID); !errors.Is(err, transportapp.ErrForbidden) {
			t.Fatalf("ErrForbidden bekleniyordu, gelen %v", err)
		}
	})
}

// Gelecek tarihli GPS noktası reddedilmeli ve canlı haritayı dondurmamalı.
func TestDriverLocationFutureTimestampRejected(t *testing.T) {
	ctx := context.Background()
	now := time.Date(2026, 12, 7, 7, 30, 0, 0, time.UTC)
	store := NewStore(func() time.Time { return now })
	service := transportapp.NewService(store, func() time.Time { return now })
	_, trip, err := service.StartDriverSharing(ctx, demoTenantID, demoDriverUserID, demoDriverUserID, "")
	if err != nil || trip == nil {
		t.Fatalf("sefer başlatılamadı: %v", err)
	}
	tests := []struct {
		name       string
		capturedAt string
		wantErr    bool
	}{
		{name: "2030 reddedilir", capturedAt: "2030-01-01T00:00:00Z", wantErr: true},
		{name: "dünden eski reddedilir", capturedAt: "2026-12-05T07:30:00Z", wantErr: true},
		{name: "güncel kabul", capturedAt: "2026-12-07T07:29:30Z"},
		{name: "zamansız kabul", capturedAt: ""},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			_, err := service.RecordDriverLocation(ctx, demoTenantID, demoDriverUserID, trip.ID, transportdomain.TripLocationInput{Latitude: 40.99, Longitude: 29.1, CapturedAt: tc.capturedAt})
			if tc.wantErr != errors.Is(err, transportapp.ErrInvalidInput) {
				t.Fatalf("hata=%v, beklenen hata=%v", err, tc.wantErr)
			}
			if !tc.wantErr && err != nil {
				t.Fatalf("beklenmeyen hata: %v", err)
			}
		})
	}
	live, err := service.TripLive(ctx, demoTenantID, trip.ID, 10, 10)
	if err != nil {
		t.Fatalf("canlı veri alınamadı: %v", err)
	}
	if live.LiveStatus == nil || live.LiveStatus.LocationStale || live.LiveStatus.LastLocationAt == nil || live.LiveStatus.LastLocationAt.After(now) {
		t.Fatalf("son konum sunucu saatini geçmemeli: %+v", live.LiveStatus)
	}
}

func TestTransportValidationErrors(t *testing.T) {
	ctx := context.Background()
	now := time.Date(2026, 12, 7, 7, 30, 0, 0, time.UTC)
	store := NewStore(func() time.Time { return now })
	service := transportapp.NewService(store, func() time.Time { return now })

	if _, err := service.TripLive(ctx, demoTenantID, "11111111-1111-1111-1111-111111111111", 10, 10); !errors.Is(err, transportapp.ErrNotFound) {
		t.Fatalf("bilinmeyen sefer 404 olmalı, gelen %v", err)
	}
	if _, err := service.CreateRoute(ctx, demoTenantID, demoPrincipalUserID, transportdomain.CreateRouteInput{Name: "Saat Hatası", Stops: []transportdomain.RouteStopInput{{Name: "A", PlannedTime: "25:61"}}}); !errors.Is(err, transportapp.ErrInvalidInput) {
		t.Fatalf("25:61 reddedilmeli, gelen %v", err)
	}
	long := make([]rune, 121)
	for i := range long {
		long[i] = 'a'
	}
	if _, err := service.CreateRoute(ctx, demoTenantID, demoPrincipalUserID, transportdomain.CreateRouteInput{Name: string(long)}); !errors.Is(err, transportapp.ErrInvalidInput) {
		t.Fatalf("uzun rota adı reddedilmeli, gelen %v", err)
	}
	input := transportdomain.CreateVehicleInput{Plate: "34 TEST 01", Capacity: 10}
	if _, err := service.CreateVehicle(ctx, demoTenantID, demoPrincipalUserID, input); err != nil {
		t.Fatalf("araç oluşturulamadı: %v", err)
	}
	if _, err := service.CreateVehicle(ctx, demoTenantID, demoPrincipalUserID, input); !errors.Is(err, transportapp.ErrConflict) {
		t.Fatalf("mükerrer plaka 409 olmalı, gelen %v", err)
	}
	_, trip, _ := service.StartDriverSharing(ctx, demoTenantID, demoDriverUserID, demoDriverUserID, "")
	if _, err := service.CompleteTrip(ctx, demoTenantID, trip.ID, demoPrincipalUserID); err != nil {
		t.Fatalf("sefer tamamlanamadı: %v", err)
	}
	_, err := service.CompleteTrip(ctx, demoTenantID, trip.ID, demoPrincipalUserID)
	if !errors.Is(err, transportapp.ErrInvalidInput) || transportapp.UserMessage(err) != "Sefer zaten tamamlanmış." {
		t.Fatalf("tamamlanmış sefer mesajı bekleniyordu, gelen %v", err)
	}
}
