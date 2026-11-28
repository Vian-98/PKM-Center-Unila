package handlers

import (
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
	"pkm-center/backend/internal/models"
)

// PeriodHandler mengelola periode PKM (contoh: "PKM 2026", "PKM 2027") dari panel admin.
// Tim, usulan, dan pilihan rencana mahasiswa dicatat per periode, jadi periode baru
// harus dibuka di sini supaya mahasiswa bisa mulai lagi dari awal tiap tahun.
type PeriodHandler struct {
	DB *gorm.DB
}

var validPeriodStatus = map[string]bool{"draft": true, "open": true, "closed": true, "archived": true}

// tahapan bawaan untuk periode baru bila belum ada periode lain yang bisa disalin.
var defaultStageNames = []string{
	"Pendaftaran & pengusulan",
	"Review proposal",
	"Penetapan pendanaan",
	"Pelaksanaan & monitoring",
	"Pelaporan & PIMNAS",
}

type periodInput struct {
	Name              string `json:"name"`
	Year              int    `json:"year"`
	RegistrationStart string `json:"registrationStart"`
	RegistrationEnd   string `json:"registrationEnd"`
	Status            string `json:"status"`
	// StageDates nil berarti jadwal tahapan tidak diubah (mis. tombol Buka/Tutup periode).
	StageDates *[]stageDate `json:"stageDates"`
}

// stageDate adalah tanggal satu tahapan timeline milik sebuah periode (format YYYY-MM-DD).
type stageDate struct {
	Stage string `json:"stage"`
	Start string `json:"start"`
	End   string `json:"end"`
}

var namaBulan = []string{"Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"}

// formatStageLabel menyusun teks tanggal untuk timeline, mis. "1 – 15 Februari 2027".
func formatStageLabel(start, end *time.Time) string {
	if start == nil {
		return ""
	}
	s := *start
	if end == nil || end.Equal(s) {
		return fmt.Sprintf("%d %s %d", s.Day(), namaBulan[s.Month()-1], s.Year())
	}
	e := *end
	switch {
	case s.Year() == e.Year() && s.Month() == e.Month():
		return fmt.Sprintf("%d – %d %s %d", s.Day(), e.Day(), namaBulan[e.Month()-1], e.Year())
	case s.Year() == e.Year():
		return fmt.Sprintf("%d %s – %d %s %d", s.Day(), namaBulan[s.Month()-1], e.Day(), namaBulan[e.Month()-1], e.Year())
	default:
		return fmt.Sprintf("%d %s %d – %d %s %d", s.Day(), namaBulan[s.Month()-1], s.Year(), e.Day(), namaBulan[e.Month()-1], e.Year())
	}
}

// cleanStageDates memeriksa jadwal tahapan dari formulir dan mengembalikan JSON untuk disimpan.
func cleanStageDates(in []stageDate) ([]byte, string) {
	out := []stageDate{}
	for _, d := range in {
		stage := strings.TrimSpace(d.Stage)
		if stage == "" {
			continue
		}
		start, err := parseOptionalDate(d.Start)
		if err != nil {
			return nil, "Tanggal mulai tahapan \"" + stage + "\" tidak valid"
		}
		end, err := parseOptionalDate(d.End)
		if err != nil {
			return nil, "Tanggal selesai tahapan \"" + stage + "\" tidak valid"
		}
		if start == nil && end != nil {
			return nil, "Isi tanggal mulai tahapan \"" + stage + "\" lebih dulu"
		}
		if start != nil && end != nil && end.Before(*start) {
			return nil, "Tanggal selesai tahapan \"" + stage + "\" harus setelah tanggal mulai"
		}
		item := stageDate{Stage: stage}
		if start != nil {
			item.Start = start.Format("2006-01-02")
		}
		if end != nil {
			item.End = end.Format("2006-01-02")
		}
		out = append(out, item)
	}
	data, _ := json.Marshal(out)
	return data, ""
}

// saveStageDates menyimpan jadwal tahapan ke kolom stage_dates periode.
func saveStageDates(tx *gorm.DB, periodID string, data []byte) error {
	return tx.Exec("UPDATE pkm_periods SET stage_dates = ?::jsonb WHERE id = ?", string(data), periodID).Error
}

// StageDateSeed adalah satu tanggal tahapan untuk data contoh (seed).
type StageDateSeed struct {
	Stage, Start, End string
}

// SeedPeriodStageDates mengisi jadwal tahapan periode bila belum pernah diisi, lalu
// menyalinnya ke timeline bila periode sedang dibuka. Dipakai oleh seed di cmd/api.
func SeedPeriodStageDates(db *gorm.DB, periodID string, items []StageDateSeed) error {
	var filled int64
	if err := db.Raw("SELECT COALESCE(jsonb_array_length(stage_dates), 0) FROM pkm_periods WHERE id = ?", periodID).Scan(&filled).Error; err != nil {
		return err
	}
	if filled > 0 {
		return nil
	}
	in := make([]stageDate, 0, len(items))
	for _, it := range items {
		in = append(in, stageDate{Stage: it.Stage, Start: it.Start, End: it.End})
	}
	data, msg := cleanStageDates(in)
	if msg != "" {
		return fmt.Errorf("%s", msg)
	}
	return db.Transaction(func(tx *gorm.DB) error {
		if err := saveStageDates(tx, periodID, data); err != nil {
			return err
		}
		var status string
		if err := tx.Raw("SELECT status FROM pkm_periods WHERE id = ?", periodID).Scan(&status).Error; err != nil {
			return err
		}
		if status == "open" {
			return syncTimelineFromPeriod(tx, periodID)
		}
		return nil
	})
}

// syncTimelineFromPeriod menyalin jadwal tahapan periode ke timeline tahunnya.
// Hanya dipanggil untuk periode yang sedang dibuka. Tahapan tanpa tanggal tidak diubah.
func syncTimelineFromPeriod(tx *gorm.DB, periodID string) error {
	var row struct {
		Year       int
		StageDates string
	}
	if err := tx.Raw("SELECT year, stage_dates::text AS stage_dates FROM pkm_periods WHERE id = ?", periodID).Scan(&row).Error; err != nil {
		return err
	}
	var dates []stageDate
	if err := json.Unmarshal([]byte(row.StageDates), &dates); err != nil {
		return nil
	}
	for _, d := range dates {
		start, err1 := parseOptionalDate(d.Start)
		end, err2 := parseOptionalDate(d.End)
		if err1 != nil || err2 != nil || start == nil {
			continue
		}
		label := formatStageLabel(start, end)
		if err := tx.Model(&models.Timeline{}).Where("year = ? AND stage = ?", row.Year, d.Stage).Update("label", label).Error; err != nil {
			return err
		}
	}
	return nil
}

func parseOptionalDate(value string) (*time.Time, error) {
	value = strings.TrimSpace(value)
	if value == "" {
		return nil, nil
	}
	if len(value) > 10 {
		value = value[:10]
	}
	t, err := time.Parse("2006-01-02", value)
	if err != nil {
		return nil, err
	}
	return &t, nil
}

// apply memeriksa input dan mengisi period. Mengembalikan pesan galat untuk pengguna.
func (in periodInput) apply(period *models.PKMPeriod) string {
	name := strings.TrimSpace(in.Name)
	if name == "" {
		return "Nama periode wajib diisi"
	}
	if in.Year < 2000 || in.Year > 2100 {
		return "Tahun periode tidak valid"
	}
	status := strings.TrimSpace(in.Status)
	if status == "" {
		status = "draft"
	}
	if !validPeriodStatus[status] {
		return "Status periode tidak dikenal"
	}
	start, err := parseOptionalDate(in.RegistrationStart)
	if err != nil {
		return "Tanggal mulai pendaftaran tidak valid"
	}
	end, err := parseOptionalDate(in.RegistrationEnd)
	if err != nil {
		return "Tanggal akhir pendaftaran tidak valid"
	}
	if start != nil && end != nil && end.Before(*start) {
		return "Tanggal akhir pendaftaran harus setelah tanggal mulai"
	}
	period.Name = name
	period.Year = in.Year
	period.Status = status
	period.RegistrationStart = start
	period.RegistrationEnd = end
	return ""
}

// defaultTimelineStages dipakai bila belum ada timeline tahun lain yang bisa disalin.
var defaultTimelineStages = []string{
	"Sosialisasi",
	"Seleksi ide, pembentukan tim, dan pencarian pembimbing",
	"Seleksi proposal (internal Unila)",
	"Review dan penilaian proposal",
	"Penetapan Lolos Tahap Pendanaan",
}

// ensureTimeline membuat timeline untuk tahun periode bila belum ada, dengan menyalin
// nama tahapan dari tahun terakhir yang punya timeline. Tanggal diisi admin lewat tab Timeline.
func ensureTimeline(tx *gorm.DB, year int) error {
	var count int64
	if err := tx.Model(&models.Timeline{}).Where("year = ?", year).Count(&count).Error; err != nil {
		return err
	}
	if count > 0 {
		return nil
	}
	names := []string{}
	var latest models.Timeline
	if tx.Where("year <> ?", year).Order("year DESC").First(&latest).Error == nil {
		var rows []models.Timeline
		tx.Where("year = ?", latest.Year).Order("\"order\" ASC, id ASC").Find(&rows)
		for _, r := range rows {
			names = append(names, r.Stage)
		}
	}
	if len(names) == 0 {
		names = defaultTimelineStages
	}
	for i, name := range names {
		if err := tx.Create(&models.Timeline{Year: year, Stage: name, Label: "Jadwal menyusul", Order: i + 1}).Error; err != nil {
			return err
		}
	}
	return nil
}

// Active (publik) mengembalikan periode yang sedang dibuka, dipakai beranda untuk memilih timeline.
func (h PeriodHandler) Active(c *gin.Context) {
	var period models.PKMPeriod
	if err := h.DB.Where("status = ?", "open").Order("year DESC, created_at DESC").First(&period).Error; err != nil {
		c.JSON(http.StatusOK, gin.H{"data": nil})
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": gin.H{"id": period.ID, "name": period.Name, "year": period.Year}})
}

// closeOtherOpen menutup periode lain yang masih "open" agar hanya satu periode aktif.
func closeOtherOpen(tx *gorm.DB, keepID string) error {
	return tx.Model(&models.PKMPeriod{}).
		Where("status = ? AND id <> ?", "open", keepID).
		Update("status", "closed").Error
}

func (h PeriodHandler) duplicateName(name string, year int, exceptID string) bool {
	var count int64
	q := h.DB.Model(&models.PKMPeriod{}).Where("LOWER(name) = LOWER(?) AND year = ?", name, year)
	if exceptID != "" {
		q = q.Where("id <> ?", exceptID)
	}
	q.Count(&count)
	return count > 0
}

// List menampilkan semua periode beserta jumlah tim dan usulan di dalamnya.
func (h PeriodHandler) List(c *gin.Context) {
	type row struct {
		ID                string          `json:"id"`
		Name              string          `json:"name"`
		Year              int             `json:"year"`
		RegistrationStart *time.Time      `json:"registrationStart"`
		RegistrationEnd   *time.Time      `json:"registrationEnd"`
		Status            string          `json:"status"`
		CreatedAt         time.Time       `json:"createdAt"`
		TeamCount         int64           `json:"teamCount"`
		ProposalCount     int64           `json:"proposalCount"`
		StageCount        int64           `json:"stageCount"`
		StageDatesText    string          `json:"-" gorm:"column:stage_dates_text"`
		StageDates        json.RawMessage `json:"stageDates" gorm:"-"`
	}
	rows := []row{}
	err := h.DB.Raw(`
		SELECT p.id, p.name, p.year, p.registration_start, p.registration_end, p.status, p.created_at,
		       COALESCE(p.stage_dates, '[]'::jsonb)::text AS stage_dates_text,
		       (SELECT COUNT(*) FROM teams t WHERE t.period_id = p.id) AS team_count,
		       (SELECT COUNT(*) FROM proposals pr WHERE pr.period_id = p.id) AS proposal_count,
		       (SELECT COUNT(*) FROM pkm_stages s WHERE s.period_id = p.id) AS stage_count
		FROM pkm_periods p
		ORDER BY p.year DESC, p.created_at DESC`).Scan(&rows).Error
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal memuat periode"})
		return
	}
	for i := range rows {
		if rows[i].StageDatesText == "" {
			rows[i].StageDatesText = "[]"
		}
		rows[i].StageDates = json.RawMessage(rows[i].StageDatesText)
	}
	c.JSON(http.StatusOK, gin.H{"data": rows})
}

// Create membuat periode baru dan menyalin daftar tahapan dari periode terakhir.
func (h PeriodHandler) Create(c *gin.Context) {
	var in periodInput
	if err := c.ShouldBindJSON(&in); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Data periode tidak valid"})
		return
	}
	period := models.PKMPeriod{ID: uuidV4()}
	if msg := in.apply(&period); msg != "" {
		c.JSON(http.StatusBadRequest, gin.H{"message": msg})
		return
	}
	if h.duplicateName(period.Name, period.Year, "") {
		c.JSON(http.StatusConflict, gin.H{"message": "Periode dengan nama dan tahun ini sudah ada"})
		return
	}
	var stageData []byte
	if in.StageDates != nil {
		data, msg := cleanStageDates(*in.StageDates)
		if msg != "" {
			c.JSON(http.StatusBadRequest, gin.H{"message": msg})
			return
		}
		stageData = data
	}

	err := h.DB.Transaction(func(tx *gorm.DB) error {
		// Ambil tahapan dari periode terbaru sebelum periode baru dibuat.
		var source models.PKMPeriod
		stageNames := []string{}
		if tx.Order("year DESC, created_at DESC").First(&source).Error == nil {
			var stages []models.PKMStage
			tx.Where("period_id = ?", source.ID).Order("stage_order ASC").Find(&stages)
			for _, s := range stages {
				stageNames = append(stageNames, s.Name)
			}
		}
		if len(stageNames) == 0 {
			stageNames = defaultStageNames
		}

		// Tutup periode lain lebih dulu: database hanya mengizinkan satu periode "open".
		if period.Status == "open" {
			if err := closeOtherOpen(tx, period.ID); err != nil {
				return err
			}
		}
		if err := tx.Create(&period).Error; err != nil {
			return err
		}
		if err := ensureTimeline(tx, period.Year); err != nil {
			return err
		}
		if stageData != nil {
			if err := saveStageDates(tx, period.ID, stageData); err != nil {
				return err
			}
		}
		if period.Status == "open" {
			if err := syncTimelineFromPeriod(tx, period.ID); err != nil {
				return err
			}
		}
		for i, name := range stageNames {
			status := "pending"
			if i == 0 {
				status = "active"
			}
			if err := tx.Create(&models.PKMStage{ID: uuidV4(), PeriodID: period.ID, Name: name, StageOrder: i + 1, Status: status}).Error; err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal membuat periode"})
		return
	}
	c.JSON(http.StatusCreated, gin.H{"data": period, "message": "Periode dibuat"})
}

// Update mengubah data periode. Bila status diubah menjadi "open", periode lain ditutup.
func (h PeriodHandler) Update(c *gin.Context) {
	var period models.PKMPeriod
	if err := h.DB.Where("id = ?", c.Param("id")).First(&period).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"message": "Periode tidak ditemukan"})
		return
	}
	var in periodInput
	if err := c.ShouldBindJSON(&in); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Data periode tidak valid"})
		return
	}
	if msg := in.apply(&period); msg != "" {
		c.JSON(http.StatusBadRequest, gin.H{"message": msg})
		return
	}
	if h.duplicateName(period.Name, period.Year, period.ID) {
		c.JSON(http.StatusConflict, gin.H{"message": "Periode dengan nama dan tahun ini sudah ada"})
		return
	}
	var stageData []byte
	if in.StageDates != nil {
		data, msg := cleanStageDates(*in.StageDates)
		if msg != "" {
			c.JSON(http.StatusBadRequest, gin.H{"message": msg})
			return
		}
		stageData = data
	}
	err := h.DB.Transaction(func(tx *gorm.DB) error {
		// Tutup periode lain lebih dulu: database hanya mengizinkan satu periode "open".
		if period.Status == "open" {
			if err := closeOtherOpen(tx, period.ID); err != nil {
				return err
			}
		}
		if err := tx.Model(&models.PKMPeriod{}).Where("id = ?", period.ID).Updates(map[string]interface{}{
			"name":               period.Name,
			"year":               period.Year,
			"status":             period.Status,
			"registration_start": period.RegistrationStart,
			"registration_end":   period.RegistrationEnd,
		}).Error; err != nil {
			return err
		}
		if err := ensureTimeline(tx, period.Year); err != nil {
			return err
		}
		if stageData != nil {
			if err := saveStageDates(tx, period.ID, stageData); err != nil {
				return err
			}
		}
		// Periode aktif: jadwal tahapannya menjadi tanggal di timeline (dan beranda).
		if period.Status == "open" {
			return syncTimelineFromPeriod(tx, period.ID)
		}
		return nil
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal menyimpan periode"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": period, "message": "Periode tersimpan"})
}

// Delete menghapus periode yang belum punya tim maupun usulan.
func (h PeriodHandler) Delete(c *gin.Context) {
	id := c.Param("id")
	var period models.PKMPeriod
	if err := h.DB.Where("id = ?", id).First(&period).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"message": "Periode tidak ditemukan"})
		return
	}
	var teams, proposals int64
	h.DB.Model(&models.Team{}).Where("period_id = ?", id).Count(&teams)
	h.DB.Model(&models.Proposal{}).Where("period_id = ?", id).Count(&proposals)
	if teams > 0 || proposals > 0 {
		c.JSON(http.StatusConflict, gin.H{"message": "Periode ini sudah berisi tim atau usulan. Ubah statusnya menjadi Ditutup atau Diarsipkan saja."})
		return
	}
	if err := h.DB.Delete(&models.PKMPeriod{}, "id = ?", id).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal menghapus periode"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "Periode dihapus"})
}
