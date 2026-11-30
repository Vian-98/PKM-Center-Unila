package models

import "time"

// ---------- TIM PKM ----------

type Team struct {
	ID         string    `json:"id" gorm:"type:uuid;primaryKey;default:gen_random_uuid()"`
	PeriodID   string    `json:"periodId" gorm:"column:period_id;type:uuid;not null"`
	LeaderID   string    `json:"leaderId" gorm:"column:leader_id;type:uuid;not null"`
	Name       string    `json:"name" gorm:"not null"`
	SchemeCode string    `json:"schemeCode" gorm:"column:scheme_code;default:PKM-KC"`
	Status     string    `json:"status" gorm:"default:draft"`
	CreatedAt  time.Time `json:"createdAt"`
}

func (Team) TableName() string { return "teams" }

type TeamMember struct {
	TeamID           string     `json:"teamId" gorm:"column:team_id;type:uuid;primaryKey"`
	StudentID        string     `json:"studentId" gorm:"column:student_id;type:uuid;primaryKey"`
	MemberRole       string     `json:"memberRole" gorm:"column:member_role;default:member"`
	InvitationStatus string     `json:"invitationStatus" gorm:"column:invitation_status;default:pending"`
	JoinedAt         *time.Time `json:"joinedAt" gorm:"column:joined_at"`
}

func (TeamMember) TableName() string { return "team_members" }

type TeamInvitation struct {
	ID          string     `json:"id" gorm:"type:uuid;primaryKey;default:gen_random_uuid()"`
	TeamID      string     `json:"teamId" gorm:"column:team_id;type:uuid;not null"`
	SenderID    string     `json:"senderId" gorm:"column:sender_id;type:uuid;not null"`
	RecipientID string     `json:"recipientId" gorm:"column:recipient_id;type:uuid;not null"`
	RoleOffered string     `json:"roleOffered" gorm:"column:role_offered"`
	Message     string     `json:"message"`
	Status      string     `json:"status" gorm:"default:pending"`
	RespondedAt *time.Time `json:"respondedAt" gorm:"column:responded_at"`
	CreatedAt   time.Time  `json:"createdAt"`
}

func (TeamInvitation) TableName() string { return "team_invitations" }

type TeamVacancy struct {
	ID            string    `json:"id" gorm:"type:uuid;primaryKey;default:gen_random_uuid()"`
	TeamID        string    `json:"teamId" gorm:"column:team_id;type:uuid;not null"`
	CreatedBy     string    `json:"createdBy" gorm:"column:created_by;type:uuid;not null"`
	SchemeCode    string    `json:"schemeCode" gorm:"column:scheme_code;default:PKM-KC"`
	Title         string    `json:"title" gorm:"not null"`
	RoleName      string    `json:"roleName" gorm:"column:role_name;not null"`
	TargetFaculty string    `json:"targetFaculty" gorm:"column:target_faculty"`
	TargetMajor   string    `json:"targetMajor" gorm:"column:target_major"`
	Skills        string    `json:"skills"`
	Slots         int       `json:"slots" gorm:"default:1"`
	Description   string    `json:"description" gorm:"not null"`
	Status        string    `json:"status" gorm:"default:open"`
	CreatedAt     time.Time `json:"createdAt"`
}

func (TeamVacancy) TableName() string { return "team_vacancies" }

type TeamJoinRequest struct {
	ID          string     `json:"id" gorm:"type:uuid;primaryKey;default:gen_random_uuid()"`
	VacancyID   *string    `json:"vacancyId" gorm:"column:vacancy_id;type:uuid"`
	TeamID      string     `json:"teamId" gorm:"column:team_id;type:uuid;not null"`
	StudentID   string     `json:"studentId" gorm:"column:student_id;type:uuid;not null"`
	AppliedRole string     `json:"appliedRole" gorm:"column:applied_role;not null"`
	Message     string     `json:"message"`
	Status      string     `json:"status" gorm:"default:pending"`
	RespondedAt *time.Time `json:"respondedAt" gorm:"column:responded_at"`
	CreatedAt   time.Time  `json:"createdAt"`
}

func (TeamJoinRequest) TableName() string { return "team_join_requests" }
