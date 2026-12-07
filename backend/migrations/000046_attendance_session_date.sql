-- Yoklama oturumu ders + gün içindir. Önceden yalnızca derse bağlıydı; haftalık tekrar eden bir
-- dersin ikinci haftasında öğretmen geçen haftanın kapanmış oturumunu görüyor, yeni yoklama alamıyordu.
ALTER TABLE attendance_sessions
  ADD COLUMN IF NOT EXISTS session_date DATE;

UPDATE attendance_sessions
SET session_date = (started_at AT TIME ZONE 'Europe/Istanbul')::date
WHERE session_date IS NULL;

ALTER TABLE attendance_sessions
  ALTER COLUMN session_date SET NOT NULL;

ALTER TABLE attendance_sessions
  DROP CONSTRAINT IF EXISTS attendance_sessions_tenant_id_schedule_lesson_id_key;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'attendance_sessions_lesson_day_key') THEN
    ALTER TABLE attendance_sessions
      ADD CONSTRAINT attendance_sessions_lesson_day_key UNIQUE (tenant_id, schedule_lesson_id, session_date);
  END IF;
END $$;
