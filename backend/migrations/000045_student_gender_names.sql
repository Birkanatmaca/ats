-- Öğrenci cinsiyeti ve ad/soyad ayrı tutulur. Önceden cinsiyet hiç kaydedilmiyordu; ad/soyad
-- ise yalnızca full_name içinde tutulup okurken son boşluktan bölündüğü için birden çok
-- kelimeli soyadlar (ör. "Çelik Öztürk") bozuluyordu. full_name geriye uyumluluk için kalır.
ALTER TABLE students ADD COLUMN IF NOT EXISTS gender TEXT;
ALTER TABLE students ADD COLUMN IF NOT EXISTS first_name TEXT;
ALTER TABLE students ADD COLUMN IF NOT EXISTS last_name TEXT;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'students_gender_check') THEN
    ALTER TABLE students
      ADD CONSTRAINT students_gender_check CHECK (gender IS NULL OR gender IN ('female', 'male'));
  END IF;
END $$;
