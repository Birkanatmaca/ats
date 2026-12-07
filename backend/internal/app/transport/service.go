package transport

import (
	"context"
	"errors"
	"fmt"
	"math"
	"sort"
	"strings"
	"time"

	transportdomain "ots/backend/internal/domain/transport"
)

var (
	ErrInvalidInput = errors.New("invalid transport input")
	ErrNotFound     = errors.New("transport record not found")
	ErrForbidden    = errors.New("transport access forbidden")
	ErrConflict     = errors.New("transport record conflict")
)

// userError temel hatayı (ErrInvalidInput, ErrConflict vb.) kullanıcıya gösterilecek
// Türkçe bir mesajla taşır; errors.Is ile temel hata yakalanabilir.
type userError struct {
	base    error
	message string
}

func (e *userError) Error() string { return e.message }
func (e *userError) Unwrap() error { return e.base }

func newUserError(base error, message string) error {
	return &userError{base: base, message: message}
}

// UserMessage hata kullanıcıya özel bir Türkçe mesaj taşıyorsa onu döndürür.
func UserMessage(err error) string {
	var target *userError
	if errors.As(err, &target) {
		return target.message
	}
	return ""
}

var (
	errTripAlreadyCompleted = newUserError(ErrInvalidInput, "Sefer zaten tamamlanmış.")
	errDuplicatePlate       = newUserError(ErrConflict, "Bu plakaya sahip bir servis aracı zaten kayıtlı.")
	errInvalidStopTime      = newUserError(ErrInvalidInput, "Durak saati SS:DD biçiminde ve geçerli bir saat olmalıdır (ör. 07:45).")
	errRouteNameTooLong     = newUserError(ErrInvalidInput, fmt.Sprintf("Rota adı en fazla %d karakter olabilir.", maxRouteNameLength))
	errLocationTimeInvalid  = newUserError(ErrInvalidInput, "Konum zamanı geçersiz: cihaz saati ileri ya da konum 24 saatten eski.")
	errAssignmentRefMissing = newUserError(ErrNotFound, "Öğrenci veya servis rotası bulunamadı.")
)

const maxRouteNameLength = 120

type Repository interface {
	ListServiceVehicles(ctx context.Context, tenantID string) ([]transportdomain.Vehicle, error)
	CreateServiceVehicle(ctx context.Context, tenantID string, input transportdomain.CreateVehicleInput) (transportdomain.Vehicle, error)
	UpdateServiceVehicle(ctx context.Context, tenantID, vehicleID string, input transportdomain.UpdateVehicleInput) (transportdomain.Vehicle, error)
	ListServiceStaff(ctx context.Context, tenantID string) ([]transportdomain.Staff, error)
	CreateServiceStaff(ctx context.Context, tenantID string, input transportdomain.CreateStaffInput) (transportdomain.Staff, error)
	UpdateServiceStaff(ctx context.Context, tenantID, staffID string, input transportdomain.UpdateStaffInput) (transportdomain.Staff, error)
	SetDriverSharing(ctx context.Context, tenantID, userID string, active bool, seenAt time.Time) (transportdomain.Staff, error)
	ListServiceRoutes(ctx context.Context, tenantID string) ([]transportdomain.Route, error)
	GetServiceRoute(ctx context.Context, tenantID, routeID string) (transportdomain.Route, bool, error)
	DriverServiceSummary(ctx context.Context, tenantID, userID string) (transportdomain.DriverServiceSummary, bool, error)
	StartServiceTrip(ctx context.Context, tenantID, driverUserID, routeID string, direction transportdomain.Direction, startedAt time.Time) (transportdomain.Trip, error)
	StopActiveServiceTrip(ctx context.Context, tenantID, driverUserID string, stoppedAt time.Time) (transportdomain.Trip, bool, error)
	RecordServiceTripLocation(ctx context.Context, tenantID, driverUserID, tripID string, input transportdomain.TripLocationInput, capturedAt time.Time) (transportdomain.TripLocation, error)
	ListActiveServiceTrips(ctx context.Context, tenantID string) ([]transportdomain.Trip, error)
	ActiveServiceTripForDriver(ctx context.Context, tenantID, driverUserID string) (transportdomain.Trip, bool, error)
	ActiveServiceTripForStudent(ctx context.Context, tenantID, studentID string) (transportdomain.Trip, bool, error)
	CreateServiceRoute(ctx context.Context, tenantID string, input transportdomain.CreateRouteInput) (transportdomain.Route, error)
	UpdateServiceRoute(ctx context.Context, tenantID, routeID string, input transportdomain.UpdateRouteInput) (transportdomain.Route, error)
	DeleteServiceRoute(ctx context.Context, tenantID, routeID string) error
	UpsertStudentServiceAssignment(ctx context.Context, tenantID string, input transportdomain.AssignmentInput) (transportdomain.Assignment, error)
	UpdateStudentServiceAssignment(ctx context.Context, tenantID, assignmentID string, input transportdomain.UpdateAssignmentInput) (transportdomain.Assignment, error)
	GuardianHasStudent(ctx context.Context, tenantID, guardianUserID, studentID string) bool
	GuardianServiceSummary(ctx context.Context, tenantID, studentID string) (transportdomain.GuardianServiceSummary, bool, error)
	NotifyServiceRouteGuardians(ctx context.Context, tenantID, routeID, title, body, kind string) (int, error)
	GetServiceTrip(ctx context.Context, tenantID, tripID string) (transportdomain.Trip, bool, error)
	ListStopsForRoute(ctx context.Context, tenantID, routeID string) ([]transportdomain.RouteStop, error)
	ListAssignmentsForRoute(ctx context.Context, tenantID, routeID string) ([]transportdomain.Assignment, error)
	HasTripStopAlert(ctx context.Context, tenantID, tripID, stopID string) (bool, error)
	MarkTripStopAlert(ctx context.Context, tenantID, tripID, stopID string) error
	ListServiceTripLocations(ctx context.Context, tenantID, tripID string, limit int) ([]transportdomain.TripLocation, error)
	ListServiceTripEvents(ctx context.Context, tenantID, tripID string, limit int) ([]transportdomain.TripEvent, error)
	RecordServiceTripEvent(ctx context.Context, tenantID, tripID, eventType string, payload map[string]any) error
	RecordOperationalAudit(ctx context.Context, tenantID, actorUserID, action, resourceType, resourceID, metadata string)
}

type Service struct {
	repo  Repository
	clock func() time.Time
}

func NewService(repo Repository, clock func() time.Time) *Service {
	if clock == nil {
		clock = time.Now
	}
	return &Service{repo: repo, clock: clock}
}

func (s *Service) Vehicles(ctx context.Context, tenantID string) ([]transportdomain.Vehicle, error) {
	return s.repo.ListServiceVehicles(ctx, tenantID)
}

func (s *Service) CreateVehicle(ctx context.Context, tenantID, actorUserID string, input transportdomain.CreateVehicleInput) (transportdomain.Vehicle, error) {
	input.Plate = strings.ToUpper(strings.TrimSpace(input.Plate))
	input.Brand = strings.TrimSpace(input.Brand)
	input.Model = strings.TrimSpace(input.Model)
	input.Status = normalizeStatus(input.Status)
	if input.Plate == "" || input.Capacity <= 0 {
		return transportdomain.Vehicle{}, ErrInvalidInput
	}
	created, err := s.repo.CreateServiceVehicle(ctx, tenantID, input)
	if err != nil {
		return transportdomain.Vehicle{}, mapVehicleError(err)
	}
	s.repo.RecordOperationalAudit(ctx, tenantID, actorUserID, "service.vehicle.create", "service_vehicle", created.ID, `{}`)
	return created, nil
}

func (s *Service) UpdateVehicle(ctx context.Context, tenantID, vehicleID, actorUserID string, input transportdomain.UpdateVehicleInput) (transportdomain.Vehicle, error) {
	if input.Plate != nil {
		value := strings.ToUpper(strings.TrimSpace(*input.Plate))
		if value == "" {
			return transportdomain.Vehicle{}, ErrInvalidInput
		}
		input.Plate = &value
	}
	if input.Capacity != nil && *input.Capacity <= 0 {
		return transportdomain.Vehicle{}, ErrInvalidInput
	}
	if input.Brand != nil {
		value := strings.TrimSpace(*input.Brand)
		input.Brand = &value
	}
	if input.Model != nil {
		value := strings.TrimSpace(*input.Model)
		input.Model = &value
	}
	if input.Status != nil {
		value := normalizeStatus(*input.Status)
		input.Status = &value
	}
	item, err := s.repo.UpdateServiceVehicle(ctx, tenantID, strings.TrimSpace(vehicleID), input)
	if err != nil {
		return transportdomain.Vehicle{}, mapVehicleError(err)
	}
	s.repo.RecordOperationalAudit(ctx, tenantID, actorUserID, "service.vehicle.update", "service_vehicle", item.ID, `{}`)
	return item, nil
}

func (s *Service) Staff(ctx context.Context, tenantID string) ([]transportdomain.Staff, error) {
	return s.repo.ListServiceStaff(ctx, tenantID)
}

func (s *Service) CreateStaff(ctx context.Context, tenantID, actorUserID string, input transportdomain.CreateStaffInput) (transportdomain.Staff, error) {
	input.FullName = strings.TrimSpace(input.FullName)
	input.Phone = strings.TrimSpace(input.Phone)
	input.Role = normalizeStaffRole(input.Role)
	input.Status = normalizeStatus(input.Status)
	if input.FullName == "" {
		return transportdomain.Staff{}, ErrInvalidInput
	}
	created, err := s.repo.CreateServiceStaff(ctx, tenantID, input)
	if err != nil {
		return transportdomain.Staff{}, mapNotFound(err)
	}
	s.repo.RecordOperationalAudit(ctx, tenantID, actorUserID, "service.staff.create", "service_staff", created.ID, `{}`)
	return created, nil
}

// StartDriverSharing konum paylaşımını açar ve gerekirse sefer başlatır.
// routeID verilirse yalnızca şoföre ait bir rota kabul edilir (başka şoförün rotası 403, olmayan rota 404).
// routeID boşsa rota yönüne ve günün saatine göre seçim yapılır.
func (s *Service) StartDriverSharing(ctx context.Context, tenantID, userID, actorUserID, routeID string) (transportdomain.Staff, *transportdomain.Trip, error) {
	userID = strings.TrimSpace(userID)
	routeID = strings.TrimSpace(routeID)
	if routeID != "" {
		summary, ok, err := s.repo.DriverServiceSummary(ctx, tenantID, userID)
		if err != nil {
			return transportdomain.Staff{}, nil, err
		}
		if !ok {
			return transportdomain.Staff{}, nil, ErrNotFound
		}
		owned := false
		for _, route := range summary.Routes {
			if route.ID == routeID {
				owned = true
				break
			}
		}
		if !owned {
			if _, exists, lookupErr := s.repo.GetServiceRoute(ctx, tenantID, routeID); lookupErr == nil && exists {
				return transportdomain.Staff{}, nil, ErrForbidden
			}
			return transportdomain.Staff{}, nil, ErrNotFound
		}
	}
	staff, err := s.repo.SetDriverSharing(ctx, tenantID, userID, true, s.clock())
	if err != nil {
		return transportdomain.Staff{}, nil, mapNotFound(err)
	}
	s.ensureActiveTripForDriver(ctx, tenantID, userID, routeID)
	var trip *transportdomain.Trip
	if activeTrip, ok, tripErr := s.repo.ActiveServiceTripForDriver(ctx, tenantID, userID); tripErr == nil && ok {
		trip = &activeTrip
	}
	s.repo.RecordOperationalAudit(ctx, tenantID, actorUserID, "service.driver.sharing.start", "service_staff", staff.ID, `{}`)
	return staff, trip, nil
}

func (s *Service) StopDriverSharing(ctx context.Context, tenantID, userID, actorUserID string) (transportdomain.Staff, *transportdomain.Trip, error) {
	stoppedTrip, hadTrip, _ := s.repo.StopActiveServiceTrip(ctx, tenantID, strings.TrimSpace(userID), s.clock())
	staff, err := s.repo.SetDriverSharing(ctx, tenantID, strings.TrimSpace(userID), false, s.clock())
	if err != nil {
		return transportdomain.Staff{}, nil, mapNotFound(err)
	}
	var trip *transportdomain.Trip
	if hadTrip {
		trip = &stoppedTrip
	}
	s.repo.RecordOperationalAudit(ctx, tenantID, actorUserID, "service.driver.sharing.stop", "service_staff", staff.ID, `{}`)
	return staff, trip, nil
}

func (s *Service) UpdateStaff(ctx context.Context, tenantID, staffID, actorUserID string, input transportdomain.UpdateStaffInput) (transportdomain.Staff, error) {
	if input.FullName != nil {
		value := strings.TrimSpace(*input.FullName)
		if value == "" {
			return transportdomain.Staff{}, ErrInvalidInput
		}
		input.FullName = &value
	}
	if input.Phone != nil {
		value := strings.TrimSpace(*input.Phone)
		input.Phone = &value
	}
	if input.Role != nil {
		value := normalizeStaffRole(*input.Role)
		input.Role = &value
	}
	if input.Status != nil {
		value := normalizeStatus(*input.Status)
		input.Status = &value
	}
	item, err := s.repo.UpdateServiceStaff(ctx, tenantID, strings.TrimSpace(staffID), input)
	if err != nil {
		return transportdomain.Staff{}, mapNotFound(err)
	}
	s.repo.RecordOperationalAudit(ctx, tenantID, actorUserID, "service.staff.update", "service_staff", item.ID, `{}`)
	return item, nil
}

func (s *Service) Routes(ctx context.Context, tenantID string) ([]transportdomain.Route, error) {
	return s.repo.ListServiceRoutes(ctx, tenantID)
}

func (s *Service) Route(ctx context.Context, tenantID, routeID string) (transportdomain.Route, error) {
	route, ok, err := s.repo.GetServiceRoute(ctx, tenantID, strings.TrimSpace(routeID))
	if err != nil {
		return transportdomain.Route{}, err
	}
	if !ok {
		return transportdomain.Route{}, ErrNotFound
	}
	return route, nil
}

func (s *Service) CreateRoute(ctx context.Context, tenantID, actorUserID string, input transportdomain.CreateRouteInput) (transportdomain.Route, error) {
	input.Name = strings.TrimSpace(input.Name)
	input.Direction = normalizeDirection(input.Direction)
	input.VehicleID = strings.TrimSpace(input.VehicleID)
	input.DriverID = strings.TrimSpace(input.DriverID)
	input.AttendantID = strings.TrimSpace(input.AttendantID)
	input.Status = normalizeStatus(input.Status)
	if input.Name == "" {
		return transportdomain.Route{}, ErrInvalidInput
	}
	if len([]rune(input.Name)) > maxRouteNameLength {
		return transportdomain.Route{}, errRouteNameTooLong
	}
	stops, err := normalizeStops(input.Stops)
	if err != nil {
		return transportdomain.Route{}, err
	}
	input.Stops = stops
	path, err := normalizePath(input.Path)
	if err != nil {
		return transportdomain.Route{}, err
	}
	input.Path = path
	route, err := s.repo.CreateServiceRoute(ctx, tenantID, input)
	if err != nil {
		return transportdomain.Route{}, mapNotFound(err)
	}
	s.repo.RecordOperationalAudit(ctx, tenantID, actorUserID, "service.route.create", "service_route", route.ID, `{}`)
	return route, nil
}

func (s *Service) UpdateRoute(ctx context.Context, tenantID, routeID, actorUserID string, input transportdomain.UpdateRouteInput) (transportdomain.Route, error) {
	if input.Name != nil {
		value := strings.TrimSpace(*input.Name)
		if value == "" {
			return transportdomain.Route{}, ErrInvalidInput
		}
		if len([]rune(value)) > maxRouteNameLength {
			return transportdomain.Route{}, errRouteNameTooLong
		}
		input.Name = &value
	}
	if input.Direction != nil {
		value := normalizeDirection(*input.Direction)
		input.Direction = &value
	}
	if input.Status != nil {
		value := normalizeStatus(*input.Status)
		input.Status = &value
	}
	if input.VehicleID != nil {
		value := strings.TrimSpace(*input.VehicleID)
		input.VehicleID = &value
	}
	if input.DriverID != nil {
		value := strings.TrimSpace(*input.DriverID)
		input.DriverID = &value
	}
	if input.AttendantID != nil {
		value := strings.TrimSpace(*input.AttendantID)
		input.AttendantID = &value
	}
	if input.Stops != nil {
		stops, err := normalizeStops(*input.Stops)
		if err != nil {
			return transportdomain.Route{}, err
		}
		input.Stops = &stops
	}
	path, err := normalizePath(input.Path)
	if err != nil {
		return transportdomain.Route{}, err
	}
	input.Path = path
	route, err := s.repo.UpdateServiceRoute(ctx, tenantID, strings.TrimSpace(routeID), input)
	if err != nil {
		return transportdomain.Route{}, mapNotFound(err)
	}
	s.repo.RecordOperationalAudit(ctx, tenantID, actorUserID, "service.route.update", "service_route", route.ID, `{}`)
	return route, nil
}

func (s *Service) ReportRouteDelay(ctx context.Context, tenantID, routeID, actorUserID string, input transportdomain.ServiceDelayInput) (transportdomain.ServiceDelayNotification, error) {
	route, ok, err := s.repo.GetServiceRoute(ctx, tenantID, strings.TrimSpace(routeID))
	if err != nil {
		return transportdomain.ServiceDelayNotification{}, err
	}
	if !ok {
		return transportdomain.ServiceDelayNotification{}, ErrNotFound
	}
	if input.DelayMinutes <= 0 || input.DelayMinutes > 240 {
		return transportdomain.ServiceDelayNotification{}, ErrInvalidInput
	}
	note := strings.TrimSpace(input.Note)
	body := fmt.Sprintf("%s servisinde yaklaşık %d dakika gecikme bekleniyor.", route.Name, input.DelayMinutes)
	if note != "" {
		body = body + " " + note
	}
	kind := fmt.Sprintf("service_delay:%s:%d:%d", route.ID, input.DelayMinutes, s.clock().Unix()/300)
	s.repo.RecordOperationalAudit(ctx, tenantID, actorUserID, "service.route.delay_notify", "service_route", route.ID, fmt.Sprintf(`{"delayMinutes":%d}`, input.DelayMinutes))
	return transportdomain.ServiceDelayNotification{
		RouteID:           route.ID,
		RouteName:         route.Name,
		DelayMinutes:      input.DelayMinutes,
		NotificationKind:  kind,
		NotificationTitle: "Servis gecikme bildirimi",
		NotificationBody:  body,
	}, nil
}

func (s *Service) StartRouteTrip(ctx context.Context, tenantID, routeID, actorUserID string, input transportdomain.StartTripInput) (transportdomain.Trip, error) {
	route, ok, err := s.repo.GetServiceRoute(ctx, tenantID, strings.TrimSpace(routeID))
	if err != nil {
		return transportdomain.Trip{}, err
	}
	if !ok {
		return transportdomain.Trip{}, ErrNotFound
	}
	driverUserID, err := s.routeDriverUserID(ctx, tenantID, route.DriverID)
	if err != nil {
		return transportdomain.Trip{}, err
	}
	direction := input.Direction
	if direction == "" {
		direction = route.Direction
	} else {
		direction = normalizeDirection(direction)
	}
	trip, err := s.repo.StartServiceTrip(ctx, tenantID, driverUserID, route.ID, direction, s.clock())
	if err != nil {
		return transportdomain.Trip{}, mapNotFound(err)
	}
	s.repo.RecordOperationalAudit(ctx, tenantID, actorUserID, "service.trip.start", "service_trip", trip.ID, fmt.Sprintf(`{"routeId":"%s"}`, route.ID))
	return trip, nil
}

func (s *Service) CompleteTrip(ctx context.Context, tenantID, tripID, actorUserID string) (transportdomain.Trip, error) {
	tripID = strings.TrimSpace(tripID)
	if tripID == "" {
		return transportdomain.Trip{}, ErrInvalidInput
	}
	trip, ok, err := s.repo.GetServiceTrip(ctx, tenantID, tripID)
	if err != nil {
		return transportdomain.Trip{}, err
	}
	if !ok {
		return transportdomain.Trip{}, ErrNotFound
	}
	if trip.Status == transportdomain.TripCompleted {
		return transportdomain.Trip{}, errTripAlreadyCompleted
	}
	if trip.Status != transportdomain.TripActive || strings.TrimSpace(trip.DriverUserID) == "" {
		return transportdomain.Trip{}, ErrInvalidInput
	}
	completed, hadTrip, err := s.repo.StopActiveServiceTrip(ctx, tenantID, trip.DriverUserID, s.clock())
	if err != nil {
		return transportdomain.Trip{}, err
	}
	if !hadTrip {
		return transportdomain.Trip{}, ErrNotFound
	}
	if completed.ID != trip.ID {
		return transportdomain.Trip{}, ErrForbidden
	}
	s.repo.RecordOperationalAudit(ctx, tenantID, actorUserID, "service.trip.complete", "service_trip", completed.ID, `{}`)
	return completed, nil
}

func (s *Service) routeDriverUserID(ctx context.Context, tenantID, driverID string) (string, error) {
	driverID = strings.TrimSpace(driverID)
	if driverID == "" {
		return "", ErrInvalidInput
	}
	staff, err := s.repo.ListServiceStaff(ctx, tenantID)
	if err != nil {
		return "", err
	}
	for _, item := range staff {
		if item.ID == driverID && item.Role == transportdomain.StaffDriver && item.Status == transportdomain.StatusActive && strings.TrimSpace(item.UserID) != "" {
			return item.UserID, nil
		}
	}
	return "", ErrInvalidInput
}

func (s *Service) DeleteRoute(ctx context.Context, tenantID, routeID, actorUserID string) error {
	routeID = strings.TrimSpace(routeID)
	if routeID == "" {
		return ErrInvalidInput
	}
	if err := s.repo.DeleteServiceRoute(ctx, tenantID, routeID); err != nil {
		return mapNotFound(err)
	}
	s.repo.RecordOperationalAudit(ctx, tenantID, actorUserID, "service.route.delete", "service_route", routeID, `{}`)
	return nil
}

func (s *Service) AssignStudent(ctx context.Context, tenantID, actorUserID string, input transportdomain.AssignmentInput) (transportdomain.Assignment, error) {
	input.StudentID = strings.TrimSpace(input.StudentID)
	input.RouteID = strings.TrimSpace(input.RouteID)
	input.StopID = strings.TrimSpace(input.StopID)
	input.Direction = normalizeDirection(input.Direction)
	input.Status = normalizeStatus(input.Status)
	if input.StudentID == "" || input.RouteID == "" {
		return transportdomain.Assignment{}, ErrInvalidInput
	}
	assignment, err := s.repo.UpsertStudentServiceAssignment(ctx, tenantID, input)
	if err != nil {
		return transportdomain.Assignment{}, mapAssignmentError(err)
	}
	s.repo.RecordOperationalAudit(ctx, tenantID, actorUserID, "service.assignment.upsert", "student_service_assignment", assignment.ID, fmt.Sprintf(`{"studentId":"%s","routeId":"%s"}`, input.StudentID, input.RouteID))
	return assignment, nil
}

func (s *Service) UpdateAssignment(ctx context.Context, tenantID, assignmentID, actorUserID string, input transportdomain.UpdateAssignmentInput) (transportdomain.Assignment, error) {
	if input.RouteID != nil {
		value := strings.TrimSpace(*input.RouteID)
		input.RouteID = &value
	}
	if input.StopID != nil {
		value := strings.TrimSpace(*input.StopID)
		input.StopID = &value
	}
	if input.Direction != nil {
		value := normalizeDirection(*input.Direction)
		input.Direction = &value
	}
	if input.Status != nil {
		value := normalizeStatus(*input.Status)
		input.Status = &value
	}
	assignment, err := s.repo.UpdateStudentServiceAssignment(ctx, tenantID, strings.TrimSpace(assignmentID), input)
	if err != nil {
		return transportdomain.Assignment{}, mapAssignmentError(err)
	}
	s.repo.RecordOperationalAudit(ctx, tenantID, actorUserID, "service.assignment.update", "student_service_assignment", assignment.ID, `{}`)
	return assignment, nil
}

func (s *Service) GuardianSummary(ctx context.Context, tenantID, guardianUserID, studentID string) (transportdomain.GuardianServiceSummary, error) {
	studentID = strings.TrimSpace(studentID)
	if studentID == "" || !s.repo.GuardianHasStudent(ctx, tenantID, guardianUserID, studentID) {
		return transportdomain.GuardianServiceSummary{}, ErrForbidden
	}
	summary, ok, err := s.repo.GuardianServiceSummary(ctx, tenantID, studentID)
	if err != nil {
		return transportdomain.GuardianServiceSummary{}, err
	}
	if !ok {
		return transportdomain.GuardianServiceSummary{}, ErrNotFound
	}
	if trip, ok, err := s.repo.ActiveServiceTripForStudent(ctx, tenantID, studentID); err != nil {
		return transportdomain.GuardianServiceSummary{}, err
	} else if ok {
		summary.ActiveTrip = &trip
		stopLat, stopLng := guardianStopCoordinates(summary)
		summary.LiveStatus = buildServiceLiveStatus(&trip, stopLat, stopLng, s.clock())
	}
	summary.UpdatedAt = s.clock()
	// Veli yalnızca kendi çocuğunun atamasını görür; aynı servisteki diğer öğrenciler gösterilmez.
	for index := range summary.Routes {
		summary.Routes[index].Assignments = assignmentsForStudent(summary.Routes[index].Assignments, studentID)
	}
	return summary, nil
}

func assignmentsForStudent(items []transportdomain.Assignment, studentID string) []transportdomain.Assignment {
	out := make([]transportdomain.Assignment, 0, 1)
	for _, item := range items {
		if item.StudentID == studentID {
			out = append(out, item)
		}
	}
	return out
}

// eventsForStudent başka bir öğrenciye ait biniş/iniş olaylarını ayıklar.
func eventsForStudent(items []transportdomain.TripEvent, studentID string) []transportdomain.TripEvent {
	out := make([]transportdomain.TripEvent, 0, len(items))
	for _, item := range items {
		if other, ok := item.Payload["studentId"].(string); ok && other != "" && other != studentID {
			continue
		}
		out = append(out, item)
	}
	return out
}

func guardianStopCoordinates(summary transportdomain.GuardianServiceSummary) (*float64, *float64) {
	assignment := firstActiveAssignment(summary.Assignments)
	if assignment == nil || assignment.StopID == "" {
		return nil, nil
	}
	for _, route := range summary.Routes {
		if route.ID != assignment.RouteID {
			continue
		}
		for _, stop := range route.Stops {
			if stop.ID == assignment.StopID {
				return stop.Latitude, stop.Longitude
			}
		}
	}
	return nil, nil
}

func firstActiveAssignment(assignments []transportdomain.Assignment) *transportdomain.Assignment {
	for i := range assignments {
		if assignments[i].Status == transportdomain.StatusActive {
			return &assignments[i]
		}
	}
	if len(assignments) > 0 {
		return &assignments[0]
	}
	return nil
}

func (s *Service) TripLocations(ctx context.Context, tenantID, tripID string, limit int) ([]transportdomain.TripLocation, error) {
	if strings.TrimSpace(tripID) == "" {
		return nil, ErrInvalidInput
	}
	if limit <= 0 || limit > 500 {
		limit = 120
	}
	if _, ok, err := s.repo.GetServiceTrip(ctx, tenantID, tripID); err != nil {
		return nil, err
	} else if !ok {
		return nil, ErrNotFound
	}
	return s.repo.ListServiceTripLocations(ctx, tenantID, tripID, limit)
}

func (s *Service) GuardianTripLocations(ctx context.Context, tenantID, guardianUserID, studentID string, limit int) ([]transportdomain.TripLocation, error) {
	studentID = strings.TrimSpace(studentID)
	if studentID == "" || !s.repo.GuardianHasStudent(ctx, tenantID, guardianUserID, studentID) {
		return nil, ErrForbidden
	}
	trip, ok, err := s.repo.ActiveServiceTripForStudent(ctx, tenantID, studentID)
	if err != nil {
		return nil, err
	}
	if !ok {
		return nil, ErrNotFound
	}
	return s.TripLocations(ctx, tenantID, trip.ID, limit)
}

func (s *Service) GuardianLive(ctx context.Context, tenantID, guardianUserID, studentID string, locationLimit, eventLimit int) (transportdomain.GuardianServiceLive, error) {
	studentID = strings.TrimSpace(studentID)
	if studentID == "" || !s.repo.GuardianHasStudent(ctx, tenantID, guardianUserID, studentID) {
		return transportdomain.GuardianServiceLive{}, ErrForbidden
	}
	if locationLimit <= 0 || locationLimit > 200 {
		locationLimit = 20
	}
	if eventLimit <= 0 || eventLimit > 100 {
		eventLimit = 20
	}

	result := transportdomain.GuardianServiceLive{
		StudentID: studentID,
		LiveStatus: &transportdomain.ServiceLiveStatus{
			Active:        false,
			LocationStale: true,
		},
		Locations: []transportdomain.TripLocation{},
		Events:    []transportdomain.TripEvent{},
		UpdatedAt: s.clock(),
	}

	trip, ok, err := s.repo.ActiveServiceTripForStudent(ctx, tenantID, studentID)
	if err != nil {
		return transportdomain.GuardianServiceLive{}, err
	}
	if !ok {
		return result, nil
	}

	if summary, summaryOK, err := s.repo.GuardianServiceSummary(ctx, tenantID, studentID); err != nil {
		return transportdomain.GuardianServiceLive{}, err
	} else if summaryOK {
		stopLat, stopLng := guardianStopCoordinates(summary)
		trip.LiveStatus = buildServiceLiveStatus(&trip, stopLat, stopLng, s.clock())
	} else {
		trip.LiveStatus = buildServiceLiveStatus(&trip, nil, nil, s.clock())
	}

	locations, err := s.repo.ListServiceTripLocations(ctx, tenantID, trip.ID, locationLimit)
	if err != nil {
		return transportdomain.GuardianServiceLive{}, err
	}
	events, err := s.repo.ListServiceTripEvents(ctx, tenantID, trip.ID, eventLimit)
	if err != nil {
		return transportdomain.GuardianServiceLive{}, err
	}

	result.Active = true
	result.ActiveTrip = &trip
	result.LiveStatus = trip.LiveStatus
	result.Locations = locations
	result.Events = eventsForStudent(events, studentID)
	result.UpdatedAt = s.clock()
	return result, nil
}

func (s *Service) TripEvents(ctx context.Context, tenantID, tripID string, limit int) ([]transportdomain.TripEvent, error) {
	if strings.TrimSpace(tripID) == "" {
		return nil, ErrInvalidInput
	}
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	if _, ok, err := s.repo.GetServiceTrip(ctx, tenantID, tripID); err != nil {
		return nil, err
	} else if !ok {
		return nil, ErrNotFound
	}
	return s.repo.ListServiceTripEvents(ctx, tenantID, tripID, limit)
}

func (s *Service) TripLive(ctx context.Context, tenantID, tripID string, locationLimit, eventLimit int) (transportdomain.ServiceTripLive, error) {
	tripID = strings.TrimSpace(tripID)
	if tripID == "" {
		return transportdomain.ServiceTripLive{}, ErrInvalidInput
	}
	if locationLimit <= 0 || locationLimit > 500 {
		locationLimit = 120
	}
	if eventLimit <= 0 || eventLimit > 200 {
		eventLimit = 50
	}
	trip, ok, err := s.repo.GetServiceTrip(ctx, tenantID, tripID)
	if err != nil {
		return transportdomain.ServiceTripLive{}, err
	}
	if !ok {
		return transportdomain.ServiceTripLive{}, ErrNotFound
	}
	trip.LiveStatus = buildServiceLiveStatus(&trip, nil, nil, s.clock())
	locations, err := s.repo.ListServiceTripLocations(ctx, tenantID, trip.ID, locationLimit)
	if err != nil {
		return transportdomain.ServiceTripLive{}, err
	}
	events, err := s.repo.ListServiceTripEvents(ctx, tenantID, trip.ID, eventLimit)
	if err != nil {
		return transportdomain.ServiceTripLive{}, err
	}
	return transportdomain.ServiceTripLive{
		Trip:       trip,
		LiveStatus: trip.LiveStatus,
		Locations:  locations,
		Events:     events,
		UpdatedAt:  s.clock(),
	}, nil
}

func (s *Service) TripTimeline(ctx context.Context, tenantID, tripID string, limit int) ([]transportdomain.ServiceTripTimelineItem, error) {
	tripID = strings.TrimSpace(tripID)
	if tripID == "" {
		return nil, ErrInvalidInput
	}
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	if _, ok, err := s.repo.GetServiceTrip(ctx, tenantID, tripID); err != nil {
		return nil, err
	} else if !ok {
		return nil, ErrNotFound
	}
	locations, err := s.repo.ListServiceTripLocations(ctx, tenantID, tripID, limit)
	if err != nil {
		return nil, err
	}
	events, err := s.repo.ListServiceTripEvents(ctx, tenantID, tripID, limit)
	if err != nil {
		return nil, err
	}
	items := make([]transportdomain.ServiceTripTimelineItem, 0, len(locations)+len(events))
	for _, location := range locations {
		copy := location
		items = append(items, transportdomain.ServiceTripTimelineItem{
			ID:         location.ID,
			Type:       "location",
			Location:   &copy,
			OccurredAt: location.CapturedAt,
		})
	}
	for _, event := range events {
		copy := event
		items = append(items, transportdomain.ServiceTripTimelineItem{
			ID:         event.ID,
			Type:       "event",
			EventType:  event.EventType,
			Event:      &copy,
			OccurredAt: event.CreatedAt,
		})
	}
	sort.SliceStable(items, func(i, j int) bool {
		return items[i].OccurredAt.After(items[j].OccurredAt)
	})
	if len(items) > limit {
		items = items[:limit]
	}
	return items, nil
}

func (s *Service) RecordTripEvent(ctx context.Context, tenantID, actorUserID, tripID string, input transportdomain.TripEventInput) (transportdomain.TripEvent, error) {
	return s.recordTripEvent(ctx, tenantID, actorUserID, tripID, input, false)
}

func (s *Service) RecordDriverTripEvent(ctx context.Context, tenantID, driverUserID, tripID string, input transportdomain.TripEventInput) (transportdomain.TripEvent, error) {
	return s.recordTripEvent(ctx, tenantID, driverUserID, tripID, input, true)
}

func (s *Service) recordTripEvent(ctx context.Context, tenantID, actorUserID, tripID string, input transportdomain.TripEventInput, requireDriverOwner bool) (transportdomain.TripEvent, error) {
	tripID = strings.TrimSpace(tripID)
	if tripID == "" {
		return transportdomain.TripEvent{}, ErrInvalidInput
	}
	trip, ok, err := s.repo.GetServiceTrip(ctx, tenantID, tripID)
	if err != nil {
		return transportdomain.TripEvent{}, err
	}
	if !ok {
		return transportdomain.TripEvent{}, ErrNotFound
	}
	if requireDriverOwner && (trip.DriverUserID != strings.TrimSpace(actorUserID) || trip.Status != transportdomain.TripActive) {
		return transportdomain.TripEvent{}, ErrForbidden
	}

	eventType := normalizeTripEventType(input.EventType)
	if eventType == "" {
		return transportdomain.TripEvent{}, ErrInvalidInput
	}
	payload, err := s.tripEventPayload(ctx, tenantID, trip.RouteID, eventType, input)
	if err != nil {
		return transportdomain.TripEvent{}, err
	}
	payload["actorUserId"] = actorUserID
	payload["source"] = "operator"
	if requireDriverOwner {
		payload["source"] = "driver"
	}
	if err := s.repo.RecordServiceTripEvent(ctx, tenantID, trip.ID, eventType, payload); err != nil {
		return transportdomain.TripEvent{}, err
	}
	s.repo.RecordOperationalAudit(ctx, tenantID, actorUserID, "service.trip.event.create", "service_trip", trip.ID, fmt.Sprintf(`{"eventType":"%s"}`, eventType))
	events, err := s.repo.ListServiceTripEvents(ctx, tenantID, trip.ID, 1)
	if err != nil {
		return transportdomain.TripEvent{}, err
	}
	if len(events) == 0 {
		return transportdomain.TripEvent{TenantID: tenantID, TripID: trip.ID, EventType: eventType, Payload: payload, CreatedAt: s.clock()}, nil
	}
	return events[0], nil
}

func (s *Service) tripEventPayload(ctx context.Context, tenantID, routeID, eventType string, input transportdomain.TripEventInput) (map[string]any, error) {
	payload := map[string]any{}
	for key, value := range input.Payload {
		key = strings.TrimSpace(key)
		if key == "" || key == "actorUserId" || key == "source" || key == "studentId" || key == "stopId" || key == "note" {
			continue
		}
		payload[key] = value
	}
	studentID := strings.TrimSpace(input.StudentID)
	stopID := strings.TrimSpace(input.StopID)
	note := strings.TrimSpace(input.Note)
	if eventType == "student_boarded" || eventType == "student_left" || eventType == "student_absent" {
		if studentID == "" {
			return nil, ErrInvalidInput
		}
		if err := s.ensureStudentAssignedToRoute(ctx, tenantID, routeID, studentID); err != nil {
			return nil, err
		}
		payload["studentId"] = studentID
	}
	if eventType == "stop_arrived" || eventType == "stop_departed" {
		if stopID == "" {
			return nil, ErrInvalidInput
		}
		if err := s.ensureStopBelongsToRoute(ctx, tenantID, routeID, stopID); err != nil {
			return nil, err
		}
		payload["stopId"] = stopID
	}
	if studentID != "" && payload["studentId"] == nil {
		if err := s.ensureStudentAssignedToRoute(ctx, tenantID, routeID, studentID); err != nil {
			return nil, err
		}
		payload["studentId"] = studentID
	}
	if stopID != "" && payload["stopId"] == nil {
		if err := s.ensureStopBelongsToRoute(ctx, tenantID, routeID, stopID); err != nil {
			return nil, err
		}
		payload["stopId"] = stopID
	}
	if note != "" {
		payload["note"] = note
	}
	return payload, nil
}

func (s *Service) ensureStudentAssignedToRoute(ctx context.Context, tenantID, routeID, studentID string) error {
	assignments, err := s.repo.ListAssignmentsForRoute(ctx, tenantID, routeID)
	if err != nil {
		return err
	}
	for _, assignment := range assignments {
		if assignment.StudentID == studentID && assignment.Status == transportdomain.StatusActive {
			return nil
		}
	}
	return ErrForbidden
}

func (s *Service) ensureStopBelongsToRoute(ctx context.Context, tenantID, routeID, stopID string) error {
	stops, err := s.repo.ListStopsForRoute(ctx, tenantID, routeID)
	if err != nil {
		return err
	}
	for _, stop := range stops {
		if stop.ID == stopID {
			return nil
		}
	}
	return ErrInvalidInput
}

func (s *Service) DriverSummary(ctx context.Context, tenantID, driverUserID string) (transportdomain.DriverServiceSummary, error) {
	summary, ok, err := s.repo.DriverServiceSummary(ctx, tenantID, driverUserID)
	if err != nil {
		return transportdomain.DriverServiceSummary{}, err
	}
	if !ok {
		return transportdomain.DriverServiceSummary{}, ErrNotFound
	}
	if trip, ok, err := s.repo.ActiveServiceTripForDriver(ctx, tenantID, driverUserID); err != nil {
		return transportdomain.DriverServiceSummary{}, err
	} else if ok {
		summary.ActiveTrip = &trip
	}
	summary.UpdatedAt = s.clock()
	return summary, nil
}

func (s *Service) ActiveTrips(ctx context.Context, tenantID string) ([]transportdomain.Trip, error) {
	trips, err := s.repo.ListActiveServiceTrips(ctx, tenantID)
	if err != nil {
		return nil, err
	}
	now := s.clock()
	for i := range trips {
		copy := trips[i]
		trips[i].LiveStatus = buildServiceLiveStatus(&copy, nil, nil, now)
	}
	return trips, nil
}

func (s *Service) GuardianActiveTrip(ctx context.Context, tenantID, guardianUserID, studentID string) (transportdomain.Trip, error) {
	studentID = strings.TrimSpace(studentID)
	if studentID == "" || !s.repo.GuardianHasStudent(ctx, tenantID, guardianUserID, studentID) {
		return transportdomain.Trip{}, ErrForbidden
	}
	trip, ok, err := s.repo.ActiveServiceTripForStudent(ctx, tenantID, studentID)
	if err != nil {
		return transportdomain.Trip{}, err
	}
	if !ok {
		return transportdomain.Trip{}, ErrNotFound
	}
	summary, summaryOK, err := s.repo.GuardianServiceSummary(ctx, tenantID, studentID)
	if err == nil && summaryOK {
		stopLat, stopLng := guardianStopCoordinates(summary)
		trip.LiveStatus = buildServiceLiveStatus(&trip, stopLat, stopLng, s.clock())
	} else {
		trip.LiveStatus = buildServiceLiveStatus(&trip, nil, nil, s.clock())
	}
	return trip, nil
}

func (s *Service) RecordDriverLocation(ctx context.Context, tenantID, driverUserID, tripID string, input transportdomain.TripLocationInput) (transportdomain.TripLocation, error) {
	tripID = strings.TrimSpace(tripID)
	if tripID == "" || input.Latitude < -90 || input.Latitude > 90 || input.Longitude < -180 || input.Longitude > 180 {
		return transportdomain.TripLocation{}, ErrInvalidInput
	}
	capturedAt, err := normalizeCapturedAt(input.CapturedAt, s.clock())
	if err != nil {
		return transportdomain.TripLocation{}, err
	}
	location, err := s.repo.RecordServiceTripLocation(ctx, tenantID, driverUserID, tripID, input, capturedAt)
	if err != nil {
		return transportdomain.TripLocation{}, mapNotFound(err)
	}
	return location, nil
}

const (
	// Cihaz saati sunucudan en fazla bu kadar ileride olabilir; fazlası reddedilir.
	maxLocationClockSkew = 2 * time.Minute
	// Bundan eski konum noktaları canlı takip için anlamsızdır ve reddedilir.
	maxLocationAge = 24 * time.Hour
)

// normalizeCapturedAt cihazdan gelen zamanı sunucu saatine göre doğrular.
// Boşsa sunucu saati kullanılır; gelecekteki (2 dk üzeri) veya 24 saatten eski zamanlar reddedilir.
func normalizeCapturedAt(raw string, now time.Time) (time.Time, error) {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return now, nil
	}
	parsed, err := time.Parse(time.RFC3339, raw)
	if err != nil {
		return time.Time{}, ErrInvalidInput
	}
	if parsed.After(now.Add(maxLocationClockSkew)) || parsed.Before(now.Add(-maxLocationAge)) {
		return time.Time{}, errLocationTimeInvalid
	}
	if parsed.After(now) {
		// Küçük saat kaymalarında noktayı sunucu saatine sabitle.
		parsed = now
	}
	return parsed, nil
}

func (s *Service) ensureActiveTripForDriver(ctx context.Context, tenantID, driverUserID, routeID string) {
	summary, ok, err := s.repo.DriverServiceSummary(ctx, tenantID, driverUserID)
	if err != nil || !ok || len(summary.Routes) == 0 {
		return
	}
	if _, ok, err := s.repo.ActiveServiceTripForDriver(ctx, tenantID, driverUserID); err != nil || ok {
		return
	}
	route, found := selectDriverRoute(summary.Routes, routeID, s.clock())
	if !found {
		return
	}
	direction := route.Direction
	if direction == transportdomain.DirectionBoth {
		// Çift yönlü rotada seferin yönü günün saatine göre belirlenir.
		direction = directionForTime(s.clock())
	}
	_, _ = s.repo.StartServiceTrip(ctx, tenantID, driverUserID, route.ID, direction, s.clock())
}

// schoolLocation okul saatini (Türkiye) döndürür; tz verisi yoksa sabit UTC+3 kullanılır.
var schoolLocation = func() *time.Location {
	if loc, err := time.LoadLocation("Europe/Istanbul"); err == nil {
		return loc
	}
	return time.FixedZone("TRT", 3*60*60)
}()

// directionForTime öğleden önce sabah, sonrasında akşam yönünü döndürür.
func directionForTime(now time.Time) transportdomain.Direction {
	if now.In(schoolLocation).Hour() < 12 {
		return transportdomain.DirectionMorning
	}
	return transportdomain.DirectionEvening
}

// selectDriverRoute şoförün rotaları arasından başlatılacak rotayı seçer.
// routeID verilmişse o rota döner; aksi halde saate uygun yöndeki aktif rota,
// yoksa çift yönlü rota, o da yoksa ilk rota seçilir.
func selectDriverRoute(routes []transportdomain.Route, routeID string, now time.Time) (transportdomain.Route, bool) {
	if len(routes) == 0 {
		return transportdomain.Route{}, false
	}
	routeID = strings.TrimSpace(routeID)
	if routeID != "" {
		for _, route := range routes {
			if route.ID == routeID {
				return route, true
			}
		}
		return transportdomain.Route{}, false
	}
	candidates := make([]transportdomain.Route, 0, len(routes))
	for _, route := range routes {
		if route.Status == "" || route.Status == transportdomain.StatusActive {
			candidates = append(candidates, route)
		}
	}
	if len(candidates) == 0 {
		candidates = routes
	}
	want := directionForTime(now)
	for _, route := range candidates {
		if route.Direction == want {
			return route, true
		}
	}
	for _, route := range candidates {
		if route.Direction == transportdomain.DirectionBoth {
			return route, true
		}
	}
	return candidates[0], true
}

func normalizeDirection(value transportdomain.Direction) transportdomain.Direction {
	switch value {
	case transportdomain.DirectionEvening, transportdomain.DirectionBoth:
		return value
	default:
		return transportdomain.DirectionMorning
	}
}

func normalizeStatus(value transportdomain.Status) transportdomain.Status {
	switch value {
	case transportdomain.StatusPassive, transportdomain.StatusArchived:
		return value
	default:
		return transportdomain.StatusActive
	}
}

func normalizeStaffRole(value transportdomain.StaffRole) transportdomain.StaffRole {
	switch value {
	case transportdomain.StaffAttendant:
		return value
	default:
		return transportdomain.StaffDriver
	}
}

func normalizeTripEventType(value string) string {
	normalized := strings.TrimSpace(strings.ToLower(value))
	switch normalized {
	case "student_boarded", "student_left", "student_absent", "stop_arrived", "stop_departed", "delay_note", "incident", "manual_note":
		return normalized
	case "boarded":
		return "student_boarded"
	case "left":
		return "student_left"
	case "absent":
		return "student_absent"
	case "arrived":
		return "stop_arrived"
	case "departed":
		return "stop_departed"
	default:
		return ""
	}
}

func normalizeStops(input []transportdomain.RouteStopInput) ([]transportdomain.RouteStopInput, error) {
	out := make([]transportdomain.RouteStopInput, 0, len(input))
	for index, item := range input {
		item.ID = strings.TrimSpace(item.ID)
		item.Name = strings.TrimSpace(item.Name)
		item.PlannedTime = strings.TrimSpace(item.PlannedTime)
		if item.Name == "" || item.PlannedTime == "" {
			continue
		}
		plannedTime, ok := normalizeStopTime(item.PlannedTime)
		if !ok {
			return nil, errInvalidStopTime
		}
		item.PlannedTime = plannedTime
		if item.SortOrder <= 0 {
			item.SortOrder = index + 1
		}
		out = append(out, item)
	}
	return out, nil
}

// normalizeStopTime "7:45", "07:45" veya "07:45:00" biçimindeki saati "07:45" olarak döndürür.
func normalizeStopTime(value string) (string, bool) {
	for _, layout := range []string{"15:04", "15:04:05"} {
		if parsed, err := time.Parse(layout, value); err == nil {
			return parsed.Format("15:04"), true
		}
	}
	return "", false
}

const (
	maxPathPoints = 6000
	maxPathVia    = 60
)

// normalizePath güzergahı doğrular; geçersiz koordinat ya da aşırı büyük veri reddedilir.
func normalizePath(path *transportdomain.RoutePath) (*transportdomain.RoutePath, error) {
	if path == nil {
		return nil, nil
	}
	out := &transportdomain.RoutePath{}
	var err error
	if out.Outbound, err = normalizePathLeg(path.Outbound); err != nil {
		return nil, err
	}
	if out.Return, err = normalizePathLeg(path.Return); err != nil {
		return nil, err
	}
	return out, nil
}

func normalizePathLeg(leg *transportdomain.PathLeg) (*transportdomain.PathLeg, error) {
	if leg == nil || len(leg.Points) < 2 {
		return nil, nil
	}
	if len(leg.Points) > maxPathPoints || len(leg.Via) > maxPathVia {
		return nil, ErrInvalidInput
	}
	round := func(value float64) float64 { return math.Round(value*1e6) / 1e6 }
	out := &transportdomain.PathLeg{Points: make([][2]float64, 0, len(leg.Points))}
	for _, point := range leg.Points {
		if !validCoordinate(point[0], point[1]) {
			return nil, ErrInvalidInput
		}
		out.Points = append(out.Points, [2]float64{round(point[0]), round(point[1])})
	}
	for _, via := range leg.Via {
		if via.AfterStop < 0 || !validCoordinate(via.Latitude, via.Longitude) {
			return nil, ErrInvalidInput
		}
		out.Via = append(out.Via, transportdomain.PathVia{AfterStop: via.AfterStop, Latitude: round(via.Latitude), Longitude: round(via.Longitude)})
	}
	if leg.DistanceMeters > 0 && !math.IsInf(leg.DistanceMeters, 0) {
		out.DistanceMeters = math.Round(leg.DistanceMeters)
	}
	if leg.DurationSeconds > 0 && !math.IsInf(leg.DurationSeconds, 0) {
		out.DurationSeconds = math.Round(leg.DurationSeconds)
	}
	return out, nil
}

func validCoordinate(latitude, longitude float64) bool {
	if math.IsNaN(latitude) || math.IsNaN(longitude) {
		return false
	}
	return latitude >= -90 && latitude <= 90 && longitude >= -180 && longitude <= 180
}

func mapNotFound(err error) error {
	if err == nil {
		return nil
	}
	text := strings.ToLower(err.Error())
	if strings.Contains(text, "not found") || strings.Contains(text, "no rows") {
		return ErrNotFound
	}
	if strings.Contains(text, "sqlstate 23503") || strings.Contains(text, "foreign key") {
		return ErrNotFound
	}
	if strings.Contains(text, "sqlstate 23505") || strings.Contains(text, "duplicate key") {
		return ErrConflict
	}
	// Geçersiz UUID/saat gibi biçim hataları istemci kaynaklıdır.
	if strings.Contains(text, "sqlstate 22p02") || strings.Contains(text, "sqlstate 22007") || strings.Contains(text, "sqlstate 22008") || strings.Contains(text, "invalid input syntax") {
		return ErrInvalidInput
	}
	return err
}

func mapVehicleError(err error) error {
	mapped := mapNotFound(err)
	if errors.Is(mapped, ErrConflict) {
		return errDuplicatePlate
	}
	return mapped
}

func mapAssignmentError(err error) error {
	mapped := mapNotFound(err)
	if errors.Is(mapped, ErrNotFound) {
		return errAssignmentRefMissing
	}
	return mapped
}
