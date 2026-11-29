-- Jadwal tahapan timeline disimpan per periode: [{"stage": "...", "start": "2027-02-01", "end": "2027-02-15"}].
-- Saat periode dibuka, tanggal ini disalin ke tabel timelines untuk tahun periode tersebut.
ALTER TABLE pkm_periods ADD COLUMN IF NOT EXISTS stage_dates JSONB NOT NULL DEFAULT '[]'::jsonb;
