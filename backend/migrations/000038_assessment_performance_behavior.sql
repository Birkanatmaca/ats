-- Not girişi: performans ödevi ve sınıf içi davranış notu türleri.

ALTER TABLE academic_assessments
    DROP CONSTRAINT IF EXISTS academic_assessments_assessment_type_check;

ALTER TABLE academic_assessments
    ADD CONSTRAINT academic_assessments_assessment_type_check
    CHECK (assessment_type IN ('exam', 'quiz', 'homework', 'project', 'performance', 'behavior'));
