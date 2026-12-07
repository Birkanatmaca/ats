-- Öğretmenin haftalık ders saati kapasitesi. Ders programı oluşturucu bu değeri kapasite
-- olarak kullanır; önceden yalnızca arayüzde tutuluyor ve kaydedilmiyordu.
ALTER TABLE teachers
  ADD COLUMN IF NOT EXISTS weekly_lesson_hours INTEGER NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'teachers_weekly_lesson_hours_check') THEN
    ALTER TABLE teachers
      ADD CONSTRAINT teachers_weekly_lesson_hours_check CHECK (weekly_lesson_hours BETWEEN 0 AND 60);
  END IF;
END $$;

-- Mevcut öğretmenlerin kapasitesi yayındaki programdaki ders sayısından başlatılır.
UPDATE teachers t
SET weekly_lesson_hours = LEAST(60, sub.lesson_count)
FROM (
  SELECT sl.teacher_id, count(*)::int AS lesson_count
  FROM schedule_lessons sl
  JOIN schedules s ON s.id = sl.schedule_id AND s.status = 'published'
  GROUP BY sl.teacher_id
) sub
WHERE sub.teacher_id = t.id AND t.weekly_lesson_hours = 0;
