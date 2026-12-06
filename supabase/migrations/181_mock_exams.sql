-- ============================================================
-- 181 — Deneme sınavı karnesi (İnceleme raporu §5.1-1, PRD 10.11;
--       S4-1, 06.12.2026)
--
-- TYT / AYT / LGS denemesi: ders bazında doğru / yanlış / boş, net ve
-- hedef net. Okul sınavından (174, tek ders + kapsam + soru dökümü) AYRI
-- tablolar: deneme çok derslidir ve müfredat kapsamı yoktur; 174'ü
-- genişletmek scope_id zorunluluğunu ve onun bekçilerini bozardı.
--
-- NET TEK KURALDA: TYT/AYT'de 4 yanlış 1 doğruyu, LGS'de 3 yanlış 1
-- doğruyu götürür. Net üretilmiş kolon; uygulama hesaplayıp yazamaz.
-- TS karşılığı packages/shared/src/mock-exams.ts (eşitlik testi var).
--
-- DERS LİSTESİ ve SORU SAYILARI mock_subject_questions() içinde; CHECK
-- hem dersin o sınav türüne ait olduğunu hem D+Y+B'nin soru sayısını
-- aşmadığını denetler. TS'teki MOCK_SUBJECTS ile eşitlik testi var.
--
-- ERİŞİM: sahip ve öğretmen tam; veli YALNIZ OKUR (karne özeti veli
-- ekranında). Öğrenci şimdilik görmez.
--
-- GERİ ALMA: DROP TABLE public.student_mock_exam_subjects,
--            public.student_mock_exams; DROP FUNCTION mock_subject_questions.
-- ============================================================

CREATE OR REPLACE FUNCTION public.mock_subject_questions(p_exam_type TEXT, p_subject TEXT)
RETURNS INTEGER
LANGUAGE sql
IMMUTABLE
SET search_path = public, pg_temp
AS $fn$
  SELECT CASE p_exam_type
    WHEN 'TYT' THEN CASE p_subject
      WHEN 'turkce' THEN 40 WHEN 'sosyal' THEN 20 WHEN 'matematik' THEN 40 WHEN 'fen' THEN 20 END
    WHEN 'AYT' THEN CASE p_subject
      WHEN 'matematik' THEN 40 WHEN 'fizik' THEN 14 WHEN 'kimya' THEN 13 WHEN 'biyoloji' THEN 13
      WHEN 'edebiyat' THEN 24 WHEN 'tarih1' THEN 10 WHEN 'cografya1' THEN 6 WHEN 'tarih2' THEN 11
      WHEN 'cografya2' THEN 11 WHEN 'felsefe' THEN 12 WHEN 'din' THEN 6 END
    WHEN 'LGS' THEN CASE p_subject
      WHEN 'turkce' THEN 20 WHEN 'matematik' THEN 20 WHEN 'fen' THEN 20 WHEN 'inkilap' THEN 10
      WHEN 'din' THEN 10 WHEN 'ingilizce' THEN 10 END
  END;
$fn$;
REVOKE ALL ON FUNCTION public.mock_subject_questions(TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mock_subject_questions(TEXT, TEXT) TO authenticated, service_role;


CREATE TABLE IF NOT EXISTS public.student_mock_exams (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id           UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  student_id             UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  exam_type              TEXT NOT NULL,
  name                   TEXT NOT NULL,
  exam_date              DATE NOT NULL,
  -- Sınav anındaki hedef: hedef değişirse eski denemenin çizgisi oynamaz.
  target_net             NUMERIC(6,2),
  created_by_profile_id  UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- Ders satırlarının exam_type'ı ile birlikte referans verebilmesi için.
  UNIQUE (id, exam_type)
);

ALTER TABLE public.student_mock_exams DROP CONSTRAINT IF EXISTS student_mock_exams_type_check;
ALTER TABLE public.student_mock_exams ADD CONSTRAINT student_mock_exams_type_check
  CHECK (exam_type IN ('TYT', 'AYT', 'LGS'));
ALTER TABLE public.student_mock_exams DROP CONSTRAINT IF EXISTS student_mock_exams_name_check;
ALTER TABLE public.student_mock_exams ADD CONSTRAINT student_mock_exams_name_check
  CHECK (char_length(btrim(name)) BETWEEN 1 AND 120);
ALTER TABLE public.student_mock_exams DROP CONSTRAINT IF EXISTS student_mock_exams_target_check;
ALTER TABLE public.student_mock_exams ADD CONSTRAINT student_mock_exams_target_check
  CHECK (target_net IS NULL OR (target_net >= 0 AND target_net <= 160));

CREATE UNIQUE INDEX IF NOT EXISTS uniq_student_mock_exam
  ON public.student_mock_exams (student_id, exam_type, exam_date, lower(btrim(name)));
CREATE INDEX IF NOT EXISTS idx_student_mock_exams_student_date
  ON public.student_mock_exams (student_id, exam_date DESC);

DROP TRIGGER IF EXISTS handle_updated_at ON public.student_mock_exams;
CREATE TRIGGER handle_updated_at
  BEFORE UPDATE ON public.student_mock_exams
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();


CREATE TABLE IF NOT EXISTS public.student_mock_exam_subjects (
  mock_exam_id  UUID NOT NULL,
  exam_type     TEXT NOT NULL,
  workspace_id  UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  subject       TEXT NOT NULL,
  correct       SMALLINT NOT NULL DEFAULT 0,
  wrong         SMALLINT NOT NULL DEFAULT 0,
  blank         SMALLINT NOT NULL DEFAULT 0,
  net           NUMERIC(6,2) GENERATED ALWAYS AS (
                  ROUND(correct - wrong::NUMERIC / CASE WHEN exam_type = 'LGS' THEN 3 ELSE 4 END, 2)
                ) STORED,
  PRIMARY KEY (mock_exam_id, subject),
  FOREIGN KEY (mock_exam_id, exam_type)
    REFERENCES public.student_mock_exams (id, exam_type) ON DELETE CASCADE
);

ALTER TABLE public.student_mock_exam_subjects DROP CONSTRAINT IF EXISTS student_mock_exam_subjects_values_check;
ALTER TABLE public.student_mock_exam_subjects ADD CONSTRAINT student_mock_exam_subjects_values_check
  CHECK (
    correct >= 0 AND wrong >= 0 AND blank >= 0
    AND public.mock_subject_questions(exam_type, subject) IS NOT NULL
    AND correct + wrong + blank <= public.mock_subject_questions(exam_type, subject)
  );


-- ------------------------------------------------------------
-- RLS: sahip ve öğretmen tam; veli yalnız okur
-- ------------------------------------------------------------
ALTER TABLE public.student_mock_exams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_mock_exam_subjects ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.student_mock_exams, public.student_mock_exam_subjects FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_mock_exams, public.student_mock_exam_subjects TO authenticated;

DROP POLICY IF EXISTS student_mock_exams_teacher ON public.student_mock_exams;
CREATE POLICY student_mock_exams_teacher ON public.student_mock_exams
  FOR ALL TO authenticated
  USING ((SELECT public.has_workspace_role(workspace_id, ARRAY['owner', 'teacher'])))
  WITH CHECK (
    (SELECT public.has_workspace_role(workspace_id, ARRAY['owner', 'teacher']))
    AND public._student_in_workspace(student_id, workspace_id)
  );

DROP POLICY IF EXISTS student_mock_exams_parent_read ON public.student_mock_exams;
CREATE POLICY student_mock_exams_parent_read ON public.student_mock_exams
  FOR SELECT TO authenticated
  USING ((SELECT public.is_parent_of_student(student_id)));

DROP POLICY IF EXISTS student_mock_exam_subjects_teacher ON public.student_mock_exam_subjects;
CREATE POLICY student_mock_exam_subjects_teacher ON public.student_mock_exam_subjects
  FOR ALL TO authenticated
  USING ((SELECT public.has_workspace_role(workspace_id, ARRAY['owner', 'teacher'])))
  WITH CHECK (
    (SELECT public.has_workspace_role(workspace_id, ARRAY['owner', 'teacher']))
    AND EXISTS (
      SELECT 1 FROM public.student_mock_exams e
      WHERE e.id = mock_exam_id AND e.workspace_id = student_mock_exam_subjects.workspace_id
    )
  );

DROP POLICY IF EXISTS student_mock_exam_subjects_parent_read ON public.student_mock_exam_subjects;
CREATE POLICY student_mock_exam_subjects_parent_read ON public.student_mock_exam_subjects
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.student_mock_exams e
    WHERE e.id = mock_exam_id AND public.is_parent_of_student(e.student_id)
  ));


-- ------------------------------------------------------------
-- Doğrulama
-- ------------------------------------------------------------
DO $dogrulama$
BEGIN
  IF public.mock_subject_questions('TYT', 'turkce') <> 40
     OR public.mock_subject_questions('LGS', 'ingilizce') <> 10
     OR public.mock_subject_questions('TYT', 'fizik') IS NOT NULL THEN
    RAISE EXCEPTION '181 DOĞRULAMA: ders/soru tablosu beklenenden farklı.';
  END IF;
  IF has_table_privilege('anon', 'public.student_mock_exams', 'SELECT') THEN
    RAISE EXCEPTION '181 DOĞRULAMA: student_mock_exams anon''a açık.';
  END IF;
  RAISE NOTICE '181: deneme karnesi tabloları hazır.';
END;
$dogrulama$;
