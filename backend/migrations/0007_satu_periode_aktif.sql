-- 0007_satu_periode_aktif.sql
-- Hanya satu periode PKM yang boleh berstatus "open" (aktif) dalam satu waktu.
--   1. Bila sudah ada lebih dari satu periode open, sisakan yang terbaru dan tutup sisanya.
--   2. Indeks unik parsial mencegah dua periode open di tingkat database.

UPDATE pkm_periods SET status = 'closed'
WHERE status = 'open'
  AND id <> (SELECT id FROM pkm_periods WHERE status = 'open' ORDER BY year DESC, created_at DESC LIMIT 1);

CREATE UNIQUE INDEX IF NOT EXISTS uq_pkm_periods_satu_open ON pkm_periods (status) WHERE status = 'open';
