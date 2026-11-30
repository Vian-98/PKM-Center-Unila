package handlers

import (
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
	"pkm-center/backend/internal/models"
)

// parseSkills memisahkan daftar keahlian yang disimpan sebagai string dipisahkan koma.
func parseSkills(raw string) []string {
	parts := strings.Split(raw, ",")
	out := make([]string, 0, len(parts))
	for _, p := range parts {
		if trimmed := strings.TrimSpace(p); trimmed != "" {
			out = append(out, trimmed)
		}
	}
	if len(out) == 0 {
		return []string{"Kolaborasi", "Disiplin"}
	}
	return out
}

// checkStudentAvailableForTeam memvalidasi aturan Belmawa (1 mahasiswa = 1 tim per periode).
// Mengembalikan pesan konflik bila mahasiswa sudah terikat tim lain yang memiliki usulan atau anggota lain,
// atau daftar ID tim draf kosong yang aman dibersihkan saat mahasiswa pindah ke tim baru.
func (h StudentHandler) checkStudentAvailableForTeam(studentID, periodID, targetTeamID string) (string, []string) {
	// 1. Cek keanggotaan sebagai anggota di tim lain pada periode yang sama
	var otherMemberTeam struct {
		TeamName string
	}
	err := h.DB.Table("team_members tm").
		Select("t.name as team_name").
		Joins("JOIN teams t ON t.id = tm.team_id").
		Where("tm.student_id = ? AND t.period_id = ? AND t.id <> ? AND tm.member_role <> 'leader' AND tm.invitation_status = 'accepted'",
			studentID, periodID, targetTeamID).
		Limit(1).
		Scan(&otherMemberTeam).Error
	if err == nil && otherMemberTeam.TeamName != "" {
		return fmt.Sprintf("Mahasiswa sudah terdaftar sebagai anggota di %s pada periode ini. Keluar dari tim sebelumnya terlebih dahulu sebelum bergabung ke tim baru.", otherMemberTeam.TeamName), nil
	}

	// 2. Cek apakah masih memimpin tim lain pada periode yang sama
	var ownTeams []models.Team
	h.DB.Where("leader_id = ? AND period_id = ? AND id <> ?", studentID, periodID, targetTeamID).Find(&ownTeams)
	emptyIDs := make([]string, 0, len(ownTeams))
	for _, own := range ownTeams {
		var ownProposals, ownMembers int64
		h.DB.Model(&models.Proposal{}).Where("team_id = ?", own.ID).Count(&ownProposals)
		h.DB.Model(&models.TeamMember{}).Where("team_id = ? AND student_id <> ?", own.ID, studentID).Count(&ownMembers)
		if ownProposals > 0 || ownMembers > 0 {
			return fmt.Sprintf("Mahasiswa masih menjadi ketua %s yang memiliki usulan/anggota aktif. Hapus usulan dan keluarkan anggota tim tersebut terlebih dahulu sebelum bergabung ke tim lain.", own.Name), nil
		}
		emptyIDs = append(emptyIDs, own.ID)
	}
	return "", emptyIDs
}

func (h StudentHandler) listTeamInvitationsData(userID string) ([]gin.H, []gin.H) {
	incoming := []gin.H{}
	incRows, err := h.DB.Table("team_invitations ti").
		Select(`ti.id, ti.team_id, t.name as team_name, COALESCE(t.scheme_code, 'PKM-KC') as scheme,
		        ti.sender_id, u.full_name as sender_name, u.email as sender_email,
		        COALESCE(sp.faculty, '') as sender_faculty, COALESCE(sp.study_program, sp.department, '') as sender_prodi,
		        COALESCE(ti.role_offered, 'Calon Anggota Multidisiplin') as role_offered, ti.message, ti.status, ti.created_at, ti.responded_at`).
		Joins("JOIN teams t ON t.id = ti.team_id").
		Joins("JOIN users u ON u.id = ti.sender_id").
		Joins("LEFT JOIN student_profiles sp ON sp.user_id = u.id").
		Where("ti.recipient_id = ?", userID).
		Order("ti.created_at DESC").
		Rows()
	if err == nil {
		defer incRows.Close()
		for incRows.Next() {
			var r struct {
				ID            string     `json:"id"`
				TeamID        string     `json:"teamId"`
				TeamName      string     `json:"teamName"`
				Scheme        string     `json:"scheme"`
				SenderID      string     `json:"senderId"`
				SenderName    string     `json:"senderName"`
				SenderEmail   string     `json:"senderEmail"`
				SenderFaculty string     `json:"senderFaculty"`
				SenderProdi   string     `json:"senderProdi"`
				RoleOffered   string     `json:"roleOffered"`
				Message       string     `json:"message"`
				Status        string     `json:"status"`
				CreatedAt     time.Time  `json:"createdAt"`
				RespondedAt   *time.Time `json:"respondedAt"`
			}
			if h.DB.ScanRows(incRows, &r) == nil {
				incoming = append(incoming, gin.H{
					"id":            r.ID,
					"teamId":        r.TeamID,
					"teamName":      r.TeamName,
					"scheme":        orDefault(r.Scheme, "PKM-KC"),
					"senderId":      r.SenderID,
					"senderName":    r.SenderName,
					"senderEmail":   r.SenderEmail,
					"senderFaculty": r.SenderFaculty,
					"senderProdi":   r.SenderProdi,
					"roleOffered":   orDefault(r.RoleOffered, "Calon Anggota Multidisiplin"),
					"message":       r.Message,
					"status":        r.Status,
					"createdAt":     r.CreatedAt,
					"respondedAt":   r.RespondedAt,
				})
			}
		}
	}

	outgoing := []gin.H{}
	outRows, err := h.DB.Table("team_invitations ti").
		Select(`ti.id, ti.team_id, t.name as team_name, COALESCE(t.scheme_code, 'PKM-KC') as scheme,
		        ti.recipient_id, u.full_name as recipient_name, u.email as recipient_email,
		        COALESCE(sp.student_number, '') as recipient_npm, COALESCE(sp.faculty, '') as recipient_faculty,
		        COALESCE(sp.study_program, sp.department, '') as recipient_prodi,
		        COALESCE(ti.role_offered, 'Calon Anggota Multidisiplin') as role_offered, ti.message, ti.status, ti.created_at, ti.responded_at`).
		Joins("JOIN teams t ON t.id = ti.team_id").
		Joins("JOIN users u ON u.id = ti.recipient_id").
		Joins("LEFT JOIN student_profiles sp ON sp.user_id = u.id").
		Where("ti.sender_id = ? OR t.leader_id = ?", userID, userID).
		Order("ti.created_at DESC").
		Rows()
	if err == nil {
		defer outRows.Close()
		for outRows.Next() {
			var r struct {
				ID               string     `json:"id"`
				TeamID           string     `json:"teamId"`
				TeamName         string     `json:"teamName"`
				Scheme           string     `json:"scheme"`
				RecipientID      string     `json:"recipientId"`
				RecipientName    string     `json:"recipientName"`
				RecipientEmail   string     `json:"recipientEmail"`
				RecipientNPM     string     `json:"recipientNpm"`
				RecipientFaculty string     `json:"recipientFaculty"`
				RecipientProdi   string     `json:"recipientProdi"`
				RoleOffered      string     `json:"roleOffered"`
				Message          string     `json:"message"`
				Status           string     `json:"status"`
				CreatedAt        time.Time  `json:"createdAt"`
				RespondedAt      *time.Time `json:"respondedAt"`
			}
			if h.DB.ScanRows(outRows, &r) == nil {
				outgoing = append(outgoing, gin.H{
					"id":               r.ID,
					"teamId":           r.TeamID,
					"teamName":         r.TeamName,
					"scheme":           orDefault(r.Scheme, "PKM-KC"),
					"recipientId":      r.RecipientID,
					"recipientName":    r.RecipientName,
					"recipientEmail":   r.RecipientEmail,
					"recipientNpm":     r.RecipientNPM,
					"recipientFaculty": r.RecipientFaculty,
					"recipientProdi":   r.RecipientProdi,
					"roleOffered":      orDefault(r.RoleOffered, "Calon Anggota Multidisiplin"),
					"message":          r.Message,
					"status":           r.Status,
					"createdAt":        r.CreatedAt,
					"respondedAt":      r.RespondedAt,
				})
			}
		}
	}

	return incoming, outgoing
}

// GetTeamManagement mengembalikan seluruh state nyata Manajemen Tim dari PostgreSQL:
// tim aktif beserta anggotanya, dosen pembimbing, undangan masuk/keluar,
// permintaan bergabung dari bursa lowongan, serta lowongan yang dipasang tim.
func (h StudentHandler) GetTeamManagement(c *gin.Context) {
	userID := getUserIDFromContext(c)
	if userID == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "Akses tidak diizinkan"})
		return
	}

	period, periodErr := h.currentPeriod()
	incomingInv, outgoingInv := h.listTeamInvitationsData(userID)

	var teamPayload interface{} = nil
	incomingRequests := []gin.H{}
	myVacancies := []gin.H{}
	var supervisorPayload interface{} = nil

	if periodErr == nil {
		if team, found := h.findTeam(userID, period.ID); found {
			var leader models.User
			h.DB.First(&leader, "id = ?", team.LeaderID)

			members := []gin.H{}
			mRows, err := h.DB.Table("team_members tm").
				Select(`tm.student_id, u.full_name as name, u.email,
				        COALESCE(sp.student_number, '-') as npm,
				        COALESCE(sp.faculty, 'Universitas Lampung') as faculty,
				        COALESCE(sp.study_program, sp.department, 'Universitas Lampung') as study_program,
				        tm.member_role, tm.invitation_status, tm.joined_at`).
				Joins("JOIN users u ON u.id = tm.student_id").
				Joins("LEFT JOIN student_profiles sp ON sp.user_id = tm.student_id").
				Where("tm.team_id = ? AND tm.invitation_status NOT IN ('rejected', 'removed')", team.ID).
				Order("CASE WHEN tm.member_role = 'leader' THEN 0 ELSE 1 END, tm.joined_at ASC").
				Rows()
			if err == nil {
				defer mRows.Close()
				for mRows.Next() {
					var m struct {
						StudentID        string     `json:"studentId"`
						Name             string     `json:"name"`
						Email            string     `json:"email"`
						NPM              string     `json:"npm"`
						Faculty          string     `json:"faculty"`
						StudyProgram     string     `json:"studyProgram"`
						MemberRole       string     `json:"memberRole"`
						InvitationStatus string     `json:"invitationStatus"`
						JoinedAt         *time.Time `json:"joinedAt"`
					}
					if h.DB.ScanRows(mRows, &m) == nil {
						members = append(members, gin.H{
							"studentId":        m.StudentID,
							"name":             m.Name,
							"email":            m.Email,
							"npm":              orDefault(m.NPM, "-"),
							"faculty":          orDefault(m.Faculty, "Universitas Lampung"),
							"studyProgram":     orDefault(m.StudyProgram, "Universitas Lampung"),
							"memberRole":       m.MemberRole,
							"invitationStatus": m.InvitationStatus,
							"joinedAt":         m.JoinedAt,
						})
					}
				}
			}

			// Pembimbing aktif atau permohonan pembimbing terbaru dari proposal tim
			var proposal models.Proposal
			if h.DB.Where("team_id = ?", team.ID).Order("updated_at DESC, created_at DESC").First(&proposal).Error == nil {
				var sup struct {
					LecturerID     string `json:"lecturerId"`
					Name           string `json:"name"`
					Email          string `json:"email"`
					LecturerNumber string `json:"lecturerNumber"`
					Faculty        string `json:"faculty"`
					StudyProgram   string `json:"studyProgram"`
					Status         string `json:"status"`
				}
				h.DB.Table("proposal_supervisors ps").
					Select("ps.lecturer_id, u.full_name as name, u.email, lp.lecturer_number, lp.faculty, lp.study_program, 'Disetujui' as status").
					Joins("JOIN users u ON u.id = ps.lecturer_id").
					Joins("LEFT JOIN lecturer_profiles lp ON lp.user_id = ps.lecturer_id").
					Where("ps.proposal_id = ?", proposal.ID).
					Order("ps.is_primary DESC").
					Limit(1).
					Scan(&sup)
				if sup.Name == "" {
					h.DB.Table("supervisor_requests sr").
						Select("sr.lecturer_id, u.full_name as name, u.email, lp.lecturer_number, lp.faculty, lp.study_program, CASE WHEN sr.status = 'accepted' THEN 'Disetujui' WHEN sr.status = 'rejected' THEN 'Ditolak' ELSE 'Menunggu Persetujuan' END as status").
						Joins("JOIN users u ON u.id = sr.lecturer_id").
						Joins("LEFT JOIN lecturer_profiles lp ON lp.user_id = sr.lecturer_id").
						Where("sr.proposal_id = ?", proposal.ID).
						Order("sr.created_at DESC").
						Limit(1).
						Scan(&sup)
				}
				if sup.Name != "" {
					supervisorPayload = sup
				}
			}

			teamPayload = gin.H{
				"id":         team.ID,
				"name":       team.Name,
				"schemeCode": orDefault(team.SchemeCode, "PKM-KC"),
				"status":     team.Status,
				"leaderId":   team.LeaderID,
				"leaderName": leader.FullName,
				"leaderEmail": leader.Email,
				"isLeader":   team.LeaderID == userID,
				"hasProposal": proposal.ID != "",
				"members":    members,
			}

			// Permintaan bergabung masuk ke tim ini (dari Bursa Lowongan)
			reqRows, err := h.DB.Table("team_join_requests tjr").
				Select(`tjr.id, tjr.vacancy_id, tjr.team_id, tjr.student_id, tjr.applied_role, tjr.message, tjr.status, tjr.created_at,
				        u.full_name as student_name, u.email as student_email,
				        COALESCE(sp.student_number, '-') as npm,
				        COALESCE(sp.faculty, 'Universitas Lampung') as faculty,
				        COALESCE(sp.study_program, sp.department, 'Universitas Lampung') as prodi`).
				Joins("JOIN users u ON u.id = tjr.student_id").
				Joins("LEFT JOIN student_profiles sp ON sp.user_id = tjr.student_id").
				Where("tjr.team_id = ?", team.ID).
				Order("CASE WHEN tjr.status = 'pending' THEN 0 ELSE 1 END, tjr.created_at DESC").
				Rows()
			if err == nil {
				defer reqRows.Close()
				for reqRows.Next() {
					var r struct {
						ID           string    `json:"id"`
						VacancyID    *string   `json:"vacancyId"`
						TeamID       string    `json:"teamId"`
						StudentID    string    `json:"studentId"`
						AppliedRole  string    `json:"appliedRole"`
						Message      string    `json:"message"`
						Status       string    `json:"status"`
						CreatedAt    time.Time `json:"createdAt"`
						StudentName  string    `json:"studentName"`
						StudentEmail string    `json:"studentEmail"`
						NPM          string    `json:"npm"`
						Faculty      string    `json:"faculty"`
						Prodi        string    `json:"prodi"`
					}
					if h.DB.ScanRows(reqRows, &r) == nil {
						incomingRequests = append(incomingRequests, gin.H{
							"id":           r.ID,
							"vacancyId":    r.VacancyID,
							"teamId":       r.TeamID,
							"studentId":    r.StudentID,
							"studentName":  r.StudentName,
							"studentEmail": r.StudentEmail,
							"npm":          r.NPM,
							"faculty":      r.Faculty,
							"prodi":        r.Prodi,
							"appliedRole":  r.AppliedRole,
							"message":      r.Message,
							"status":       r.Status,
							"createdAt":    r.CreatedAt,
						})
					}
				}
			}

			// Lowongan yang dibuka oleh tim ini
			var vacModels []models.TeamVacancy
			h.DB.Where("team_id = ? AND status = 'open'", team.ID).Order("created_at DESC").Find(&vacModels)
			for _, v := range vacModels {
				myVacancies = append(myVacancies, gin.H{
					"id":            v.ID,
					"teamId":        v.TeamID,
					"scheme":        v.SchemeCode,
					"title":         v.Title,
					"roleName":      v.RoleName,
					"targetFaculty": v.TargetFaculty,
					"targetMajor":   v.TargetMajor,
					"skills":        parseSkills(v.Skills),
					"slots":         v.Slots,
					"description":   v.Description,
					"status":        v.Status,
					"createdAt":     v.CreatedAt,
				})
			}
		}
	}

	c.JSON(http.StatusOK, gin.H{
		"data": gin.H{
			"team":                teamPayload,
			"supervisor":          supervisorPayload,
			"incomingInvitations": incomingInv,
			"outgoingInvitations": outgoingInv,
			"incomingRequests":    incomingRequests,
			"myVacancies":         myVacancies,
		},
	})
}

// EnsureOrUpdateTeam membuat tim baru bagi mahasiswa yang belum memiliki tim di periode aktif,
// atau memperbarui nama dan skema PKM tim oleh ketua tim.
func (h StudentHandler) EnsureOrUpdateTeam(c *gin.Context) {
	userID := getUserIDFromContext(c)
	if userID == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "Akses tidak diizinkan"})
		return
	}

	var req struct {
		Name       string `json:"name"`
		SchemeCode string `json:"schemeCode"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Format data tim tidak valid"})
		return
	}

	period, err := h.currentPeriod()
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Periode PKM aktif tidak ditemukan"})
		return
	}

	var user models.User
	if err := h.DB.First(&user, "id = ?", userID).Error; err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "Pengguna tidak ditemukan"})
		return
	}

	team, found := h.findTeam(userID, period.ID)
	name := strings.TrimSpace(req.Name)
	schemeCode := strings.TrimSpace(req.SchemeCode)

	if !found {
		if name == "" {
			name = "Tim " + user.FullName
		}
		if schemeCode == "" {
			schemeCode = "PKM-KC"
		}
		team = models.Team{
			ID:         uuidV4(),
			PeriodID:   period.ID,
			LeaderID:   userID,
			Name:       name,
			SchemeCode: schemeCode,
			Status:     "draft",
		}
		if err := h.DB.Create(&team).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal membuat tim baru"})
			return
		}
		joined := time.Now()
		h.DB.Create(&models.TeamMember{
			TeamID:           team.ID,
			StudentID:        userID,
			MemberRole:       "leader",
			InvitationStatus: "accepted",
			JoinedAt:         &joined,
		})
		c.JSON(http.StatusCreated, gin.H{"message": "Tim PKM berhasil dibuat", "data": team})
		return
	}

	if team.LeaderID != userID {
		c.JSON(http.StatusForbidden, gin.H{"message": "Hanya ketua tim yang dapat mengubah identitas tim"})
		return
	}

	if name != "" {
		team.Name = name
	}
	if schemeCode != "" {
		team.SchemeCode = schemeCode
	}
	if err := h.DB.Save(&team).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal memperbarui data tim"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "Data tim berhasil diperbarui", "data": team})
}

// RemoveTeamMember mengizinkan ketua mengeluarkan anggota tim atau anggota keluar dari tim.
func (h StudentHandler) RemoveTeamMember(c *gin.Context) {
	userID := getUserIDFromContext(c)
	if userID == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "Akses tidak diizinkan"})
		return
	}
	targetStudentID := c.Param("studentId")

	period, err := h.currentPeriod()
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Periode PKM aktif tidak ditemukan"})
		return
	}

	team, found := h.findTeam(userID, period.ID)
	if !found {
		c.JSON(http.StatusNotFound, gin.H{"message": "Tim aktif tidak ditemukan"})
		return
	}

	if targetStudentID == team.LeaderID {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Ketua pengusul tidak dapat dikeluarkan dari timnya sendiri"})
		return
	}

	if team.LeaderID != userID && targetStudentID != userID {
		c.JSON(http.StatusForbidden, gin.H{"message": "Hanya ketua tim yang dapat mengeluarkan anggota lain"})
		return
	}

	res := h.DB.Where("team_id = ? AND student_id = ?", team.ID, targetStudentID).Delete(&models.TeamMember{})
	if res.Error != nil || res.RowsAffected == 0 {
		c.JSON(http.StatusNotFound, gin.H{"message": "Anggota tidak ditemukan di dalam tim"})
		return
	}

	if targetStudentID != userID {
		h.notify(targetStudentID, "team", "Status Keanggotaan Tim", fmt.Sprintf("Anda telah dikeluarkan dari keanggotaan %s.", team.Name), "#mahasiswa/tim")
		c.JSON(http.StatusOK, gin.H{"message": "Anggota berhasil dikeluarkan dari tim"})
		return
	}
	h.notify(team.LeaderID, "team", "Anggota Keluar Tim", fmt.Sprintf("Seorang anggota telah keluar dari %s.", team.Name), "#mahasiswa/tim")
	c.JSON(http.StatusOK, gin.H{"message": "Anda berhasil keluar dari tim"})
}

// CancelTeamInvitation membatalkan undangan keluar yang masih berstatus pending.
func (h StudentHandler) CancelTeamInvitation(c *gin.Context) {
	userID := getUserIDFromContext(c)
	if userID == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "Akses tidak diizinkan"})
		return
	}
	invID := c.Param("id")

	var inv models.TeamInvitation
	if err := h.DB.First(&inv, "id = ?", invID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"message": "Undangan tidak ditemukan"})
		return
	}

	var team models.Team
	h.DB.First(&team, "id = ?", inv.TeamID)
	if inv.SenderID != userID && team.LeaderID != userID {
		c.JSON(http.StatusForbidden, gin.H{"message": "Anda tidak berhak membatalkan undangan ini"})
		return
	}
	if inv.Status != "pending" {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Hanya undangan berstatus menunggu yang dapat dibatalkan"})
		return
	}

	now := time.Now()
	inv.Status = "cancelled"
	inv.RespondedAt = &now
	h.DB.Save(&inv)

	c.JSON(http.StatusOK, gin.H{"message": "Undangan berhasil dibatalkan"})
}

// ListVacancies mengembalikan semua lowongan rekrutmen tim PKM yang masih terbuka pada periode aktif.
func (h StudentHandler) ListVacancies(c *gin.Context) {
	userID := getUserIDFromContext(c)
	if userID == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "Akses tidak diizinkan"})
		return
	}

	period, err := h.currentPeriod()
	if err != nil {
		c.JSON(http.StatusOK, gin.H{"data": []gin.H{}})
		return
	}

	rows, err := h.DB.Raw(`
		SELECT tv.id, tv.team_id, tv.created_by, t.name as team_name, t.leader_id, u.full_name as leader_name,
		       u.email as leader_email, tv.scheme_code, tv.title, tv.role_name, tv.target_faculty,
		       tv.target_major, tv.skills, tv.slots, tv.description, tv.status, tv.created_at,
		       (SELECT COUNT(*) FROM team_members tm WHERE tm.team_id = tv.team_id AND tm.invitation_status NOT IN ('rejected', 'removed')) as member_count,
		       EXISTS(SELECT 1 FROM team_join_requests tjr WHERE tjr.vacancy_id = tv.id AND tjr.student_id = ? AND tjr.status IN ('pending', 'accepted')) as has_applied
		FROM team_vacancies tv
		JOIN teams t ON t.id = tv.team_id
		JOIN users u ON u.id = t.leader_id
		WHERE tv.status = 'open' AND t.period_id = ?
		ORDER BY tv.created_at DESC
	`, userID, period.ID).Rows()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal memuat daftar lowongan rekrutmen"})
		return
	}
	defer rows.Close()

	items := []gin.H{}
	for rows.Next() {
		var r struct {
			ID            string    `json:"id"`
			TeamID        string    `json:"teamId"`
			CreatedBy     string    `json:"createdBy"`
			TeamName      string    `json:"teamName"`
			LeaderID      string    `json:"leaderId"`
			LeaderName    string    `json:"leaderName"`
			LeaderEmail   string    `json:"leaderEmail"`
			SchemeCode    string    `json:"schemeCode"`
			Title         string    `json:"title"`
			RoleName      string    `json:"roleName"`
			TargetFaculty string    `json:"targetFaculty"`
			TargetMajor   string    `json:"targetMajor"`
			Skills        string    `json:"skills"`
			Slots         int       `json:"slots"`
			Description   string    `json:"description"`
			Status        string    `json:"status"`
			CreatedAt     time.Time `json:"createdAt"`
			MemberCount   int64     `json:"memberCount"`
			HasApplied    bool      `json:"hasApplied"`
		}
		if h.DB.ScanRows(rows, &r) == nil {
			items = append(items, gin.H{
				"id":            r.ID,
				"teamId":        r.TeamID,
				"teamName":      r.TeamName,
				"leaderId":      r.LeaderID,
				"leaderName":    r.LeaderName,
				"leaderEmail":   r.LeaderEmail,
				"scheme":        orDefault(r.SchemeCode, "PKM-KC"),
				"title":         r.Title,
				"roleName":      r.RoleName,
				"targetFaculty": orDefault(r.TargetFaculty, "Semua Fakultas"),
				"targetMajor":   orDefault(r.TargetMajor, "Semua Program Studi Terkait"),
				"skills":        parseSkills(r.Skills),
				"slots":         r.Slots,
				"description":   r.Description,
				"status":        r.Status,
				"memberCount":   r.MemberCount,
				"hasApplied":    r.HasApplied,
				"isOwnVacancy":  r.LeaderID == userID || r.CreatedBy == userID,
				"createdAt":     r.CreatedAt,
			})
		}
	}

	c.JSON(http.StatusOK, gin.H{"data": items})
}

// CreateVacancy mempublikasikan lowongan rekrutmen anggota baru ke PostgreSQL untuk tim mahasiswa.
func (h StudentHandler) CreateVacancy(c *gin.Context) {
	userID := getUserIDFromContext(c)
	if userID == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "Akses tidak diizinkan"})
		return
	}

	var req struct {
		RoleName      string `json:"roleName" binding:"required"`
		Scheme        string `json:"scheme"`
		TargetFaculty string `json:"targetFaculty"`
		TargetMajor   string `json:"targetMajor"`
		Skills        string `json:"skills"`
		Slots         int    `json:"slots"`
		Description   string `json:"description" binding:"required"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Peran yang dicari dan deskripsi pekerjaan wajib diisi"})
		return
	}

	period, err := h.currentPeriod()
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Periode PKM aktif tidak ditemukan"})
		return
	}

	var user models.User
	if err := h.DB.First(&user, "id = ?", userID).Error; err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "Pengguna tidak ditemukan"})
		return
	}

	team, err := h.ensureTeam(userID, period.ID, user.FullName)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal menyiapkan tim pengusul"})
		return
	}
	if team.LeaderID != userID {
		c.JSON(http.StatusForbidden, gin.H{"message": "Hanya ketua tim yang dapat membuka lowongan rekrutmen tim"})
		return
	}

	var memberCount int64
	h.DB.Model(&models.TeamMember{}).Where("team_id = ? AND invitation_status = 'accepted'", team.ID).Count(&memberCount)
	if memberCount >= 5 {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Jumlah anggota tim Anda sudah mencapai batas maksimal 5 mahasiswa"})
		return
	}

	slots := req.Slots
	if slots < 1 {
		slots = 1
	} else if slots > 4 {
		slots = 4
	}
	scheme := strings.TrimSpace(req.Scheme)
	if scheme == "" {
		scheme = orDefault(team.SchemeCode, "PKM-KC")
	}

	vac := models.TeamVacancy{
		ID:            uuidV4(),
		TeamID:        team.ID,
		CreatedBy:     userID,
		SchemeCode:    scheme,
		Title:         fmt.Sprintf("%s · Rekrutmen Terbuka", team.Name),
		RoleName:      strings.TrimSpace(req.RoleName),
		TargetFaculty: orDefault(strings.TrimSpace(req.TargetFaculty), "Semua Fakultas"),
		TargetMajor:   orDefault(strings.TrimSpace(req.TargetMajor), "Semua Program Studi Terkait"),
		Skills:        strings.TrimSpace(req.Skills),
		Slots:         slots,
		Description:   strings.TrimSpace(req.Description),
		Status:        "open",
		CreatedAt:     time.Now(),
	}

	if err := h.DB.Create(&vac).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal mempublikasikan lowongan ke database"})
		return
	}

	c.JSON(http.StatusCreated, gin.H{
		"message": "Lowongan rekrutmen tim berhasil dipublikasikan!",
		"data": gin.H{
			"id":            vac.ID,
			"teamId":        vac.TeamID,
			"teamName":      team.Name,
			"leaderId":      team.LeaderID,
			"leaderName":    user.FullName,
			"leaderEmail":   user.Email,
			"scheme":        vac.SchemeCode,
			"title":         vac.Title,
			"roleName":      vac.RoleName,
			"targetFaculty": vac.TargetFaculty,
			"targetMajor":   vac.TargetMajor,
			"skills":        parseSkills(vac.Skills),
			"slots":         vac.Slots,
			"description":   vac.Description,
			"status":        vac.Status,
			"isOwnVacancy":  true,
			"hasApplied":    false,
			"createdAt":     vac.CreatedAt,
		},
	})
}

// DeleteVacancy menutup lowongan rekrutmen milik tim sendiri.
func (h StudentHandler) DeleteVacancy(c *gin.Context) {
	userID := getUserIDFromContext(c)
	if userID == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "Akses tidak diizinkan"})
		return
	}
	vacID := c.Param("id")

	var vac models.TeamVacancy
	if err := h.DB.First(&vac, "id = ?", vacID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"message": "Lowongan tidak ditemukan"})
		return
	}

	var team models.Team
	h.DB.First(&team, "id = ?", vac.TeamID)
	if vac.CreatedBy != userID && team.LeaderID != userID {
		c.JSON(http.StatusForbidden, gin.H{"message": "Anda tidak berhak menutup lowongan tim lain"})
		return
	}

	vac.Status = "closed"
	if err := h.DB.Save(&vac).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal menutup lowongan"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "Lowongan berhasil ditutup."})
}

// ApplyToVacancy menyimpan lamaran mahasiswa ke tabel team_join_requests dan memberi notifikasi ke ketua tim.
func (h StudentHandler) ApplyToVacancy(c *gin.Context) {
	userID := getUserIDFromContext(c)
	if userID == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "Akses tidak diizinkan"})
		return
	}
	vacID := c.Param("id")

	var reqBody struct {
		Message string `json:"message"`
	}
	_ = c.ShouldBindJSON(&reqBody)

	var vac models.TeamVacancy
	if err := h.DB.First(&vac, "id = ? AND status = 'open'", vacID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"message": "Lowongan tidak ditemukan atau sudah ditutup"})
		return
	}

	var team models.Team
	if err := h.DB.First(&team, "id = ?", vac.TeamID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"message": "Tim pemilik lowongan tidak ditemukan"})
		return
	}

	if team.LeaderID == userID {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Anda tidak dapat melamar ke lowongan tim sendiri"})
		return
	}

	var alreadyMember models.TeamMember
	if h.DB.Where("team_id = ? AND student_id = ? AND invitation_status = 'accepted'", team.ID, userID).First(&alreadyMember).Error == nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Anda sudah menjadi anggota tim ini"})
		return
	}

	var memberCount int64
	h.DB.Model(&models.TeamMember{}).Where("team_id = ? AND invitation_status = 'accepted'", team.ID).Count(&memberCount)
	if memberCount >= 5 {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Kuota tim ini sudah penuh (5/5 mahasiswa)"})
		return
	}

	if conflictMsg, _ := h.checkStudentAvailableForTeam(userID, team.PeriodID, team.ID); conflictMsg != "" {
		c.JSON(http.StatusConflict, gin.H{"message": conflictMsg})
		return
	}

	var existingReq models.TeamJoinRequest
	if h.DB.Where("team_id = ? AND student_id = ? AND status = 'pending'", team.ID, userID).First(&existingReq).Error == nil {
		c.JSON(http.StatusOK, gin.H{"message": "Permintaan bergabung ke tim ini sudah dikirim dan sedang menunggu persetujuan ketua tim"})
		return
	}

	var student models.User
	h.DB.First(&student, "id = ?", userID)
	var sp models.StudentProfile
	h.DB.Where("user_id = ?", userID).First(&sp)

	msg := strings.TrimSpace(reqBody.Message)
	if msg == "" {
		msg = fmt.Sprintf("Halo Ketua %s, saya %s (%s) tertarik melamar posisi \"%s\" dan siap berkolaborasi bersama tim.",
			team.Name, student.FullName, orDefault(sp.StudyProgram, "Universitas Lampung"), vac.RoleName)
	}

	joinReq := models.TeamJoinRequest{
		ID:          uuidV4(),
		VacancyID:   &vac.ID,
		TeamID:      team.ID,
		StudentID:   userID,
		AppliedRole: vac.RoleName,
		Message:     msg,
		Status:      "pending",
		CreatedAt:   time.Now(),
	}

	if err := h.DB.Create(&joinReq).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal mengirimkan lamaran ke database"})
		return
	}

	h.notify(
		team.LeaderID,
		"team_join_request",
		"Permintaan Bergabung Tim Baru",
		fmt.Sprintf("%s mengajukan diri bergabung ke %s untuk posisi %s.", student.FullName, team.Name, vac.RoleName),
		"#mahasiswa/tim",
	)

	c.JSON(http.StatusCreated, gin.H{
		"message": fmt.Sprintf("Permintaan bergabung ke tim \"%s\" untuk posisi \"%s\" berhasil diajukan!", team.Name, vac.RoleName),
		"data":    joinReq,
	})
}

// RespondJoinRequest menerima atau menolak permintaan mahasiswa yang melamar masuk tim melalui bursa lowongan.
func (h StudentHandler) RespondJoinRequest(c *gin.Context) {
	userID := getUserIDFromContext(c)
	if userID == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "Akses tidak diizinkan"})
		return
	}
	reqID := c.Param("id")

	var body struct {
		Action string `json:"action" binding:"required"`
	}
	if err := c.ShouldBindJSON(&body); err != nil || (body.Action != "accept" && body.Action != "reject") {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Aksi tidak valid (harus 'accept' atau 'reject')"})
		return
	}

	var joinReq models.TeamJoinRequest
	if err := h.DB.First(&joinReq, "id = ?", reqID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"message": "Permintaan bergabung tidak ditemukan"})
		return
	}

	var team models.Team
	if err := h.DB.First(&team, "id = ?", joinReq.TeamID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"message": "Tim tidak ditemukan"})
		return
	}
	if team.LeaderID != userID {
		c.JSON(http.StatusForbidden, gin.H{"message": "Hanya ketua tim yang dapat meninjau permintaan masuk"})
		return
	}
	if joinReq.Status != "pending" {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Permintaan ini sudah pernah ditanggapi sebelumnya"})
		return
	}

	var applicant models.User
	h.DB.First(&applicant, "id = ?", joinReq.StudentID)
	now := time.Now()

	if body.Action == "accept" {
		var memberCount int64
		h.DB.Model(&models.TeamMember{}).Where("team_id = ? AND invitation_status = 'accepted'", team.ID).Count(&memberCount)
		if memberCount >= 5 {
			c.JSON(http.StatusBadRequest, gin.H{"message": "Batas maksimal anggota tim (5 orang) telah tercapai sesuai pedoman Belmawa"})
			return
		}

		conflictMsg, emptyOwnTeamIDs := h.checkStudentAvailableForTeam(joinReq.StudentID, team.PeriodID, team.ID)
		if conflictMsg != "" {
			c.JSON(http.StatusConflict, gin.H{"message": conflictMsg})
			return
		}

		txErr := h.DB.Transaction(func(tx *gorm.DB) error {
			for _, emptyID := range emptyOwnTeamIDs {
				if err := tx.Delete(&models.Team{}, "id = ?", emptyID).Error; err != nil {
					return err
				}
			}

			joinReq.Status = "accepted"
			joinReq.RespondedAt = &now
			if err := tx.Save(&joinReq).Error; err != nil {
				return err
			}

			var existing models.TeamMember
			if tx.Where("team_id = ? AND student_id = ?", team.ID, joinReq.StudentID).First(&existing).Error == gorm.ErrRecordNotFound {
				if err := tx.Create(&models.TeamMember{
					TeamID:           team.ID,
					StudentID:        joinReq.StudentID,
					MemberRole:       "member",
					InvitationStatus: "accepted",
					JoinedAt:         &now,
				}).Error; err != nil {
					return err
				}
			} else {
				tx.Model(&models.TeamMember{}).
					Where("team_id = ? AND student_id = ?", team.ID, joinReq.StudentID).
					Updates(map[string]interface{}{"invitation_status": "accepted", "joined_at": &now})
			}

			// Batalkan otomatis undangan pending lain atau request lain ke tim ini untuk mahasiswa tersebut
			tx.Model(&models.TeamInvitation{}).
				Where("team_id = ? AND recipient_id = ? AND status = 'pending'", team.ID, joinReq.StudentID).
				Updates(map[string]interface{}{"status": "accepted", "responded_at": &now})

			return nil
		})
		if txErr != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal menyimpan anggota baru ke database"})
			return
		}

		h.notify(
			joinReq.StudentID,
			"team",
			"Lamaran Tim Diterima!",
			fmt.Sprintf("Selamat! Anda resmi diterima bergabung ke dalam %s untuk posisi %s.", team.Name, joinReq.AppliedRole),
			"#mahasiswa/tim",
		)

		c.JSON(http.StatusOK, gin.H{
			"message": fmt.Sprintf("Selamat! %s berhasil diterima sebagai anggota baru tim Anda!", applicant.FullName),
		})
		return
	}

	joinReq.Status = "rejected"
	joinReq.RespondedAt = &now
	h.DB.Save(&joinReq)

	h.notify(
		joinReq.StudentID,
		"team",
		"Permintaan Bergabung Ditolak",
		fmt.Sprintf("Permintaan bergabung Anda ke %s belum dapat diterima saat ini.", team.Name),
		"#mahasiswa/lowongan",
	)

	c.JSON(http.StatusOK, gin.H{
		"message": fmt.Sprintf("Permintaan bergabung dari %s telah ditolak.", applicant.FullName),
	})
}

// RequestSupervisor mengirimkan permohonan bimbingan resmi kepada dosen pembimbing di database.
func (h StudentHandler) RequestSupervisor(c *gin.Context) {
	userID := getUserIDFromContext(c)
	if userID == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "Akses tidak diizinkan"})
		return
	}

	var req struct {
		LecturerID string `json:"lecturerId" binding:"required"`
		Message    string `json:"message"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": "ID dosen pembimbing wajib dipilih"})
		return
	}

	var lecturer models.User
	if err := h.DB.First(&lecturer, "id = ?", req.LecturerID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"message": "Dosen pembimbing tidak ditemukan"})
		return
	}

	period, err := h.currentPeriod()
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Periode PKM aktif tidak ditemukan"})
		return
	}

	team, found := h.findTeam(userID, period.ID)
	if !found {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Buat atau simpan draft proposal terlebih dahulu di menu Ajukan Proposal sebelum mengundang dosen pembimbing."})
		return
	}

	var proposal models.Proposal
	if err := h.DB.Where("team_id = ?", team.ID).Order("updated_at DESC, created_at DESC").First(&proposal).Error; err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Tim Anda belum memiliki draft usulan proposal. Isi dan simpan draft di menu Ajukan Proposal terlebih dahulu agar dosen pembimbing dapat ditautkan."})
		return
	}

	var existingSup models.ProposalSupervisor
	if h.DB.Where("proposal_id = ? AND lecturer_id = ?", proposal.ID, lecturer.ID).First(&existingSup).Error == nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": fmt.Sprintf("%s sudah terdaftar sebagai pembimbing proposal tim Anda", lecturer.FullName)})
		return
	}

	var existingReq models.SupervisorRequest
	if h.DB.Where("proposal_id = ? AND lecturer_id = ? AND status = 'pending'", proposal.ID, lecturer.ID).First(&existingReq).Error == nil {
		c.JSON(http.StatusOK, gin.H{"message": fmt.Sprintf("Permohonan bimbingan kepada %s sudah terkirim dan sedang menunggu tanggapan.", lecturer.FullName)})
		return
	}

	var student models.User
	h.DB.First(&student, "id = ?", userID)
	msg := strings.TrimSpace(req.Message)
	if msg == "" {
		msg = fmt.Sprintf("Selamat siang Bapak/Ibu %s, kami dari %s (%s) mengajukan permohonan kesediaan Bapak/Ibu menjadi dosen pembimbing usulan \"%s\".",
			lecturer.FullName, team.Name, student.FullName, proposal.Title)
	}

	supReq := models.SupervisorRequest{
		ID:             uuidV4(),
		ProposalID:     proposal.ID,
		LecturerID:     lecturer.ID,
		RequestedBy:    &userID,
		RequestMessage: msg,
		Status:         "pending",
		CreatedAt:      time.Now(),
	}
	if err := h.DB.Create(&supReq).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal menyimpan permohonan bimbingan ke database"})
		return
	}

	h.notify(
		lecturer.ID,
		"supervisor_request",
		"Permohonan Bimbingan PKM Baru",
		fmt.Sprintf("%s dari %s mengajukan permohonan bimbingan untuk proposal \"%s\".", student.FullName, team.Name, proposal.Title),
		"#dosen",
	)

	c.JSON(http.StatusCreated, gin.H{
		"message": fmt.Sprintf("Permohonan bimbingan resmi berhasil dikirimkan kepada %s!", lecturer.FullName),
		"data":    supReq,
	})
}
