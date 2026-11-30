-- ============================================================================
-- 0009_team_management_real_db.sql
-- Melengkapi tabel & kolom Manajemen Tim, Undangan, Bursa Lowongan, dan
-- Permintaan Bergabung Tim agar 100% tersimpan dan diproses di PostgreSQL.
-- Bersifat idempoten dan aman dijalankan ulang saat startup.
-- ============================================================================

ALTER TABLE teams
    ADD COLUMN IF NOT EXISTS scheme_code VARCHAR(30) DEFAULT 'PKM-KC';

ALTER TABLE team_invitations
    ADD COLUMN IF NOT EXISTS role_offered VARCHAR(150);

CREATE TABLE IF NOT EXISTS team_vacancies (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    team_id        UUID NOT NULL REFERENCES teams (id) ON DELETE CASCADE,
    created_by     UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    scheme_code    VARCHAR(30) NOT NULL DEFAULT 'PKM-KC',
    title          VARCHAR(255) NOT NULL,
    role_name      VARCHAR(150) NOT NULL,
    target_faculty VARCHAR(150) NOT NULL DEFAULT 'Semua Fakultas',
    target_major   VARCHAR(150) NOT NULL DEFAULT 'Semua Program Studi Terkait',
    skills         TEXT NOT NULL DEFAULT '',
    slots          INT NOT NULL DEFAULT 1 CHECK (slots >= 1 AND slots <= 4),
    description    TEXT NOT NULL,
    status         VARCHAR(30) NOT NULL DEFAULT 'open'
        CHECK (status IN ('open', 'closed')),
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_team_vacancies_team_id ON team_vacancies (team_id);
CREATE INDEX IF NOT EXISTS idx_team_vacancies_status ON team_vacancies (status);

CREATE TABLE IF NOT EXISTS team_join_requests (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vacancy_id   UUID REFERENCES team_vacancies (id) ON DELETE SET NULL,
    team_id      UUID NOT NULL REFERENCES teams (id) ON DELETE CASCADE,
    student_id   UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    applied_role VARCHAR(150) NOT NULL,
    message      TEXT,
    status       VARCHAR(30) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'accepted', 'rejected', 'cancelled')),
    responded_at TIMESTAMPTZ,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_team_join_requests_team_id ON team_join_requests (team_id);
CREATE INDEX IF NOT EXISTS idx_team_join_requests_student_id ON team_join_requests (student_id);
