package main

import (
	"context"
	"log/slog"
	"net/http"
	"os"
	schooldomain "ots/backend/internal/domain/school"
	"strings"
	"time"
	_ "time/tzdata"

	academicapp "ots/backend/internal/app/academic"
	aiapp "ots/backend/internal/app/ai"
	announcementapp "ots/backend/internal/app/announcement"
	attendanceapp "ots/backend/internal/app/attendance"
	billingapp "ots/backend/internal/app/billing"
	dashboardapp "ots/backend/internal/app/dashboard"
	guardianapp "ots/backend/internal/app/guardian"
	guidanceapp "ots/backend/internal/app/guidance"
	homeworkapp "ots/backend/internal/app/homework"
	identityapp "ots/backend/internal/app/identity"
	lifeapp "ots/backend/internal/app/life"
	observationapp "ots/backend/internal/app/observation"
	pushapp "ots/backend/internal/app/push"
	schedulingapp "ots/backend/internal/app/scheduling"
	schoolapp "ots/backend/internal/app/school"
	studentapp "ots/backend/internal/app/student"
	studentimportapp "ots/backend/internal/app/studentimport"
	superadminapp "ots/backend/internal/app/superadmin"
	transportapp "ots/backend/internal/app/transport"
	identitydomain "ots/backend/internal/domain/identity"
	httphandlers "ots/backend/internal/http/handlers"
	"ots/backend/internal/http/middleware"
	platformauth "ots/backend/internal/platform/auth"
	"ots/backend/internal/platform/config"
	"ots/backend/internal/platform/mailer"
	"ots/backend/internal/platform/migrate"
	"ots/backend/internal/platform/openai"
	platformpush "ots/backend/internal/platform/push"
	"ots/backend/internal/platform/storage"
	"ots/backend/internal/repository/memory"
	"ots/backend/internal/repository/postgres"
)

func main() {
	// Ders saatleri, yoklama pencereleri ve "bugün" hesapları yerel saatle yapılır. Konteynerler
	// genelde UTC çalıştığı için TZ verilmemişse okulların saat dilimi varsayılır.
	if strings.TrimSpace(os.Getenv("TZ")) == "" {
		if loc, err := time.LoadLocation("Europe/Istanbul"); err == nil {
			time.Local = loc
		}
	}
	cfg := config.Load()
	schooldomain.SetSuspendedModules(cfg.SuspendedModules)
	logger := slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{Level: cfg.LogLevel}))
	jwtIssuer := platformauth.NewJWT(cfg.JWTSecret, 8*time.Hour, 7*24*time.Hour)

	memoryStore := memory.NewStore(time.Now)
	identityRepo := identityapp.Repository(memoryStore)
	superAdminRepo := superadminapp.Repository(memoryStore)

	var schoolRepo schoolapp.Repository = memoryStore
	var schedulingRepo schedulingapp.Repository = memoryStore
	var academicRepo academicapp.Repository = memoryStore
	var dashboardRepo dashboardapp.Repository = memoryStore
	var observationRepo observationapp.Repository = memoryStore
	var attendanceRepo attendanceapp.Repository = memoryStore
	var guardianRepo guardianapp.Repository = memoryStore
	var guidanceRepo guidanceapp.Repository = memoryStore
	var aiRepo aiapp.Repository = memoryStore
	var billingRepo billingapp.Repository = memoryStore
	var transportRepo transportapp.Repository = memoryStore
	var lifeRepo lifeapp.Repository = memoryStore
	var pushRepo pushapp.Repository = memoryStore
	var announcementRepo announcementapp.Repository = memoryStore
	var studentImportRepo studentimportapp.Repository = memoryStore
	var auditWriter middleware.AuditWriter = memoryStore.RecordOperationalAudit
	var homeworkRepo homeworkapp.Repository = memory.NewSeededHomeworkStore(memoryStore, time.Now)
	var studentRepo studentapp.Repository = memoryStore
	var delegationStore httphandlers.DelegationStore = memoryStore
	var staffStore httphandlers.StaffStore = memoryStore

	// Üretimde varsayılan imza anahtarıyla çalışmak, herkesin istediği hesap için token üretebilmesi demektir.
	if cfg.Environment == "production" && (strings.TrimSpace(cfg.JWTSecret) == "" || cfg.JWTSecret == config.DefaultJWTSecret || len(cfg.JWTSecret) < 32) {
		logger.Error("JWT_SECRET üretimde en az 32 karakterlik rastgele bir değer olmalıdır; varsayılan anahtarla başlatılmaz")
		os.Exit(1)
	}

	postgresStore, err := postgres.NewStore(context.Background(), cfg.DatabaseURL, time.Now)
	if err != nil {
		if cfg.Environment == "production" || !cfg.AllowInMemoryFallback {
			logger.Error("postgres connection failed", slog.String("error", err.Error()))
			os.Exit(1)
		}
		logger.Warn("postgres unavailable, using in-memory repository", slog.String("error", err.Error()))
	} else {
		defer func() {
			if err := postgresStore.Close(); err != nil {
				logger.Warn("postgres close failed", slog.String("error", err.Error()))
			}
		}()
		identityRepo = postgresStore
		superAdminRepo = postgresStore
		schoolRepo = postgresStore
		schedulingRepo = postgresStore
		academicRepo = postgresStore
		dashboardRepo = postgresStore
		observationRepo = postgresStore
		attendanceRepo = postgresStore
		guardianRepo = postgresStore
		guidanceRepo = postgresStore
		aiRepo = postgresStore
		billingRepo = postgresStore
		transportRepo = postgresStore
		lifeRepo = postgresStore
		pushRepo = postgresStore
		announcementRepo = postgresStore
		studentImportRepo = postgresStore
		homeworkRepo = postgresStore
		studentRepo = postgresStore
		delegationStore = postgresStore
		staffStore = postgresStore
		auditWriter = postgresStore.RecordOperationalAudit
		logger.Info("postgres repository connected")
		applied, migrateErr := migrate.Apply(context.Background(), cfg.DatabaseURL, logger)
		if migrateErr != nil {
			logger.Error("migrations failed", slog.String("error", migrateErr.Error()))
			os.Exit(1)
		}
		if applied > 0 {
			logger.Info("migrations applied", slog.Int("count", applied))
		} else {
			logger.Info("migrations up to date")
		}
		// İlk şifre ataması tablolar oluştuktan sonra yapılmalı; temiz kurulumda migration'lardan önce çalışırsa hiçbir şey olmaz.
		if initial := os.Getenv("SUPERADMIN_INITIAL_PASSWORD"); initial != "" {
			if set, err := postgresStore.BootstrapSuperAdmin(context.Background(), initial); err != nil {
				logger.Error("süper admin ilk şifresi atanamadı", slog.String("error", err.Error()))
			} else if set {
				logger.Warn("süper admin ilk şifresi atandı; ilk girişte değiştirilecek. SUPERADMIN_INITIAL_PASSWORD artık kaldırılabilir")
			}
		}
	}

	schoolService := schoolapp.NewService(schoolRepo)
	academicService := academicapp.NewService(academicRepo, time.Now)
	observationService := observationapp.NewService(observationRepo)
	openAIClient := openai.NewHTTPClient(openai.Config{
		APIKey:        os.Getenv("OPENAI_API_KEY"),
		Model:         cfg.AIModel,
		StoreResponse: cfg.AIStoreResponses,
		Timeout:       time.Duration(cfg.AITimeoutSeconds) * time.Second,
	})
	aiService := aiapp.NewService(aiapp.Dependencies{
		Repo:         aiRepo,
		School:       schoolService,
		Observation:  observationService,
		Guidance:     guidanceapp.NewService(guidanceRepo),
		Dashboard:    dashboardapp.NewService(dashboardRepo),
		Guardian:     guardianapp.NewService(guardianRepo),
		SuperAdmin:   superadminapp.NewService(superAdminRepo),
		Attendance:   attendanceapp.NewService(attendanceRepo),
		Scheduling:   schedulingapp.NewService(schedulingRepo),
		OpenAI:       openAIClient,
		EnvOpenAIKey: os.Getenv("OPENAI_API_KEY"),
		Clock:        time.Now,
		Config: aiapp.Config{
			Model:             cfg.AIModel,
			StoreResponse:     cfg.AIStoreResponses,
			DailyMessageLimit: cfg.AIDailyMessageLimit,
			RetentionDays:     cfg.AIRetentionDays,
			UseLLM:            cfg.AIUseLLM,
		},
	})

	homeworkService := homeworkapp.NewService(homeworkRepo, time.Now)
	billingService := billingapp.NewService(billingRepo, time.Now)
	transportService := transportapp.NewService(transportRepo, time.Now)
	lifeService := lifeapp.NewService(lifeRepo, time.Now)
	var pushSender platformpush.Sender = platformpush.NewExpoSender(os.Getenv("EXPO_ACCESS_TOKEN"), logger)
	if strings.TrimSpace(os.Getenv("EXPO_PUSH_ENABLED")) == "false" {
		pushSender = platformpush.NewNoopSender(logger)
	}
	pushService := pushapp.NewService(pushRepo, pushSender)
	announcementService := announcementapp.NewService(announcementRepo, time.Now)
	studentImportService := studentimportapp.NewService(studentImportRepo, time.Now)
	var fileRegistry storage.FileRegistry
	if postgresStore != nil {
		fileRegistry = postgresStore
	}
	fileStorage := storage.NewLocal(storage.LocalConfig{
		BaseDir:        cfg.FileStoragePath,
		BaseURL:        cfg.FileStorageBaseURL,
		MaxUploadBytes: int64(cfg.FileUploadMaxMB) << 20,
		Registry:       fileRegistry,
	})

	identityService := identityapp.NewService(identityRepo, jwtIssuer, time.Now)
	twoFactorStore := identityapp.TwoFactorStore(memoryStore)
	if postgresStore != nil {
		twoFactorStore = postgresStore
	}
	var twoFactorRoles []identitydomain.Role
	for _, role := range cfg.TwoFactorRequiredRoles {
		if role != "none" {
			twoFactorRoles = append(twoFactorRoles, identitydomain.Role(role))
		}
	}
	identityService.ConfigureTwoFactor(twoFactorStore, cfg.JWTSecret, twoFactorRoles...)
	// E-posta: SMTP ayarları yönetim panelinden girilir; her gönderimde güncel ayar okunur.
	var mailTest func(ctx context.Context) (string, error)
	if postgresStore != nil {
		identityService.SetPasswordResetSender(func(ctx context.Context, email string, token string) error {
			mailConfig, enabled, err := postgresStore.MailDelivery(ctx)
			if err == nil && !enabled {
				logger.Warn("şifre sıfırlama e-postası gönderilmedi: e-posta ayarları kapalı ya da eksik")
				return nil
			}
			if err == nil {
				err = mailer.Send(ctx, mailConfig, mailer.PasswordReset(email, cfg.PanelURL, token))
			}
			if err != nil {
				logger.Error("şifre sıfırlama e-postası gönderilemedi", slog.String("error", err.Error()))
			}
			return err
		})
		identityService.SetTwoFactorCodeSender(
			func(ctx context.Context) bool {
				_, enabled, err := postgresStore.MailDelivery(ctx)
				return err == nil && enabled
			},
			func(ctx context.Context, email string, code string) error {
				mailConfig, enabled, err := postgresStore.MailDelivery(ctx)
				if err == nil && !enabled {
					err = mailer.ErrNotConfigured
				}
				if err == nil {
					err = mailer.Send(ctx, mailConfig, mailer.TwoFactorCode(email, code, 10))
				}
				if err != nil {
					logger.Error("doğrulama kodu e-postası gönderilemedi", slog.String("error", err.Error()))
				}
				return err
			},
		)
		mailTest = func(ctx context.Context) (string, error) {
			mailConfig, enabled, err := postgresStore.MailDelivery(ctx)
			if err != nil {
				return "", err
			}
			if !enabled {
				return "", mailer.ErrNotConfigured
			}
			return mailConfig.FromEmail, mailer.Send(ctx, mailConfig, mailer.Test(mailConfig.FromEmail))
		}
	}
	handlers := httphandlers.New(httphandlers.Dependencies{
		Identity:      identityService,
		MailTest:      mailTest,
		School:        schoolService,
		Scheduling:    schedulingapp.NewService(schedulingRepo),
		Academic:      academicService,
		Attendance:    attendanceapp.NewService(attendanceRepo),
		Observation:   observationService,
		Guardian:      guardianapp.NewService(guardianRepo),
		Guidance:      guidanceapp.NewService(guidanceRepo),
		Homework:      homeworkService,
		Student:       studentapp.NewService(studentRepo),
		Dashboard:     dashboardapp.NewService(dashboardRepo),
		SuperAdmin:    superadminapp.NewService(superAdminRepo),
		Billing:       billingService,
		Transport:     transportService,
		Life:          lifeService,
		AI:            aiService,
		Push:          pushService,
		Announcements: announcementService,
		StudentImport: studentImportService,
		FileStorage:   fileStorage,
		Delegation:    delegationStore,
		Staff:         staffStore,
		Clock:         time.Now,
	})

	go func() {
		run := func() {
			if _, err := aiService.RunRetentionAll(context.Background()); err != nil {
				logger.Warn("ai retention job failed", slog.String("error", err.Error()))
			}
		}
		run()
		ticker := time.NewTicker(24 * time.Hour)
		defer ticker.Stop()
		for range ticker.C {
			run()
		}
	}()

	go func() {
		runGuidance := func() {
			pushService.RunGuidanceRemindersAllTenants(context.Background())
		}
		runGuidance()
		guidanceTicker := time.NewTicker(12 * time.Hour)
		defer guidanceTicker.Stop()
		for range guidanceTicker.C {
			runGuidance()
		}
	}()

	go func() {
		runPrincipalAttendance := func() {
			pushService.RunPrincipalAttendanceRemindersAllTenants(context.Background())
		}
		runPrincipalAttendance()
		attendanceTicker := time.NewTicker(2 * time.Hour)
		defer attendanceTicker.Stop()
		for range attendanceTicker.C {
			runPrincipalAttendance()
		}
	}()

	go func() {
		runBilling := func() {
			pushService.RunBillingRemindersAllTenants(context.Background())
		}
		runBilling()
		billingTicker := time.NewTicker(24 * time.Hour)
		defer billingTicker.Stop()
		for range billingTicker.C {
			runBilling()
		}
	}()

	go func() {
		runScheduled := func() {
			published, err := announcementService.PublishDueScheduled(context.Background())
			if err != nil {
				logger.Warn("scheduled announcement job failed", slog.String("error", err.Error()))
				return
			}
			for _, item := range published {
				userIDs, resolveErr := announcementService.ResolveTargetUserIDs(context.Background(), item.TenantID, item.Audiences)
				if resolveErr != nil {
					continue
				}
				pushService.NotifyAnnouncementToUsers(context.Background(), item.TenantID, item.ID, item.Title, item.Body, userIDs)
			}
		}
		runScheduled()
		announcementTicker := time.NewTicker(5 * time.Minute)
		defer announcementTicker.Stop()
		for range announcementTicker.C {
			runScheduled()
		}
	}()

	mux := http.NewServeMux()
	handlers.Register(mux)

	middlewares := []middleware.Middleware{
		middleware.Recoverer(logger),
		middleware.RequestID(),
		middleware.Logger(logger),
		middleware.SecurityHeaders(),
		middleware.CORS(cfg.CORSAllowedOrigins),
		// JSON istekleri 1 MB, dosya yüklemeleri yükleme sınırı + 1 MB ile sınırlıdır.
		middleware.BodyLimit(1<<20, (int64(cfg.FileUploadMaxMB)+1)<<20),
		middleware.JWTAuth(jwtIssuer, identityService),
		// Rol denetimlerinden önce: müdürün sayfa yetkisi verdiği öğretmen o sayfada müdür gibi çalışır.
		middleware.DelegatedAccess(delegationStore),
		middleware.SuspendedModules(),
		middleware.StudentAccess(),
		middleware.StaffAccess(),
		middleware.AIRateLimit(cfg.AIMessagesPerMinute),
	}
	if postgresStore != nil {
		middlewares = append(middlewares,
			middleware.UserScopes(postgresStore),
		)
	}
	middlewares = append(middlewares, middleware.OperationalAudit(auditWriter))
	stack := middleware.Chain(middlewares...)

	var router http.Handler = mux
	if postgresStore != nil {
		// Kimlikler yalnızca PostgreSQL'de UUID'dir; bellek içi geliştirme deposu kısa kimlik kullanır.
		router = middleware.PathIDs(mux)
	}

	server := &http.Server{
		Addr:              cfg.HTTPAddr,
		Handler:           stack(router),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       10 * time.Second,
		WriteTimeout:      20 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	logger.Info("api server starting", slog.String("addr", cfg.HTTPAddr), slog.String("env", cfg.Environment))
	if err := server.ListenAndServe(); err != nil && err != http.ErrServerClosed {
		logger.Error("api server stopped", slog.String("error", err.Error()))
		os.Exit(1)
	}
}
