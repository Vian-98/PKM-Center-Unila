package main

import (
	"crypto/rand"
	"fmt"
	"log"
	"os"
	"strings"
	"time"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
	"pkm-center/backend/internal/config"
	"pkm-center/backend/internal/handlers"
	"pkm-center/backend/internal/middleware"
	"pkm-center/backend/internal/models"
	"pkm-center/backend/migrations"
)

func main() {
	db := config.Database()
	// Skema v2 dikelola oleh migrasi SQL (backend/migrations). GORM AutoMigrate
	// hanya dipakai untuk tabel CMS transisional yang belum punya padanan v2.
	if err := migrations.Run(db); err != nil {
		log.Fatal(err)
	}
	if err := db.AutoMigrate(&models.Content{}, &models.Timeline{}, &models.Pedoman{}, &models.Portfolio{}); err != nil {
		log.Fatal(err)
	}
	seedUsers(db)
	seedContent(db)
	seedInfo(db)
	seedV2(db)
	secret := config.Env("JWT_SECRET", "development-secret")
	r := gin.Default()
	r.Use(cors.New(cors.Config{
		AllowOrigins: []string{
			config.Env("CORS_ORIGIN", "http://localhost:5173"),
			"http://localhost:5173",
			"http://127.0.0.1:5173",
			"http://localhost:3000",
			"http://127.0.0.1:3000",
			"http://pkm.makroboi.site",
			"https://pkm.makroboi.site",
			"http://pkmcenter.makroboi.site",
			"https://pkmcenter.makroboi.site",
		},
		AllowMethods:     []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"},
		AllowHeaders:     []string{"Origin", "Content-Type", "Authorization"},
		AllowCredentials: true,
	}))
	uploadDir := config.Env("UPLOAD_DIR", "uploads")
	_ = os.MkdirAll(uploadDir, 0o755)
	r.Static("/uploads", uploadDir)
	r.GET("/health", func(c *gin.Context) { c.JSON(200, gin.H{"status": "ok"}) })
	auth := handlers.AuthHandler{DB: db, Secret: secret}
	content := handlers.ContentHandler{DB: db}
	timeline := handlers.TimelineHandler{DB: db}
	pedoman := handlers.PedomanHandler{DB: db}
	portfolio := handlers.PortfolioHandler{DB: db}
	feedback := handlers.FeedbackHandler{DB: db}
	stats := handlers.StatsHandler{DB: db}
	contact := handlers.ContactHandler{DB: db}
	dosen := handlers.DosenHandler{DB: db}
	reviewer := handlers.ReviewerHandler{DB: db}
	periods := handlers.PeriodHandler{DB: db}
	msgFeedback := handlers.MessageFeedbackHandler{DB: db}
	student := handlers.StudentHandler{DB: db}
	ai := handlers.AIHandler{DB: db}
	idea := handlers.IdeaHandler{DB: db}

	api := r.Group("/api")
	api.POST("/auth/login", auth.Login)
	api.POST("/auth/logout", auth.Logout)
	api.GET("/auth/logout", auth.Logout)
	api.POST("/auth/register", auth.RegisterStudent)
	api.POST("/auth/upload-ktm", auth.UploadKTM)
	api.GET("/auth/me", middleware.RequireAuth(secret), auth.Me)
	api.POST("/auth/switch-role", middleware.RequireAuth(secret), auth.SwitchRole)
	api.PUT("/auth/profile", middleware.RequireAuth(secret), auth.UpdateProfile)
	api.GET("/content", content.ListPublic)
	api.GET("/content/:id", content.GetPublic)
	api.GET("/timeline", timeline.List)
	api.GET("/periods/active", periods.Active) // periode yang sedang dibuka (publik, untuk beranda)
	api.GET("/pedoman", pedoman.List)
	api.GET("/portfolio", portfolio.List)
	api.GET("/stats", stats.List)
	api.GET("/contact", contact.Get)
	api.GET("/fields", idea.ListFields) // daftar bidang baku (form ide, proposal, admin)
	api.POST("/feedback", feedback.Create)

	// --- Modul Admin Akun (Verifikasi KTM & Manajemen Akun Mahasiswa) ---
	adminAkunGroup := api.Group("/admin-akun", middleware.RequireAuth(secret, "admin_akun", "admin"))
	adminAkunGroup.GET("/students", auth.ListStudentsForVerification)
	adminAkunGroup.PUT("/students/:id/status", auth.UpdateStudentStatus)
	adminAkunGroup.DELETE("/students/:id", auth.DeleteStudentAccount)

	// --- Modul Idea Lab & AI Assistant (9Router Gateway) ---
	api.POST("/ai/brainstorm", middleware.OptionalAuth(secret), ai.Brainstorm)
	api.GET("/ai/status", ai.GetStatus)
	api.GET("/ai/history", middleware.OptionalAuth(secret), ai.GetHistory)
	api.DELETE("/ai/history", middleware.OptionalAuth(secret), ai.ClearHistory)


	// --- Modul Dosen Pembimbing ---
	dosenGroup := api.Group("/dosen", middleware.RequireAuth(secret, "dosen", "admin"))
	dosenGroup.GET("/overview", dosen.GetOverview)
	dosenGroup.GET("/proposals", dosen.GetProposals)
	dosenGroup.GET("/requests", dosen.GetRequests)
	dosenGroup.PUT("/requests/:id/respond", dosen.RespondRequest)
	dosenGroup.GET("/guidance", dosen.GetGuidanceSessions)
	dosenGroup.POST("/guidance", dosen.CreateGuidanceSession)
	dosenGroup.PUT("/guidance/:id", dosen.UpdateGuidanceSession)
	dosenGroup.DELETE("/guidance/:id", dosen.DeleteGuidanceSession)

	// --- Modul Reviewer ---
	reviewerGroup := api.Group("/reviewer", middleware.RequireAuth(secret, "reviewer", "admin"))
	reviewerGroup.GET("/overview", reviewer.GetOverview)
	reviewerGroup.GET("/fields", idea.ReviewerFields)
	reviewerGroup.GET("/ideas", idea.ReviewerList)
	reviewerGroup.POST("/ideas/:id/decision", idea.ReviewerDecide)
	reviewerGroup.GET("/assignments", reviewer.GetAssignments)
	reviewerGroup.GET("/assignments/:id", reviewer.GetAssignmentDetail)
	reviewerGroup.POST("/assignments/:id/save", reviewer.SaveReview)
	reviewerGroup.POST("/assignments/:id/submit", reviewer.SubmitReview)
	reviewerGroup.POST("/assignments/:id/ai-check", ai.CheckFormatAI)
	api.POST("/ai/format", middleware.RequireAuth(secret, "mahasiswa", "reviewer", "admin"), ai.CheckFormatAI)

	// --- Modul Pesan & Feedback ---
	authGroup := api.Group("", middleware.RequireAuth(secret))
	authGroup.GET("/messages/contacts", msgFeedback.GetContacts)
	authGroup.GET("/messages/conversations", msgFeedback.GetConversations)
	authGroup.GET("/messages/thread/:contactId", msgFeedback.GetThread)
	authGroup.DELETE("/messages/thread/:contactId", msgFeedback.HideThread)
	authGroup.POST("/messages/send", msgFeedback.SendMessage)
	authGroup.GET("/feedback/proposal/:proposalId", msgFeedback.GetProposalFeedback)
	authGroup.POST("/feedback/proposal/:proposalId", msgFeedback.CreateProposalFeedback)

	// --- Modul Portal Mahasiswa (Anggota 2: Favian) ---
	api.GET("/proposals/track", student.TrackProposal) // publik: lacak status via NPM
	api.GET("/students", student.GetStudents)          // publik: direktori mahasiswa terdaftar di database
	studentGroup := api.Group("/student", middleware.RequireAuth(secret, "mahasiswa", "admin"))
	studentGroup.GET("/dashboard", student.GetDashboard)
	studentGroup.GET("/ideas", idea.StudentList)
	studentGroup.POST("/ideas", idea.StudentSubmit)
	studentGroup.PUT("/ideas/:id", idea.StudentUpdate)
	studentGroup.GET("/schemes", student.GetSchemes)
	studentGroup.GET("/supervisors", student.GetSupervisors)
	studentGroup.GET("/students", student.GetStudents)
	studentGroup.POST("/proposals", student.CreateProposal)
	studentGroup.GET("/proposals/:id", student.GetProposalDetail)
	studentGroup.DELETE("/proposals/:id", student.DeleteProposal)
	studentGroup.POST("/proposals/upload", student.UploadProposalDocument)
	studentGroup.POST("/upload", student.UploadStudentFile)
	studentGroup.GET("/notifications", student.GetNotifications)
	studentGroup.POST("/notifications/read", student.MarkNotificationsRead)
	studentGroup.GET("/logbook", student.GetLogbook)
	studentGroup.POST("/logbook", student.CreateLogbook)
	studentGroup.GET("/invitations", student.GetTeamInvitations)
	studentGroup.POST("/invitations", student.SendTeamInvitation)
	studentGroup.DELETE("/invitations/:id", student.CancelTeamInvitation)
	studentGroup.POST("/invitations/:id/respond", student.RespondTeamInvitation)
	studentGroup.GET("/team", student.GetTeamManagement)
	studentGroup.POST("/team", student.EnsureOrUpdateTeam)
	studentGroup.PUT("/team", student.EnsureOrUpdateTeam)
	studentGroup.DELETE("/team/members/:studentId", student.RemoveTeamMember)
	studentGroup.GET("/vacancies", student.ListVacancies)
	studentGroup.POST("/vacancies", student.CreateVacancy)
	studentGroup.DELETE("/vacancies/:id", student.DeleteVacancy)
	studentGroup.POST("/vacancies/:id/apply", student.ApplyToVacancy)
	studentGroup.POST("/join-requests/:id/respond", student.RespondJoinRequest)
	studentGroup.POST("/supervisor-requests", student.RequestSupervisor)

	// --- Modul Admin ---
	admin := api.Group("/admin", middleware.RequireAuth(secret, "admin"))
	admin.GET("/overview", func(c *gin.Context) { c.JSON(200, gin.H{"message": "Selamat datang, Admin PKM Center"}) })
	admin.GET("/content", content.ListAdmin)
	admin.POST("/content", content.Create)
	admin.POST("/content/upload", content.Upload)
	admin.PUT("/content/:id", content.Update)
	admin.DELETE("/content/:id", content.Delete)
	admin.GET("/timeline", timeline.List)
	admin.POST("/timeline", timeline.Create)
	admin.PUT("/timeline/:id", timeline.Update)
	admin.DELETE("/timeline/:id", timeline.Delete)
	admin.GET("/pedoman", pedoman.List)
	admin.POST("/pedoman", pedoman.Create)
	admin.PUT("/pedoman/:id", pedoman.Update)
	admin.DELETE("/pedoman/:id", pedoman.Delete)
	admin.GET("/portfolio", portfolio.List)
	admin.POST("/portfolio", portfolio.Create)
	admin.PUT("/portfolio/:id", portfolio.Update)
	admin.DELETE("/portfolio/:id", portfolio.Delete)
	admin.GET("/feedback", feedback.List)
	admin.PUT("/feedback/:id/read", feedback.MarkRead)
	admin.DELETE("/feedback/:id", feedback.Delete)
	admin.GET("/stats", stats.List)
	admin.GET("/contact", contact.Get)
	admin.PUT("/contact", contact.Update)
	admin.GET("/ai/overview", ai.AdminOverview)
	admin.GET("/ai/history", ai.AdminHistory)
	admin.DELETE("/ai/history/:id", ai.AdminDeleteHistory)
	admin.GET("/reviewers", idea.AdminListReviewers)
	admin.PUT("/reviewers/:id/fields", idea.AdminSetReviewerFields)
	admin.GET("/periods", periods.List)
	admin.POST("/periods", periods.Create)
	admin.PUT("/periods/:id", periods.Update)
	admin.DELETE("/periods/:id", periods.Delete)
	r.Run(":" + config.Env("PORT", "8080"))
}


type seedContentItem struct {
	Type, Title, Category, Description, Body, MediaURL, ThumbnailURL, Color string
	DaysAgo                                                                 int
}

func seedContent(db *gorm.DB) {
	items := []seedContentItem{
		// --- BERITA (9 item) ---
		{Type: "news", Title: "Pendaftaran pendampingan proposal PKM segera dibuka", Category: "Pengumuman", DaysAgo: 1,
			Description:  "Siapkan ide terbaikmu dan ikuti sesi pendampingan awal bersama PKM Center.",
			ThumbnailURL: "https://images.unsplash.com/photo-1528605248644-14dd04022da1?auto=format&fit=crop&w=1200&q=70", Color: "gold",
			Body: "PKM Center Universitas Lampung membuka kembali pendaftaran sesi pendampingan awal bagi mahasiswa yang ingin menyusun proposal Program Kreativitas Mahasiswa (PKM). Sesi ini terbuka untuk seluruh fakultas dan jenjang, tanpa perlu membawa draft final.\n\nPendampingan dipandu oleh fasilitator yang berpengalaman dalam pengelolaan PKM, mulai dari pemilihan skema, perumusan masalah, hingga strategi penyusunan luaran. Mahasiswa yang baru pertama kali mengenal PKM juga dipersilakan hadir untuk bertanya dan melihat contoh proposal yang pernah didanai.\n\nPendaftaran dilakukan melalui formulir daring yang akan diumumkan di halaman berita ini. Tempat terbatas sehingga peserta diprioritaskan berdasarkan urutan pendaftaran. Pantau kanal resmi PKM Center Unila untuk jadwal dan tata cara selengkapnya."},
		{Type: "news", Title: "Meracik gagasan menjadi proposal yang berdampak", Category: "Kegiatan", DaysAgo: 8,
			Description:  "Catatan dari kelas intensif pengembangan proposal bagi mahasiswa Unila.",
			ThumbnailURL: "https://images.unsplash.com/photo-1531482615713-2afd69097998?auto=format&fit=crop&w=1200&q=70", Color: "blue",
			Body: "Kelas intensif pengembangan proposal PKM kembali digelar PKM Center Unila. Peserta diajak menyusun kerangka proposal dari pertanyaan penelitian yang jernih, bukan sekadar menumpuk latar belakang.\n\nMateri mencakup cara membaca pedoman, menyusun metodologi yang realistis, serta menyelaraskan luaran dengan indikator keberhasilan. Setiap kelompok mendapat sesi konsultasi langsung sehingga revisi proposal berjalan lebih cepat dan terarah.\n\nKelas ditutup dengan presentasi singkat antarkelompok dan umpan balik dari fasilitator. Catatan dari kelas ini akan dibagikan sebagai panduan ringkas agar peserta bisa menerapkannya menjelang penutupan pengusulan."},
		{Type: "news", Title: "Merayakan karya dan kolaborasi mahasiswa Unila", Category: "Prestasi", DaysAgo: 15,
			Description:  "Ruang apresiasi untuk perjalanan tim PKM dari kampus ke masyarakat.",
			ThumbnailURL: "https://images.unsplash.com/photo-1522071820081-009f0129c71c?auto=format&fit=crop&w=1200&q=70", Color: "red",
			Body: "Perjalanan tim PKM Unila dari kampus menuju masyarakat kembali dirayakan dalam pertemuan apresiasi tahunan PKM Center. Kegiatan ini menjadi ruang bertukar cerita antartim yang telah menyelesaikan pendanaannya.\n\nBerbagai skema tampil berbagi pengalaman, dari pengabdian masyarakat, produk kewirausahaan, hingga karya inovatif. Banyak tim mengungkapkan bahwa kunci keberhasilan mereka adalah kolaborasi lintas disiplin dan konsistensi melakukan riset kecil sejak awal.\n\nMomen ini juga menjadi bahan evaluasi PKM Center untuk merancang pendampingan tahun berikutnya. Rekaman dan dokumentasi acara dapat dilihat pada halaman galeri."},
		{Type: "news", Title: "Mengenal lintasan skema Program Kreativitas Mahasiswa", Category: "Info PKM", DaysAgo: 22,
			Description:  "Panduan awal memilih skema yang sesuai dengan pertanyaan dan gagasanmu.",
			ThumbnailURL: "https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?auto=format&fit=crop&w=1200&q=70", Color: "green",
			Body: "PKM memiliki beragam skema yang disesuaikan dengan jenis gagasan dan luaran yang ingin dicapai. Memahami lintasan skema sejak awal membantu mahasiswa memilih jalur yang paling sesuai dengan pertanyaan dan kapasitas timnya.\n\nSecara umum skema PKM terbagi dalam bidang riset, kewirausahaan, pengabdian masyarakat, karya inovatif, gagasan futuristik, serta penulisan ilmiah dan karsa cipta. Setiap skema memiliki pedoman, batasan anggota, dan luaran minimal yang berbeda.\n\nPKM Center Unila menyediakan pendampingan orientasi skema setiap awal periode pengusulan. Mahasiswa dapat datang ke sesi orientasi atau menghubungi kanal resmi untuk bertanya sebelum menentukan pilihan skema."},
		{Type: "news", Title: "Klinik proposal: dari riset ke aksi nyata", Category: "Kegiatan", DaysAgo: 29,
			Description:  "Belajar menyusun alur proposal yang kuat, jernih, dan mudah dipahami.",
			ThumbnailURL: "https://images.unsplash.com/photo-1517048676732-d65bc937f952?auto=format&fit=crop&w=1200&q=70", Color: "gold",
			Body: "Klinik proposal PKM Center menghadirkan sesi konsultasi satu-per-satu bagi mahasiswa yang draft proposalnya telah mentok di tahap tertentu. Klinik ini dirancang untuk menjawab kebuntuan teknis, bukan sekadar ceramah umum.\n\nSetiap sesi dibatasi agar fasilitator dapat membaca naskah dan memberikan catatan yang spesifik: alur masalah, kesesuaian metode, anggaran, hingga jadwal pelaksanaan. Mahasiswa membawa draft digital dan pulang dengan daftar revisi yang jelas.\n\nKlinik diselenggarakan rutin menjelang tenggat pengusulan. Jadwal sesi diumumkan di halaman berita dan media sosial PKM Center Unila."},
		{Type: "news", Title: "Agenda PKM Center untuk semester ini", Category: "Pengumuman", DaysAgo: 36,
			Description:  "Simpan tanggal penting untuk pelatihan, klinik, dan sesi konsultasi.",
			ThumbnailURL: "https://images.unsplash.com/photo-1551836022-d5d88e9218df?auto=format&fit=crop&w=1200&q=70", Color: "blue",
			Body: "PKM Center Unila merilis agenda kegiatan untuk semester ini: orientasi skema, kelas intensif, klinik proposal, pelatihan manajemen pendanaan, hingga sesi apresiasi karya.\n\nSemua agenda bersifat terbuka bagi mahasiswa Unila. Sebagian kegiatan terselenggara secara luring di kampus, sementara beberapa sesi orientasi dapat diikuti secara daring.\n\nSimpan tanggal pentingnya dan pantau pembaruan. Jadwal dapat berubah sewaktu-waktu, sehingga informasi resmi tetap merujuk pada pengumuman di halaman ini."},
		{Type: "news", Title: "Kolaborasi lintas fakultas memperkaya riset PKM", Category: "Kegiatan", DaysAgo: 43,
			Description:  "Tim lintas fakultas membawa perspektif baru dalam menyusun proposal yang berdampak.",
			ThumbnailURL: "https://images.unsplash.com/photo-1552664730-d307ca884978?auto=format&fit=crop&w=1200&q=70", Color: "green",
			Body: "Tim PKM lintas fakultas semakin umum ditemukan di Unila. Perpaduan keahlian, misalnya ekonomi, hukum, dan teknik dalam satu tim, menghasilkan proposal dengan pendekatan yang lebih kaya.\n\nKolaborasi ini menuntut pembagian peran yang jelas dan komunikasi yang teratur. PKM Center mendorong mahasiswa membangun tim sejak proses perumusan gagasan, bukan hanya saat melengkapi administrasi.\n\nBagi yang ingin membentuk tim lintas fakultas, sesi orientasi menyediakan ruang perkenalan antarcalon peserta. Informasi jadwal tersedia di kanal resmi PKM Center Unila."},
		{Type: "news", Title: "Pelatihan penulisan proposal bagi pengusul baru", Category: "Kegiatan", DaysAgo: 50,
			Description:  "Panduan praktis menulis proposal PKM bagi mahasiswa yang baru pertama kali mengusulkan.",
			ThumbnailURL: "https://images.unsplash.com/photo-1523240795612-9a054b0db644?auto=format&fit=crop&w=1200&q=70", Color: "red",
			Body: "PKM Center Unila mengadakan pelatihan penulisan proposal yang dikhususkan bagi pengusul pemula. Peserta belajar struktur proposal dari judul, pendahuluan, metode, hingga rencana anggaran.\n\nPelatihan menekankan kebiasaan menulis bertahap: menyusun kerangka di awal pekan, mengisi tiap bagian secara berturut-turut, lalu meminta umpan balik sebelum tenggat. Pendekatan ini mengurangi kebiasaan menyelesaikan proposal di menit terakhir.\n\nPeserta yang menyelesaikan pelatihan mendapat prioritas pada sesi klinik proposal berikutnya. Pendaftaran dibuka melalui formulir di halaman berita."},
		{Type: "news", Title: "Dari kampus untuk masyarakat: PKM pengabdian", Category: "Prestasi", DaysAgo: 57,
			Description:  "Cerita tim PKM yang membawa ilmu kampus langsung ke tengah masyarakat.",
			ThumbnailURL: "https://images.unsplash.com/photo-1553877522-43269d4ea984?auto=format&fit=crop&w=1200&q=70", Color: "gold",
			Body: "Salah satu wajah PKM yang paling dekat dengan masyarakat adalah skema pengabdian. Tim menyusun program yang menjawab persoalan nyata di lokasi mitra, mulai dari pelatihan keterampilan hingga pendampingan usaha.\n\nKunci keberhasilan program ini adalah komunikasi awal dengan mitra. Tim yang meluangkan waktu memahami kebutuhan lapangan cenderung menyusun program yang relevan dan berkelanjutan.\n\nPKM Center mendampingi tim pengabdian sejak penyusunan proposal hingga pelaporan akhir. Dokumentasi kegiatan dapat dilihat pada halaman galeri."},

		// --- VIDEO (3 item) ---
		{Type: "video", Title: "Mengenal PKM Center", Category: "Video kegiatan", DaysAgo: 5,
			Description: "Tentang ruang tumbuh ide dan karya mahasiswa.", Color: "gold"},
		{Type: "video", Title: "Kiat memulai proposal PKM", Category: "Video kegiatan", DaysAgo: 12,
			Description: "Langkah pertama dari gagasan menuju proposal.", Color: "blue"},
		{Type: "video", Title: "Cerita dari tim PKM", Category: "Video kegiatan", DaysAgo: 19,
			Description: "Catatan proses, kolaborasi, dan pembelajaran.", Color: "red"},

		// --- GALERI FOTO (8 item) ---
		{Type: "gallery", Title: "Kelas pengembangan ide", Category: "Galeri foto", DaysAgo: 2,
			Description: "Sesi orientasi skema dan penyusunan gagasan awal.", MediaURL: "https://images.unsplash.com/photo-1522202176988-66273c2fd55f?auto=format&fit=crop&w=1400&q=75", Color: "gold"},
		{Type: "gallery", Title: "Diskusi tim lintas disiplin", Category: "Galeri foto", DaysAgo: 9,
			Description: "Ruang diskusi antartim dari berbagai fakultas.", MediaURL: "https://images.unsplash.com/photo-1531545514256-b1400bc00f31?auto=format&fit=crop&w=1400&q=75", Color: "blue"},
		{Type: "gallery", Title: "Presentasi karya mahasiswa", Category: "Galeri foto", DaysAgo: 16,
			Description: "Sesi presentasi dan umpan balik antartim.", MediaURL: "https://images.unsplash.com/photo-1509869175650-a1d97972541a?auto=format&fit=crop&w=1400&q=75", Color: "red"},
		{Type: "gallery", Title: "Pendampingan proposal", Category: "Galeri foto", DaysAgo: 23,
			Description: "Konsultasi satu-per-satu bersama fasilitator.", MediaURL: "https://images.unsplash.com/photo-1521737604893-d14cc237f11d?auto=format&fit=crop&w=1400&q=75", Color: "green"},
		{Type: "gallery", Title: "Ruang kolaborasi PKM", Category: "Galeri foto", DaysAgo: 30,
			Description: "Suasana kerja bersama di ruang PKM Center.", MediaURL: "https://images.unsplash.com/photo-1577896851231-70ef18881754?auto=format&fit=crop&w=1400&q=75", Color: "blue"},
		{Type: "gallery", Title: "Belajar bersama mentor", Category: "Galeri foto", DaysAgo: 37,
			Description: "Diskusi kecil bersama fasilitator berpengalaman.", MediaURL: "https://images.unsplash.com/photo-1507537297725-24a1c029d3ca?auto=format&fit=crop&w=1400&q=75", Color: "gold"},
		{Type: "gallery", Title: "Perayaan proses dan karya", Category: "Galeri foto", DaysAgo: 44,
			Description: "Apresiasi dan perayaan capaian tim PKM.", MediaURL: "https://images.unsplash.com/photo-1524178232363-1fb2b075b655?auto=format&fit=crop&w=1400&q=75", Color: "red"},
		{Type: "gallery", Title: "Dari kampus untuk masyarakat", Category: "Galeri foto", DaysAgo: 51,
			Description: "Kegiatan PKM yang menyentuh langsung masyarakat.", MediaURL: "https://images.unsplash.com/photo-1571019613454-1cb2f99b2d8b?auto=format&fit=crop&w=1400&q=75", Color: "green"},
	}

	for _, s := range items {
		var existing models.Content
		err := db.Where("title = ?", s.Title).First(&existing).Error
		published := time.Now().AddDate(0, 0, -s.DaysAgo)
		if err == gorm.ErrRecordNotFound {
			db.Create(&models.Content{Type: s.Type, Title: s.Title, Category: s.Category, Description: s.Description, Body: s.Body, MediaURL: s.MediaURL, ThumbnailURL: s.ThumbnailURL, Color: s.Color, PublishedAt: published})
			continue
		}
		if err != nil {
			continue
		}
		// Upsert non-destruktif: hanya mengisi kolom yang masih kosong,
		// sehingga konten (mis. URL video) yang pernah dibuat/diubah admin tidak tertimpa.
		updates := map[string]any{}
		if existing.ThumbnailURL == "" && s.ThumbnailURL != "" {
			updates["thumbnail_url"] = s.ThumbnailURL
		}
		if existing.MediaURL == "" && s.MediaURL != "" {
			updates["media_url"] = s.MediaURL
		}
		if existing.Body == "" && s.Body != "" {
			updates["body"] = s.Body
		}
		if existing.Description == "" && s.Description != "" {
			updates["description"] = s.Description
		}
		if existing.Category == "" && s.Category != "" {
			updates["category"] = s.Category
		}
		if existing.Color == "" && s.Color != "" {
			updates["color"] = s.Color
		}
		// Selaraskan tanggal terbit seed-known jika melenceng lebih dari sehari,
		// supaya urutan berita tetap terbaru-ke-lama tanpa menimpa data admin.
		if existing.PublishedAt.Add(24*time.Hour).Before(published) || existing.PublishedAt.After(published.Add(24*time.Hour)) {
			updates["published_at"] = published
		}
		if len(updates) > 0 {
			db.Model(&existing).Updates(updates)
		}
	}
}

// seedUsers membuat akun demo pada skema v2 (users + user_roles + profil).
func seedUsers(db *gorm.DB) {
	accounts := []struct{ Name, Email, Password, Role, Status string }{
		{"Admin PKM", "admin@pkm.unila.ac.id", "admin123", "admin", "active"},
		{"Admin Akun PKM", "admin.akun@pkm.unila.ac.id", "adminakun123", "admin_akun", "active"},
		{"Nadia Mahasiswa", "mahasiswa@pkm.unila.ac.id", "mahasiswa123", "mahasiswa", "active"},
		{"Favian Pratama (Mahasiswa 1)", "mhs1@pkm.unila.ac.id", "mahasiswa123", "mahasiswa", "active"},
		{"Ahmad Fauzi (Mahasiswa 2)", "mhs2@pkm.unila.ac.id", "mahasiswa123", "mahasiswa", "active"},
		{"Siti Nurhaliza (Mahasiswa 3)", "mhs3@pkm.unila.ac.id", "mahasiswa123", "mahasiswa", "active"},
		{"Favian Rifqi Pratama", "favian@student.unila.ac.id", "mhs12345", "mahasiswa", "active"},
		{"Ahmad Fauzi", "ahmad.fauzi@student.unila.ac.id", "mhs12345", "mahasiswa", "active"},
		{"Siti Nurhaliza", "siti.nurhaliza@student.unila.ac.id", "mhs12345", "mahasiswa", "active"},
		{"Rizky Ramadhan", "rizky.ramadhan@student.unila.ac.id", "mhs12345", "mahasiswa", "active"},
		{"Aulia Rahma Putri", "aulia.rahma@student.unila.ac.id", "mhs12345", "mahasiswa", "active"},
		{"Bima Sakti", "bima.sakti@student.unila.ac.id", "mhs12345", "mahasiswa", "active"},
		{"Dimas Aditya (Menunggu ACC)", "dimas.aditya@student.unila.ac.id", "mhs12345", "mahasiswa", "pending"},
		{"Riko Prasetyo (Ditolak)", "riko.prasetyo@student.unila.ac.id", "mhs12345", "mahasiswa", "rejected"},
		{"Dr. Budi Dosen", "dosen@pkm.unila.ac.id", "dosen123", "dosen", "active"},
		{"Dr. Hendri Reviewer", "reviewer@pkm.unila.ac.id", "reviewer123", "reviewer", "active"},
		{"Dr. Ir. Sri Mulyani, M.T.", "dosen.reviewer@pkm.unila.ac.id", "dosen123", "dosen", "active"},
	}
	for _, account := range accounts {
		var user models.User
		err := db.Where("email = ?", account.Email).First(&user).Error
		if err == gorm.ErrRecordNotFound {
			hash, _ := bcrypt.GenerateFromPassword([]byte(account.Password), bcrypt.DefaultCost)
			userStatus := "active"
			if account.Status != "" {
				userStatus = account.Status
			}
			user = models.User{ID: newUUID(), Email: account.Email, PasswordHash: string(hash), FullName: account.Name, AccountStatus: userStatus, AuthProvider: "local"}
			if err := db.Create(&user).Error; err != nil {
				log.Printf("seed user %s gagal: %v", account.Email, err)
				continue
			}
		} else if err != nil {
			continue
		}
		var role models.Role
		if db.Where("code = ?", account.Role).First(&role).Error == nil {
			var ur models.UserRole
			if db.Where("user_id = ? AND role_id = ?", user.ID, role.ID).First(&ur).Error == gorm.ErrRecordNotFound {
				db.Create(&models.UserRole{UserID: user.ID, RoleID: role.ID})
			}
		}
		// Akun multi-peran: Dr. Sri Mulyani juga ditugaskan sebagai Reviewer PKM
		if account.Email == "dosen.reviewer@pkm.unila.ac.id" {
			var revRole models.Role
			if db.Where("code = ?", "reviewer").First(&revRole).Error == nil {
				var ur models.UserRole
				if db.Where("user_id = ? AND role_id = ?", user.ID, revRole.ID).First(&ur).Error == gorm.ErrRecordNotFound {
					db.Create(&models.UserRole{UserID: user.ID, RoleID: revRole.ID})
				}
			}
		}
		switch account.Role {
		case "mahasiswa":
			var sp models.StudentProfile
			if db.Where("user_id = ?", user.ID).First(&sp).Error == gorm.ErrRecordNotFound {
				defaultKtm := "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=800&q=80"
				switch account.Email {
				case "mahasiswa@pkm.unila.ac.id":
					db.Create(&models.StudentProfile{UserID: user.ID, StudentNumber: "2117051001", Faculty: "Fakultas Teknik", Department: "Teknik Elektro", StudyProgram: "Teknik Elektro", EntryYear: 2021, GPA: 3.72, AcademicStatus: "active", Biography: "Mahasiswa aktif Universitas Lampung.", KtmURL: defaultKtm})
				case "mhs1@pkm.unila.ac.id", "favian@student.unila.ac.id":
					db.Create(&models.StudentProfile{UserID: user.ID, StudentNumber: "2217051020", Faculty: "FMIPA", Department: "Ilmu Komputer", StudyProgram: "S1 Ilmu Komputer", EntryYear: 2022, GPA: 3.85, AcademicStatus: "active", Biography: "Fokus riset AI & Computer Vision.", KtmURL: defaultKtm})
				case "mhs2@pkm.unila.ac.id", "ahmad.fauzi@student.unila.ac.id":
					db.Create(&models.StudentProfile{UserID: user.ID, StudentNumber: "2215061034", Faculty: "Fakultas Teknik", Department: "Teknik Informatika", StudyProgram: "S1 Teknik Informatika", EntryYear: 2022, GPA: 3.68, AcademicStatus: "active", Biography: "Pengembang Web & Mobile IoT.", KtmURL: defaultKtm})
				case "mhs3@pkm.unila.ac.id", "siti.nurhaliza@student.unila.ac.id":
					db.Create(&models.StudentProfile{UserID: user.ID, StudentNumber: "2114131012", Faculty: "Fakultas Pertanian", Department: "Agribisnis", StudyProgram: "S1 Agribisnis", EntryYear: 2021, GPA: 3.79, AcademicStatus: "active", Biography: "Riset Sosial Humaniora & Agribisnis.", KtmURL: defaultKtm})
				case "dimas.aditya@student.unila.ac.id":
					db.Create(&models.StudentProfile{UserID: user.ID, StudentNumber: "2317051088", Faculty: "FMIPA", Department: "Ilmu Komputer", StudyProgram: "S1 Ilmu Komputer", EntryYear: 2023, GPA: 3.60, AcademicStatus: "active", Biography: "Pendaftar baru menunggu verifikasi KTM.", KtmURL: "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=800&q=80"})
				case "riko.prasetyo@student.unila.ac.id":
					db.Create(&models.StudentProfile{UserID: user.ID, StudentNumber: "2315061099", Faculty: "Fakultas Teknik", Department: "Teknik Mesin", StudyProgram: "S1 Teknik Mesin", EntryYear: 2023, GPA: 3.40, AcademicStatus: "active", Biography: "Pendaftaran ditolak karena berkas buram.", KtmURL: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=800&q=80", RejectionReason: "Foto KTM buram dan nomor pokok mahasiswa tidak terbaca jelas."})
				case "rizky.ramadhan@student.unila.ac.id":
					db.Create(&models.StudentProfile{UserID: user.ID, StudentNumber: "2211011045", Faculty: "FEB", Department: "Manajemen", StudyProgram: "S1 Manajemen Bisnis", EntryYear: 2022, GPA: 3.65, AcademicStatus: "active", Biography: "Peminat PKM-K dan Analisis Pasar.", KtmURL: defaultKtm})
				case "aulia.rahma@student.unila.ac.id":
					db.Create(&models.StudentProfile{UserID: user.ID, StudentNumber: "2318011008", Faculty: "Fakultas Kedokteran", Department: "Pendidikan Dokter", StudyProgram: "S1 Pendidikan Dokter", EntryYear: 2023, GPA: 3.88, AcademicStatus: "active", Biography: "Riset Biomedis dan Kesehatan Tropis.", KtmURL: defaultKtm})
				case "bima.sakti@student.unila.ac.id":
					db.Create(&models.StudentProfile{UserID: user.ID, StudentNumber: "2216031022", Faculty: "FISIP", Department: "Ilmu Komunikasi", StudyProgram: "S1 Ilmu Komunikasi", EntryYear: 2022, GPA: 3.70, AcademicStatus: "active", Biography: "Komunikasi Publik dan Kampanye Kreatif.", KtmURL: defaultKtm})
				default:
					db.Create(&models.StudentProfile{UserID: user.ID, StudentNumber: "2317051099", Faculty: "Universitas Lampung", Department: "Umum", StudyProgram: "S1 Reguler", EntryYear: 2023, GPA: 3.50, AcademicStatus: "active", Biography: "Mahasiswa aktif.", KtmURL: defaultKtm})
				}
			}
		case "dosen":
			var lp models.LecturerProfile
			if db.Where("user_id = ?", user.ID).First(&lp).Error == gorm.ErrRecordNotFound {
				lecturerNumber := "0012345678"
				faculty, department, studyProgram := "Fakultas Teknik", "Teknik Elektro", "Teknik Elektro"
				position, capacity := "Lektor", 10
				// Akun dosen ganda (dosen + reviewer) memakai nomor induk berbeda
				// agar tidak melanggar UNIQUE(lecturer_number).
				if account.Email == "dosen.reviewer@pkm.unila.ac.id" {
					lecturerNumber = "0012345679"
					faculty, department, studyProgram = "FMIPA", "Ilmu Komputer", "Ilmu Komputer"
					position, capacity = "Lektor Kepala", 15
				}
				db.Create(&models.LecturerProfile{UserID: user.ID, LecturerNumber: lecturerNumber, Faculty: faculty, Department: department, StudyProgram: studyProgram, AcademicPosition: position, SupervisionCapacity: capacity})
			}
		case "reviewer":
			var lp models.LecturerProfile
			if db.Where("user_id = ?", user.ID).First(&lp).Error == gorm.ErrRecordNotFound {
				db.Create(&models.LecturerProfile{UserID: user.ID, LecturerNumber: "0098765432", Faculty: "FMIPA", Department: "Ilmu Komputer", StudyProgram: "Ilmu Komputer", AcademicPosition: "Lektor Kepala", SupervisionCapacity: 15})
			}
		}
	}
}

// seedInfo mengisi tabel baru (timeline, pedoman, portofolio, statistik,
// kontak, feedback) secara non-destruktif: hanya membuat baris yang belum ada.
func seedInfo(db *gorm.DB) {
	// --- TIMELINE PKM per tahun ---
	stages := []struct {
		Year, Order        int
		Stage, Label, Note string
	}{
		// 2027: alur 5 tahap PKM Center Unila. Tanggal "Jadwal menyusul" diperbarui admin lewat tab Timeline.
		{2027, 1, "Sosialisasi", "30 November 2026", "Sosialisasi PKM 2027 kepada perwakilan mahasiswa."},
		{2027, 2, "Seleksi ide, pembentukan tim, dan pencarian pembimbing", "Jadwal menyusul", "Ide diseleksi reviewer sesuai bidang; ide yang lolos lanjut membentuk tim dan mencari dosen pembimbing."},
		{2027, 3, "Seleksi proposal (internal Unila)", "Jadwal menyusul", "Seleksi proposal tingkat universitas."},
		{2027, 4, "Review dan penilaian proposal", "Jadwal menyusul", "Penilaian proposal oleh reviewer."},
		{2027, 5, "Penetapan Lolos Tahap Pendanaan", "Jadwal menyusul", "Penetapan proposal yang lolos ke tahap pendanaan Belmawa."},
		// 2026: 5 tahap yang sama. Tanggalnya diisi dari jadwal tahapan periode PKM 2026 (lihat seedV2).
		{2026, 1, "Sosialisasi", "Jadwal menyusul", "Peluncuran dan sosialisasi PKM 2026."},
		{2026, 2, "Seleksi ide, pembentukan tim, dan pencarian pembimbing", "Jadwal menyusul", "Ide diseleksi reviewer sesuai bidang; ide yang lolos lanjut membentuk tim dan mencari dosen pembimbing."},
		{2026, 3, "Seleksi proposal (internal Unila)", "Jadwal menyusul", "Seleksi proposal tingkat universitas dan pengunggahan ke SIMBELMAWA."},
		{2026, 4, "Review dan penilaian proposal", "Jadwal menyusul", "Penilaian proposal oleh reviewer."},
		{2026, 5, "Penetapan Lolos Tahap Pendanaan", "Jadwal menyusul", "Penetapan proposal yang lolos ke tahap pendanaan Belmawa."},
		// 2025
		{2025, 1, "Sosialisasi & orientasi skema", "Januari 2025", "Pengenalan skema PKM dan sesi tanya jawab bagi calon pengusul."},
		{2025, 2, "Pendampingan penyusunan proposal", "Januari - Februari 2025", "Kelas intensif dan klinik proposal."},
		{2025, 3, "Pengusulan proposal (submit)", "Maret 2025", "Batas akhir pengajuan proposal."},
		{2025, 4, "Review & penilaian proposal", "Maret - April 2025", "Penilaian proposal tingkat nasional."},
		{2025, 5, "Penetapan proposal didanai", "April 2025", "Pengumuman proposal yang lolos pendanaan."},
		{2025, 6, "Pelaksanaan & monitoring", "Mei - Oktober 2025", "Pelaksanaan kegiatan dan monitoring pendanaan."},
		{2025, 7, "PIMNAS", "November 2025", "Pekan Ilmiah Mahasiswa Nasional, tim Unila meraih 12 medali."},
		// 2024
		{2024, 1, "Sosialisasi & orientasi skema", "Januari 2024", "Pengenalan skema PKM bagi mahasiswa baru."},
		{2024, 2, "Pendampingan penyusunan proposal", "Januari - Februari 2024", "Kelas intensif dan klinik proposal."},
		{2024, 3, "Pengusulan proposal (submit)", "Maret 2024", "Batas akhir pengajuan proposal."},
		{2024, 4, "Review & penilaian proposal", "Maret - April 2024", "Penilaian proposal tingkat nasional."},
		{2024, 5, "Penetapan proposal didanai", "April 2024", "Pengumuman proposal yang lolos pendanaan."},
		{2024, 6, "Pelaksanaan & monitoring", "Mei - Oktober 2024", "Pelaksanaan kegiatan dan monitoring pendanaan."},
		{2024, 7, "PIMNAS", "November 2024", "Pekan Ilmiah Mahasiswa Nasional."},
	}
	// Timeline 2026 kini memakai 5 tahap yang sama dengan beranda. Hapus tahapan seed lama 2026
	// (7 tahap) dan samakan nama tahap terakhir yang diganti.
	db.Where("year = ? AND stage IN ?", 2026, []string{
		"Sosialisasi & orientasi skema", "Pendampingan penyusunan proposal", "Pengusulan proposal (submit)",
		"Review & penilaian proposal", "Penetapan proposal didanai", "Pelaksanaan & monitoring", "PIMNAS",
	}).Delete(&models.Timeline{})
	db.Model(&models.Timeline{}).Where("stage = ?", "Penetapan kelolosan ke Belmawa").Update("stage", "Penetapan Lolos Tahap Pendanaan")
	db.Exec("UPDATE pkm_periods SET stage_dates = REPLACE(stage_dates::text, ?, ?)::jsonb WHERE stage_dates::text LIKE ?", `"Penetapan kelolosan ke Belmawa"`, `"Penetapan Lolos Tahap Pendanaan"`, "%Penetapan kelolosan ke Belmawa%")
	for _, s := range stages {
		var existing models.Timeline
		err := db.Where("year = ? AND stage = ?", s.Year, s.Stage).First(&existing).Error
		if err == gorm.ErrRecordNotFound {
			db.Create(&models.Timeline{Year: s.Year, Stage: s.Stage, Label: s.Label, Note: s.Note, Order: s.Order})
			continue
		}
		// Seed lama memakai em dash; samakan dengan teks seed terbaru tanpa menimpa isian admin lain.
		if err == nil && (strings.Contains(existing.Label, "\u2014") || strings.Contains(existing.Note, "\u2014")) {
			db.Model(&existing).Updates(map[string]any{"label": s.Label, "note": s.Note})
		}
	}

	// --- PEDOMAN PKM per tahun (tautan resmi SIMBELMAWA Kemdiktisaintek) ---
	base2026 := "https://simbelmawa.kemdiktisaintek.go.id/portal/wp-content/uploads/2026/03"
	pdf2026 := func(name string) string { return base2026 + "/" + name }

	// Bersihkan baris placeholder lama (belum bermigrasi ke skema baru) agar tidak
	// menghasilkan duplikat dengan daftar resmi 2026 di bawah.
	legacyTitles := []string{
		"Buku Panduan PKM 2026", "Buku Panduan PKM 2025",
		"Buku Panduan PKM 2024", "Buku Panduan PKM 2023",
	}
	db.Where("(scheme = '' OR scheme IS NULL) AND title IN ?", legacyTitles).Delete(&models.Pedoman{})

	pedoman := []models.Pedoman{
		{Year: 2026, Scheme: "UMUM", Category: "Pedoman Umum", Title: "Buku Panduan Umum PKM 2026", Source: "Ditjen Diktisaintek · SIMBELMAWA", FileURL: pdf2026("PKM-Panduan-Umum-2026_fix.pdf"), LocalDocURL: "/docs/panduan-format-sistematika-proposal-belmawa.txt", Funding: "Rp 6.000.000 - Rp 8.000.000", TeamSize: "3-5 Mahasiswa", Note: "Pedoman induk resmi PKM 2026: kriteria, karakteristik 10 bidang, ketentuan GenAI, uji similaritas, penilaian, pendanaan, dan PIMNAS."},
		{Year: 2026, Scheme: "UMUM", Category: "Pedoman Umum", Title: "Panduan PKM 2026 (Versi Lengkap)", Source: "Ditjen Diktisaintek · SIMBELMAWA", FileURL: pdf2026("PANDUAN-PKM-2026_versi_full.pdf"), LocalDocURL: "/docs/panduan-format-sistematika-proposal-belmawa.txt", Funding: "Rp 6.000.000 - Rp 8.000.000", TeamSize: "3-5 Mahasiswa", Note: "Kompilasi lengkap Panduan PKM 2026 untuk seluruh bidang (skema pendanaan & insentif) dalam satu berkas PDF resmi."},
		{Year: 2026, Scheme: "UMUM", Category: "Pengumuman", Title: "Surat Tawaran PKM 2026", Source: "Ditjen Diktisaintek · No. 5/DST/B2/R/DT.01.00/2026", FileURL: pdf2026("PKM-2026-Tawaran-PKM-2026-hn.pdf"), LocalDocURL: "/docs/panduan-format-sistematika-proposal-belmawa.txt", Funding: "-", TeamSize: "3-5 Mahasiswa", Note: "Surat tawaran resmi PKM 2026: bidang yang dapat diikuti, persyaratan pengusul, lini masa penyelenggaraan, dan tautan pendaftaran."},
		{Year: 2026, Scheme: "PKM-RE", Category: "Pendanaan", Title: "Panduan PKM Riset Eksakta (PKM-RE) 2026", Source: "SIMBELMAWA · Riset Laboratorium & Alam", FileURL: pdf2026("PKM-RE-2026_fix.pdf"), LocalDocURL: "/docs/proposal-nanomarine-pkm-re.pdf", Funding: "Rp 6.000.000 - Rp 8.000.000", TeamSize: "3-5 Mahasiswa", Note: "Riset eksakta: mengungkap hubungan sebab-akibat pada bidang sains, teknologi, kesehatan, dan keteknikan."},
		{Year: 2026, Scheme: "PKM-RSH", Category: "Pendanaan", Title: "Panduan PKM Riset Sosial Humaniora (PKM-RSH) 2026", Source: "SIMBELMAWA · Sosial & Humaniora", FileURL: pdf2026("PKM-RSH-2026_fix.pdf"), LocalDocURL: "/docs/proposal-finsmart-pkm-pm.pdf", Funding: "Rp 6.000.000 - Rp 8.000.000", TeamSize: "3-5 Mahasiswa", Note: "Mengkaji dinamika sosial, budaya, seni, hukum, psikologi, ekonomi, kearifan lokal, dan perilaku masyarakat kontemporer."},
		{Year: 2026, Scheme: "PKM-PM", Category: "Pendanaan", Title: "Panduan PKM Pengabdian kepada Masyarakat (PKM-PM) 2026", Source: "SIMBELMAWA · Pemberdayaan Mitra", FileURL: pdf2026("PKM-PM-2026_fix.pdf"), LocalDocURL: "/docs/proposal-finsmart-pkm-pm.pdf", Funding: "Rp 6.000.000 - Rp 8.000.000", TeamSize: "3-5 Mahasiswa", Note: "Pemberdayaan mitra non-profit (karang taruna, panti asuhan, kelompok tani, desa) melalui transfer inovasi dan pemecahan masalah sosial."},
		{Year: 2026, Scheme: "PKM-PI", Category: "Pendanaan", Title: "Panduan PKM Penerapan Iptek (PKM-PI) 2026", Source: "SIMBELMAWA · Mitra Usaha Profit", FileURL: pdf2026("PKM-PI-2026_fix.pdf"), LocalDocURL: "/docs/proposal-agrosense-pkm-kc.pdf", Funding: "Rp 6.000.000 - Rp 8.000.000", TeamSize: "3-5 Mahasiswa", Note: "Penerapan teknologi atau manajemen mutu untuk meningkatkan produktivitas mitra usaha berskala mikro hingga menengah (UMKM)."},
		{Year: 2026, Scheme: "PKM-K", Category: "Pendanaan", Title: "Panduan PKM Kewirausahaan (PKM-K) 2026", Source: "SIMBELMAWA · Bisnis & Produk Komersial", FileURL: pdf2026("PKM-K-2026_fix.pdf"), LocalDocURL: "/docs/proposal-telangtea-pkm-k.pdf", Funding: "Rp 6.000.000 - Rp 8.000.000", TeamSize: "3-5 Mahasiswa", Note: "Menumbuhkan jiwa wirausaha berbasis komoditas iptek yang berorientasi laba, analisis pasar, serta keberlanjutan usaha rintisan (startup)."},
		{Year: 2026, Scheme: "PKM-KC", Category: "Pendanaan", Title: "Panduan PKM Karsa Cipta (PKM-KC) 2026", Source: "SIMBELMAWA · Prototipe & Rekayasa Sistem", FileURL: pdf2026("PKM-KC-2026_fix.pdf"), LocalDocURL: "/docs/proposal-padivision-pkm-kc.pdf", Funding: "Rp 6.000.000 - Rp 8.000.000", TeamSize: "3-5 Mahasiswa", Note: "Kreasi konstruktif berbasis nalar ilmiah menghasilkan sistem purwarupa fisik fungsional siap uji (hardware, software, IoT, AI)."},
		{Year: 2026, Scheme: "PKM-KI", Category: "Pendanaan", Title: "Panduan PKM Karya Inovatif (PKM-KI) 2026", Source: "SIMBELMAWA · Karya Kreatif & Kekayaan Intelektual", FileURL: pdf2026("PKM-KI-2026_fix.pdf"), LocalDocURL: "/docs/proposal-padivision-pkm-kc.pdf", Funding: "Rp 6.000.000 - Rp 8.000.000", TeamSize: "3-5 Mahasiswa", Note: "Karya kreatif dengan nilai kebaruan serta potensi kekayaan intelektual dan komersialisasi."},
		{Year: 2026, Scheme: "PKM-VGK", Category: "Pendanaan", Title: "Panduan PKM Video Gagasan Konstruktif (PKM-VGK) 2026", Source: "SIMBELMAWA · Media Digital & Gagasan", FileURL: pdf2026("PKM-VGK-2026_fix.pdf"), LocalDocURL: "/docs/panduan-format-sistematika-proposal-belmawa.txt", Funding: "Rp 6.000.000 - Rp 8.000.000", TeamSize: "3-5 Mahasiswa", Note: "Mengomunikasikan isu pembangunan dan SDGs dalam video kreatif dengan konsep gagasan konstruktif yang berdampak."},
		{Year: 2026, Scheme: "PKM-AI", Category: "Insentif", Title: "Panduan PKM Artikel Ilmiah (PKM-AI) 2026", Source: "SIMBELMAWA · Publikasi Ilmiah", FileURL: pdf2026("PKM-AI-2026_fix.pdf"), LocalDocURL: "/docs/panduan-format-sistematika-proposal-belmawa.txt", Funding: "Insentif Rp 1.500.000", TeamSize: "3-5 Mahasiswa", Note: "Artikel ilmiah berbasis kegiatan akademik yang telah selesai dilaksanakan (KKN, magang, tugas akhir, atau riset mandiri)."},
		{Year: 2026, Scheme: "PKM-GFT", Category: "Insentif", Title: "Panduan PKM Gagasan Futuristik Tertulis (PKM-GFT) 2026", Source: "SIMBELMAWA · Karya Tulis Visioner", FileURL: pdf2026("PKM-GFT-2026_fix.pdf"), LocalDocURL: "/docs/panduan-format-sistematika-proposal-belmawa.txt", Funding: "Insentif", TeamSize: "3-5 Mahasiswa", Note: "Gagasan visioner futuristik berskala besar untuk menyelesaikan persoalan strategis bangsa dalam jangka panjang."},
		{Year: 2026, Scheme: "TEKNIS", Category: "Panduan Teknis", Title: "Buku Pintar Panduan Teknis Akun SIMBELMAWA", Source: "SIMBELMAWA Kemdiktisaintek", FileURL: "https://simbelmawa.kemdiktisaintek.go.id/portal/panduan-teknis-simbelmawa/", LocalDocURL: "/docs/panduan-format-sistematika-proposal-belmawa.txt", Funding: "Akses Sistem", TeamSize: "Ketua / Dosen / Operator", Note: "Petunjuk teknis pengisian akun ketua pengusul, verifikasi dosen pendamping, pendaftaran anggota, hingga validasi perguruan tinggi."},
		{Year: 2025, Scheme: "UMUM", Category: "Pedoman Umum", Title: "Buku Panduan Umum PKM 2025", Source: "Ditjen Diktisaintek · SIMBELMAWA", FileURL: "https://simbelmawa.kemdiktisaintek.go.id/portal/unduh-panduan/", LocalDocURL: "/docs/panduan-format-sistematika-proposal-belmawa.txt", Funding: "Rp 6.000.000 - Rp 10.000.000", TeamSize: "3-5 Mahasiswa", Note: "Panduan tata kelola, format usulan, kriteria penilaian, dan jadwal pelaksanaan PKM Pendanaan & Insentif tahun 2025."},
		{Year: 2024, Scheme: "UMUM", Category: "Pedoman Umum", Title: "Buku Panduan Umum PKM 2024", Source: "Ditjen Diktisaintek · SIMBELMAWA", FileURL: "https://simbelmawa.kemdiktisaintek.go.id/portal/panduan-pkm-2024/", LocalDocURL: "/docs/panduan-format-sistematika-proposal-belmawa.txt", Funding: "Rp 6.000.000 - Rp 10.000.000", TeamSize: "3-5 Mahasiswa", Note: "Dokumen acuan penetapan 10 skema PKM, ketentuan RAB 4 komponen, dan petunjuk penulisan tanpa cover proposal."},
		{Year: 2023, Scheme: "UMUM", Category: "Pedoman Umum", Title: "Buku Panduan Umum PKM 2023", Source: "Ditjen Diktisaintek · SIMBELMAWA", FileURL: "https://simbelmawa.kemdikbud.go.id/portals/buku-panduan/", LocalDocURL: "/docs/panduan-format-sistematika-proposal-belmawa.txt", Funding: "Arsip", TeamSize: "3-5 Mahasiswa", Note: "Arsip pedoman pengusulan PKM tahun 2023."},
	}
	for _, p := range pedoman {
		var existing models.Pedoman
		err := db.Where("year = ? AND title = ?", p.Year, p.Title).First(&existing).Error
		if err == gorm.ErrRecordNotFound {
			db.Create(&p)
			continue
		}
		if err != nil {
			continue
		}
		// Non-destruktif: sinkronkan kolom deskriptif agar sesuai pedoman resmi terbaru.
		db.Model(&existing).Updates(map[string]any{
			"scheme": p.Scheme, "category": p.Category, "file_url": p.FileURL,
			"local_doc_url": p.LocalDocURL, "source": p.Source, "funding": p.Funding,
			"team_size": p.TeamSize, "note": p.Note,
		})
	}

	// --- PORTOFOLIO: arsip proposal lolos pendanaan ---
	portfolio := []models.Portfolio{
		{Year: 2025, Title: "Optimalisasi Potensi Wisata Embung melalui Pengembangan Ekonomi Kreatif Berbasis Komunitas", Team: "Alya Rahma, Bagas Prasetyo, Citra Ayu, Dimas Aditya", Scheme: "PKM-PM", Faculty: "FISIP", Prodi: "Ilmu Komunikasi", Description: "Program pengabdian kepada masyarakat untuk mengembangkan ekonomi kreatif berbasis komunitas di kawasan wisata Embung, mencakup pelatihan tata kelola, pemasaran digital, dan pendampingan berkelanjutan."},
		{Year: 2025, Title: "Sistem Monitoring Kualitas Air Budidaya Ikan Berbasis IoT", Team: "Raka Maulana, Sinta Dewi, Fajar Ramadhan, Nadia Putri", Scheme: "PKM-KC", Faculty: "FMIPA", Prodi: "Fisika", Description: "Purwarupa alat pemantau suhu, pH, dan oksigen terlarut kolam ikan secara real-time dengan notifikasi ke ponsel pembudidaya."},
		{Year: 2025, Title: "Budpupuk: Pupuk Organik dari Limbah Rumah Tangga", Team: "Dewi Lestari, Eko Saputra, Fina Amelia, Galih Pratama", Scheme: "PKM-K", Faculty: "FEB", Prodi: "Manajemen", Description: "Usaha pupuk organik dari limbah rumah tangga dengan model kemitraan bersama bank sampah setempat."},
		{Year: 2025, Title: "Aplikasi Belajar Membaca bagi Anak Usia Dini dengan Metode Fonik", Team: "Intan Permata, Joko Susilo, Kania Rahma", Scheme: "PKM-PI", Faculty: "FKIP", Prodi: "PG PAUD", Description: "Aplikasi pembelajaran membaca berbasis metode fonik yang dikembangkan bersama komunitas guru PAUD."},
		{Year: 2025, Title: "Terapi Relaksasi Digital untuk Menurunkan Stres Akademik Mahasiswa", Team: "Laila Nur, Miftahul Huda, Nabila Salsabila, Oktavian Saputra", Scheme: "PKM-RE", Faculty: "Fakultas Kedokteran", Prodi: "Pendidikan Dokter", Description: "Studi eksperimental pengaruh terapi relaksasi digital terhadap tingkat stres akademik mahasiswa."},
		{Year: 2024, Title: "Sekotong Pintar: Edukasi Pencegahan Stunting Berbasis Media Digital", Team: "Putri Maharani, Qori Aini, Reza Akbar, Salsabila Fitri", Scheme: "PKM-PM", Faculty: "Kedokteran", Prodi: "Ilmu Kesehatan Masyarakat", Description: "Edukasi pencegahan stunting melalui media digital bagi ibu balita di daerah pesisir Lampung."},
		{Year: 2024, Title: "Klinik Tanaman: Deteksi Penyakit Daun Berbasis Citra", Team: "Taufik Hidayat, Umi Kalsum, Vina Agustina, Wildan Fauzi", Scheme: "PKM-KC", Faculty: "FMIPA", Prodi: "Ilmu Komputer", Description: "Sistem deteksi dini penyakit daun tanaman pangan menggunakan pengolahan citra dan pembelajaran mesin."},
		{Year: 2024, Title: "Keripik Bayam Kaya Zat Besi sebagai Camilan Sehat Remaja", Team: "Yoga Pratama, Zainab Zahra, Andi Firmansyah, Bella Safitri", Scheme: "PKM-K", Faculty: "Fakultas Pertanian", Prodi: "Teknologi Hasil Pertanian", Description: "Inovasi olahan bayam menjadi keripik dengan kandungan zat besi tinggi yang disukai remaja."},
		{Year: 2024, Title: "Robocar: Kendaraan Listrik Mini untuk Pembelajaran STEM", Team: "Candra Wijaya, Dimas Pangestu, Elsa Melati, Farhan Maulana", Scheme: "PKM-KI", Faculty: "Fakultas Teknik", Prodi: "Teknik Elektro", Description: "Prototipe kendaraan listrik mini sebagai media pembelajaran STEM di sekolah menengah."},
		{Year: 2024, Title: "Gagasan Kota Hijau untuk Bandar Lampung Menuju Netralitas Karbon 2050", Team: "Gita Salsabilla, Haris Munandar, Ines Anggraini", Scheme: "PKM-GFT", Faculty: "Fakultas Teknik", Prodi: "Perencanaan Wilayah dan Kota", Description: "Gagasan futuristik tertulis tentang infrastruktur hijau dan regulasi menuju netralitas karbon kota."},
	}
	for _, p := range portfolio {
		var existing models.Portfolio
		err := db.Where("year = ? AND title = ?", p.Year, p.Title).First(&existing).Error
		if err == gorm.ErrRecordNotFound {
			db.Create(&p)
			continue
		}
		if err != nil {
			continue
		}
		// Non-destruktif: hanya mengisi kolom ringkasan yang masih kosong.
		updates := map[string]any{}
		if existing.Description == "" && p.Description != "" {
			updates["description"] = p.Description
		}
		if existing.Link == "" && p.Link != "" {
			updates["link"] = p.Link
		}
		if len(updates) > 0 {
			db.Model(&existing).Updates(updates)
		}
	}

	// --- STATISTIK jumlah usulan per skema ---
	// Dihapus: statistik kini murni turunan dari `proposals` (view v_scheme_stats),
	// tanpa tabel `scheme_stats` dan tanpa input manual. Contoh data proposal
	// dibuat oleh seedV2().

	// --- KONTAK (baris tunggal id=1) ---
	var contactExisting models.ContactInfo
	if db.First(&contactExisting, 1).Error == gorm.ErrRecordNotFound {
		db.Create(&models.ContactInfo{
			ID:        1,
			Address:   "Gedung Rektorat Unila, Jl. Prof. Dr. Soemantri Brojonegoro No. 1, Gedong Meneng, Bandar Lampung 35145",
			Email:     "pkmcenter@unila.ac.id",
			Phone:     "(0721) 704 947",
			WhatsApp:  "+62 812 7019 8888",
			Instagram: "@pkmcenter.unila",
			Facebook:  "PKM Center Universitas Lampung",
			MapEmbed:  "https://maps.google.com/maps?q=Universitas%20Lampung&t=&z=15&ie=UTF8&iwloc=&output=embed",
		})
	}

	// --- CONTOH PESAN (feedback) untuk demo panel admin ---
	feedbacks := []models.Feedback{
		{Kind: "saran", Name: "Rizky Mahasiswa", Email: "rizky@example.com", Message: "Saran untuk PKM Center: tambahkan jadwal sesi klinik proposal yang sore hari agar bisa dihadiri mahasiswa yang ada kuliah pagi.", Read: false},
		{Kind: "kontak", Name: "Ibu Sari", Email: "sari@example.com", Message: "Selamat siang, saya ingin bertanya mengenai kerja sama pendampingan PKM dengan sekolah di luar kampus. Terima kasih.", Read: false},
	}
	for _, f := range feedbacks {
		var existing models.Feedback
		if db.Where("kind = ? AND message = ?", f.Kind, f.Message).First(&existing).Error == gorm.ErrRecordNotFound {
			db.Create(&f)
		}
	}
}

// seedV2 mengisi data contoh skema v2 (periode, tahapan, tim, dan proposal)
// secara non-destruktif. Proposal contoh membuat view v_scheme_stats terisi
// sehingga statistik yang ditampilkan konsisten dengan data proposal nyata.
func seedV2(db *gorm.DB) {
	// --- PERIODE 2026 ---
	var period models.PKMPeriod
	err := db.Where("year = ?", 2026).First(&period).Error
	if err == gorm.ErrRecordNotFound {
		start := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
		end := time.Date(2026, 3, 31, 0, 0, 0, 0, time.UTC)
		period = models.PKMPeriod{ID: newUUID(), Name: "PKM 2026", Year: 2026, RegistrationStart: &start, RegistrationEnd: &end, Status: "open"}
		if err := db.Create(&period).Error; err != nil {
			log.Printf("seed periode gagal: %v", err)
			return
		}
	} else if err != nil {
		log.Printf("seed periode cek gagal: %v", err)
		return
	}

	// --- JADWAL TAHAPAN TIMELINE PKM 2026 ---
	// Mengikuti lini masa resmi PKM 2026 (Surat Tawaran PKM 2026 dan jadwal pelaksanaan
	// skema pendanaan, surat 1792/DST/B2/DT.01.00/2026). Hanya diisi bila periode belum
	// punya jadwal, jadi isian admin tidak tertimpa. Periode aktif ikut memperbarui timeline.
	// Jadwal dari seed versi sebelumnya (7 tahap lama) dikosongkan agar diisi ulang.
	db.Exec("UPDATE pkm_periods SET stage_dates = '[]'::jsonb WHERE id = ? AND stage_dates::text LIKE ?", period.ID, "%Pendampingan penyusunan proposal%")
	if err := handlers.SeedPeriodStageDates(db, period.ID, []handlers.StageDateSeed{
		{Stage: "Sosialisasi", Start: "2026-03-09", End: "2026-03-12"},
		{Stage: "Seleksi ide, pembentukan tim, dan pencarian pembimbing", Start: "2026-03-09", End: "2026-04-09"},
		{Stage: "Seleksi proposal (internal Unila)", Start: "2026-03-09", End: "2026-04-09"},
		{Stage: "Review dan penilaian proposal", Start: "2026-04-10", End: "2026-04-30"},
		{Stage: "Penetapan Lolos Tahap Pendanaan", Start: "2026-05-22"},
	}); err != nil {
		log.Printf("seed jadwal tahapan periode gagal: %v", err)
	}

	// --- TAHAPAN PKM ---
	stages := []struct {
		Name   string
		Order  int
		Status string
	}{
		{"Pendaftaran & pengusulan", 1, "active"},
		{"Review proposal", 2, "pending"},
		{"Penetapan pendanaan", 3, "pending"},
		{"Pelaksanaan & monitoring", 4, "pending"},
		{"Pelaporan & PIMNAS", 5, "pending"},
	}
	for _, s := range stages {
		var existing models.PKMStage
		if db.Where("period_id = ? AND stage_order = ?", period.ID, s.Order).First(&existing).Error == gorm.ErrRecordNotFound {
			db.Create(&models.PKMStage{ID: newUUID(), PeriodID: period.ID, Name: s.Name, StageOrder: s.Order, Status: s.Status})
		}
	}

	// --- TIM DEMO (butuh akun mahasiswa) ---
	var student models.User
	if err := db.Where("email = ?", "mahasiswa@pkm.unila.ac.id").First(&student).Error; err != nil {
		return
	}
	var team models.Team
	err = db.Where("period_id = ? AND name = ?", period.ID, "Tim Demo PKM Center").First(&team).Error
	if err == gorm.ErrRecordNotFound {
		team = models.Team{ID: newUUID(), PeriodID: period.ID, LeaderID: student.ID, Name: "Tim Demo PKM Center", Status: "formed"}
		if err := db.Create(&team).Error; err != nil {
			log.Printf("seed tim gagal: %v", err)
			return
		}
	} else if err != nil {
		return
	}
	var member models.TeamMember
	if db.Where("team_id = ? AND student_id = ?", team.ID, student.ID).First(&member).Error == gorm.ErrRecordNotFound {
		joined := time.Now()
		db.Create(&models.TeamMember{TeamID: team.ID, StudentID: student.ID, MemberRole: "leader", InvitationStatus: "accepted", JoinedAt: &joined})
	}

	// --- SEED ANGGOTA 4: Dosen, Reviewer, Guidance, Review, & Messages ---
	var dosen models.User
	var reviewer models.User
	db.Where("email = ?", "dosen@pkm.unila.ac.id").First(&dosen)
	db.Where("email = ?", "reviewer@pkm.unila.ac.id").First(&reviewer)

	// Reviewer demo memegang tiga bidang agar antrean seleksi ide/proposal per bidang langsung terisi
	var reviewerFieldCount int64
	db.Model(&models.UserExpertise{}).Where("user_id = ?", reviewer.ID).Count(&reviewerFieldCount)
	if reviewer.ID != "" && reviewerFieldCount == 0 {
		var demoFields []models.ExpertiseField
		db.Where("name IN ?", []string{"Teknologi & Rekayasa", "Pertanian & Pangan", "MIPA & Lingkungan"}).Find(&demoFields)
		for _, field := range demoFields {
			db.Create(&models.UserExpertise{UserID: reviewer.ID, ExpertiseID: field.ID, ExpertiseLevel: "expert"})
		}
	}

	var demoProposal models.Proposal
	if db.Where("team_id = ?", team.ID).First(&demoProposal).Error == gorm.ErrRecordNotFound {
		var scheme models.PKMScheme
		db.Where("code = ?", "PKM-KC").First(&scheme)
		demoProposal = models.Proposal{
			ID:       newUUID(),
			TeamID:   team.ID,
			SchemeID: scheme.ID,
			PeriodID: period.ID,
			Title:    "Smart Agriculture IoT untuk Monitoring Lahan Lada Lampung",
			Abstract: "Pengembangan sistem monitoring cerdas berbasis Internet of Things dan sensor kelembaban untuk petani lada di Lampung.",
			Status:   "submitted",
			IsFunded: false,
		}
		db.Create(&demoProposal)
	}

	// --- PROPOSAL CONTOH UNTUK STATISTIK (hanya bila periode ini belum punya proposal massal) ---
	var count int64
	db.Model(&models.Proposal{}).Where("period_id = ?", period.ID).Count(&count)
	if count < 10 {
		seedCounts := []struct {
			Code string
			N    int
		}{
			{"PKM-K", 87}, {"PKM-PI", 92}, {"PKM-PM", 64}, {"PKM-KC", 41},
			{"PKM-GFT", 12}, {"PKM-KI", 38}, {"PKM-AI", 9}, {"PKM-RE", 56}, {"PKM-RSH", 27}, {"PKM-VGK", 7},
		}
		for _, sc := range seedCounts {
			var scheme models.PKMScheme
			if err := db.Where("code = ?", sc.Code).First(&scheme).Error; err != nil {
				continue
			}
			proposals := make([]models.Proposal, 0, sc.N)
			for i := 0; i < sc.N; i++ {
				status, funded := "submitted", false
				if i%4 == 0 {
					status, funded = "funded", true
				}
				proposals = append(proposals, models.Proposal{
					ID:       newUUID(),
					TeamID:   team.ID,
					SchemeID: scheme.ID,
					PeriodID: period.ID,
					Title:    fmt.Sprintf("Usulan %s #%d", sc.Code, i+1),
					Abstract: "Data contoh untuk mengisi statistik usulan per skema PKM.",
					Status:   status,
					IsFunded: funded,
				})
			}
			if err := db.CreateInBatches(proposals, 200).Error; err != nil {
				log.Printf("seed proposal %s gagal: %v", sc.Code, err)
			}
		}
	}
	if db.Where("team_id = ?", team.ID).First(&demoProposal).Error == nil {
		// 1. Permintaan Bimbingan (Supervisor Request)
		var existingReq models.SupervisorRequest
		if dosen.ID != "" && db.Where("proposal_id = ? AND lecturer_id = ?", demoProposal.ID, dosen.ID).First(&existingReq).Error == gorm.ErrRecordNotFound {
			db.Create(&models.SupervisorRequest{
				ID:             newUUID(),
				ProposalID:     demoProposal.ID,
				LecturerID:     dosen.ID,
				RequestedBy:    &student.ID,
				RequestMessage: "Selamat siang Bapak Dr. Budi, mohon kesediaan Bapak untuk menjadi dosen pembimbing tim kami pada skema PKM-KC pengembangan Smart IoT Monitoring. Kami sangat mengharapkan arahan Bapak.",
				Status:         "pending",
				CreatedAt:      time.Now().Add(-48 * time.Hour),
			})
		}

		// 2. Proposal Bimbingan Aktif (Accepted proposal)
		var acceptedProposal models.Proposal
		if err := db.Where("team_id = ? AND id != ?", team.ID, demoProposal.ID).First(&acceptedProposal).Error; err == gorm.ErrRecordNotFound {
			acceptedProposal = models.Proposal{
				ID:       newUUID(),
				TeamID:   team.ID,
				SchemeID: demoProposal.SchemeID,
				PeriodID: period.ID,
				Title:    "Implementasi AI Vision untuk Sortir Biji Kopi Robusta Lampung",
				Abstract: "Inovasi sistem sortir otomatis kualitas biji kopi menggunakan computer vision berbasis edge AI untuk meningkatkan nilai jual petani kopi Tanggamus.",
				Status:   "submitted",
				IsFunded: false,
			}
			db.Create(&acceptedProposal)
		}

		if dosen.ID != "" && acceptedProposal.ID != "" {
			var sup models.ProposalSupervisor
			if db.Where("proposal_id = ? AND lecturer_id = ?", acceptedProposal.ID, dosen.ID).First(&sup).Error == gorm.ErrRecordNotFound {
				db.Create(&models.ProposalSupervisor{
					ProposalID: acceptedProposal.ID,
					LecturerID: dosen.ID,
					IsPrimary:  true,
					AssignedAt: time.Now().Add(-7 * 24 * time.Hour),
				})
			}

			// Guidance Sessions (Slot & Jadwal Bimbingan)
			var gs models.GuidanceSession
			if db.Where("proposal_id = ? AND lecturer_id = ?", acceptedProposal.ID, dosen.ID).First(&gs).Error == gorm.ErrRecordNotFound {
				db.Create(&models.GuidanceSession{
					ID:           newUUID(),
					ProposalID:   acceptedProposal.ID,
					LecturerID:   &dosen.ID,
					ScheduledAt:  time.Now().Add(48 * time.Hour),
					Location:     "Ruang Dosen Teknik Elektro Lt. 2",
					MeetingURL:   "https://meet.google.com/pkm-unila-bimbingan",
					Status:       "scheduled",
					Agenda:       "Review bab 3 metodologi riset dan pengujian model deep learning",
					MeetingNotes: "Siapkan sampel dataset uji biji kopi dan skema wiring hardware",
				})
			}

			// Proposal Feedback (Rekap Catatan Revisi)
			var fb models.ProposalFeedback
			if db.Where("proposal_id = ?", acceptedProposal.ID).First(&fb).Error == gorm.ErrRecordNotFound {
				db.Create(&models.ProposalFeedback{
					ID:               newUUID(),
					ProposalID:       acceptedProposal.ID,
					AuthorID:         &dosen.ID,
					FeedbackType:     "revision",
					Comment:          "Perbaiki tabel perbandingan akurasi model AI dengan riset terdahulu, dan pertegas mitra pengujian lapangan.",
					RequiresRevision: true,
					CreatedAt:        time.Now().Add(-24 * time.Hour),
				})
			}
		}

		// 3. Reviewer Assignment & Criteria
		if reviewer.ID != "" {
			var ra models.ReviewAssignment
			deadline := time.Now().Add(5 * 24 * time.Hour)
			if db.Where("proposal_id = ? AND reviewer_id = ?", demoProposal.ID, reviewer.ID).First(&ra).Error == gorm.ErrRecordNotFound {
				db.Create(&models.ReviewAssignment{
					ID:             newUUID(),
					ProposalID:     demoProposal.ID,
					ReviewerID:     reviewer.ID,
					Status:         "assigned",
					ReviewDeadline: &deadline,
					AssignedAt:     time.Now().Add(-2 * 24 * time.Hour),
				})
			}
		}

		// 4. Direct Messages (Sistem Chat)
		if dosen.ID != "" && student.ID != "" {
			var dm models.DirectMessage
			if db.Where("sender_id = ? AND receiver_id = ?", student.ID, dosen.ID).First(&dm).Error == gorm.ErrRecordNotFound {
				db.Create(&models.DirectMessage{
					ID:         newUUID(),
					SenderID:   student.ID,
					ReceiverID: dosen.ID,
					ProposalID: &demoProposal.ID,
					Message:    "Selamat siang Bapak Dr. Budi, izin bertanya untuk revisi metodologi apakah dataset minimal 500 sampel sudah mencukupi?",
					IsRead:     true,
					CreatedAt:  time.Now().Add(-3 * time.Hour),
				})
				db.Create(&models.DirectMessage{
					ID:         newUUID(),
					SenderID:   dosen.ID,
					ReceiverID: student.ID,
					ProposalID: &demoProposal.ID,
					Message:    "Siang Nadia. 500 sampel sudah bagus sebagai data awal, pastikan ada variasi pencahayaan dan resolusi kamera ya.",
					IsRead:     false,
					CreatedAt:  time.Now().Add(-2 * time.Hour),
				})
			}
		}
	}
}

// newUUID menghasilkan UUID v4 tanpa dependensi eksternal.
func newUUID() string {
	b := make([]byte, 16)
	if _, err := rand.Read(b); err != nil {
		return fmt.Sprintf("%d", time.Now().UnixNano())
	}
	b[6] = (b[6] & 0x0f) | 0x40
	b[8] = (b[8] & 0x3f) | 0x80
	return fmt.Sprintf("%x-%x-%x-%x-%x", b[0:4], b[4:6], b[6:8], b[8:10], b[10:16])
}
