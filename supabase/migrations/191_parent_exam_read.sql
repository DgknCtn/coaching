-- ============================================================
-- 191 — Veli, çocuğunun okul sınavı sonucunu okur (Müfredat Mantığı:
--       "Değerlendirmeyi öğretmen ve veli yapar"; 08.12.2026)
--
-- 174'te okul sınavı yalnız öğretmendeydi. Veli artık bağlı olduğu
-- öğrencinin sınavını, soru dökümünü ve sınav temalarını OKUR (yazamaz).
-- Ekli dosya (exam-files deposu) veliye AÇILMAZ; depo politikası aynı.
--
-- Sonuç tablosunun öbür girdileri (kitap, bölüm, sayfa, ödev, onay,
-- atama, müfredat bağları) veliye zaten açık: 092 politikaları
-- is_parent_of_student ile, 187/190 bağları bölüm/kitap görünürlüğüyle.
--
-- GERİ ALMA: DROP POLICY student_exams_parent_read, …_questions_parent_read,
--            …_themes_parent_read.
-- ============================================================

DROP POLICY IF EXISTS student_exams_parent_read ON public.student_exams;
CREATE POLICY student_exams_parent_read ON public.student_exams
  FOR SELECT TO authenticated
  USING ((SELECT public.is_parent_of_student(student_id)));

DROP POLICY IF EXISTS student_exam_questions_parent_read ON public.student_exam_questions;
CREATE POLICY student_exam_questions_parent_read ON public.student_exam_questions
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.student_exams e
    WHERE e.id = exam_id AND public.is_parent_of_student(e.student_id)
  ));

DROP POLICY IF EXISTS student_exam_themes_parent_read ON public.student_exam_themes;
CREATE POLICY student_exam_themes_parent_read ON public.student_exam_themes
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.student_exams e
    WHERE e.id = exam_id AND public.is_parent_of_student(e.student_id)
  ));

DO $dogrulama$
BEGIN
  IF (SELECT count(*) FROM pg_policies
      WHERE policyname IN ('student_exams_parent_read', 'student_exam_questions_parent_read', 'student_exam_themes_parent_read')) <> 3 THEN
    RAISE EXCEPTION '191 DOĞRULAMA: veli okuma politikaları eksik.';
  END IF;
  IF (SELECT cmd FROM pg_policies WHERE policyname = 'student_exams_parent_read') <> 'SELECT' THEN
    RAISE EXCEPTION '191 DOĞRULAMA: veli politikası yalnız okuma olmalı.';
  END IF;
  RAISE NOTICE '191: veli okul sınavı sonucunu okuyabilir.';
END;
$dogrulama$;
