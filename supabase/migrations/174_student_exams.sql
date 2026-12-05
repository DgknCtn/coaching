-- ============================================================
-- 174 — Okul sınavı ve sonucu (İz Revize 3.0 · Ekran 1, 2, 3)
--
-- Öğretmen öğrencinin okul sınavını (ders, ad, tarih) girer; sonuç
-- sonradan AYNI kayda eklenir. Kurallar:
--   * Bir sınav, tek kayıt: öğrenci + ders + tarih + ad benzersiz.
--   * Boş, sıfır değildir: puan ve sınıf ortalaması NULL olabilir
--     ("bilinmiyor"); 0 ancak gerçekten 0 alındıysa yazılır.
--   * Sınav tarihi, "sınava kadar" ile "sınavdan sonra"yı ayıran çizgi.
--
-- student_exam_topics   sınavın kapsamı (öğretmenin onayladığı konular)
-- student_exam_questions isteğe bağlı soru dökümü (OYSS); her soru bir
--                        müfredat konusuna bağlanabilir (konu tablosunun
--                        son sütunu)
--
-- YETKİ: yalnız sahip ve öğretmen (RLS). Öğrenci ve veli bu pakette
-- görmez (veli ekranı kapsam dışı). Dosya eki özel 'exam-files'
-- alanında, yalnız öğretmen erişir; öğrenci silinince 166 kuyruğuyla
-- depodan da silinir.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.student_exams (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id           UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  student_id             UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  scope_id               UUID NOT NULL REFERENCES public.academic_scopes(id) ON DELETE RESTRICT,
  name                   TEXT NOT NULL,
  exam_date              DATE NOT NULL,
  kind                   TEXT NOT NULL DEFAULT 'school',
  score                  NUMERIC(6,2),
  max_score              NUMERIC(6,2) NOT NULL DEFAULT 100,
  class_average          NUMERIC(6,2),
  source                 TEXT,
  file_path              TEXT,
  created_by_profile_id  UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.student_exams DROP CONSTRAINT IF EXISTS student_exams_name_check;
ALTER TABLE public.student_exams ADD CONSTRAINT student_exams_name_check CHECK (char_length(btrim(name)) BETWEEN 1 AND 120);
ALTER TABLE public.student_exams DROP CONSTRAINT IF EXISTS student_exams_kind_check;
ALTER TABLE public.student_exams ADD CONSTRAINT student_exams_kind_check CHECK (kind IN ('school'));
ALTER TABLE public.student_exams DROP CONSTRAINT IF EXISTS student_exams_score_check;
ALTER TABLE public.student_exams ADD CONSTRAINT student_exams_score_check CHECK (
  max_score > 0
  AND (score IS NULL OR (score >= 0 AND score <= max_score))
  AND (class_average IS NULL OR (class_average >= 0 AND class_average <= max_score))
);
ALTER TABLE public.student_exams DROP CONSTRAINT IF EXISTS student_exams_source_check;
ALTER TABLE public.student_exams ADD CONSTRAINT student_exams_source_check CHECK (source IS NULL OR source IN ('manual', 'OYSS'));

CREATE UNIQUE INDEX IF NOT EXISTS uniq_student_exam
  ON public.student_exams (student_id, scope_id, exam_date, lower(btrim(name)));
CREATE INDEX IF NOT EXISTS idx_student_exams_student_date
  ON public.student_exams (student_id, exam_date DESC);

DROP TRIGGER IF EXISTS handle_updated_at ON public.student_exams;
CREATE TRIGGER handle_updated_at
  BEFORE UPDATE ON public.student_exams
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TABLE IF NOT EXISTS public.student_exam_topics (
  exam_id       UUID NOT NULL REFERENCES public.student_exams(id) ON DELETE CASCADE,
  topic_id      UUID NOT NULL REFERENCES public.topics(id) ON DELETE CASCADE,
  workspace_id  UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  PRIMARY KEY (exam_id, topic_id)
);

CREATE TABLE IF NOT EXISTS public.student_exam_questions (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id              UUID NOT NULL REFERENCES public.student_exams(id) ON DELETE CASCADE,
  workspace_id         UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  question_no          INTEGER NOT NULL,
  outcome_text         TEXT,
  max_points           NUMERIC(6,2) NOT NULL,
  points               NUMERIC(6,2),
  topic_id             UUID REFERENCES public.topics(id) ON DELETE SET NULL,
  recommendation_text  TEXT
);

ALTER TABLE public.student_exam_questions DROP CONSTRAINT IF EXISTS student_exam_questions_values_check;
ALTER TABLE public.student_exam_questions ADD CONSTRAINT student_exam_questions_values_check CHECK (
  question_no BETWEEN 1 AND 200
  AND max_points > 0
  AND (points IS NULL OR (points >= 0 AND points <= max_points))
  AND (outcome_text IS NULL OR char_length(outcome_text) <= 500)
  AND (recommendation_text IS NULL OR char_length(recommendation_text) <= 1000)
);
CREATE UNIQUE INDEX IF NOT EXISTS uniq_student_exam_question
  ON public.student_exam_questions (exam_id, question_no);

-- ------------------------------------------------------------
-- RLS: yalnız sahip ve öğretmen
-- ------------------------------------------------------------
ALTER TABLE public.student_exams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_exam_topics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_exam_questions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.student_exams, public.student_exam_topics, public.student_exam_questions FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_exams, public.student_exam_topics, public.student_exam_questions TO authenticated;

DROP POLICY IF EXISTS student_exams_teacher ON public.student_exams;
CREATE POLICY student_exams_teacher ON public.student_exams
  FOR ALL TO authenticated
  USING ((SELECT public.has_workspace_role(workspace_id, ARRAY['owner', 'teacher'])))
  WITH CHECK (
    (SELECT public.has_workspace_role(workspace_id, ARRAY['owner', 'teacher']))
    AND public._student_in_workspace(student_id, workspace_id)
    AND EXISTS (SELECT 1 FROM public.academic_scopes sc WHERE sc.id = scope_id AND sc.workspace_id = student_exams.workspace_id)
  );

DROP POLICY IF EXISTS student_exam_topics_teacher ON public.student_exam_topics;
CREATE POLICY student_exam_topics_teacher ON public.student_exam_topics
  FOR ALL TO authenticated
  USING ((SELECT public.has_workspace_role(workspace_id, ARRAY['owner', 'teacher'])))
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.student_exams e WHERE e.id = exam_id AND e.workspace_id = student_exam_topics.workspace_id)
    AND EXISTS (SELECT 1 FROM public.topics t WHERE t.id = topic_id AND t.workspace_id = student_exam_topics.workspace_id)
    AND (SELECT public.has_workspace_role(workspace_id, ARRAY['owner', 'teacher']))
  );

DROP POLICY IF EXISTS student_exam_questions_teacher ON public.student_exam_questions;
CREATE POLICY student_exam_questions_teacher ON public.student_exam_questions
  FOR ALL TO authenticated
  USING ((SELECT public.has_workspace_role(workspace_id, ARRAY['owner', 'teacher'])))
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.student_exams e WHERE e.id = exam_id AND e.workspace_id = student_exam_questions.workspace_id)
    AND (topic_id IS NULL OR EXISTS (SELECT 1 FROM public.topics t WHERE t.id = topic_id AND t.workspace_id = student_exam_questions.workspace_id))
    AND (SELECT public.has_workspace_role(workspace_id, ARRAY['owner', 'teacher']))
  );

-- ------------------------------------------------------------
-- Dosya eki: özel alan, yol {workspace_id}/{student_id}/{dosya}
-- Yalnız öğretmen/sahip; öğrenci ve veli erişemez. En çok 10 MB.
-- ------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'exam-files', 'exam-files', FALSE, 10485760,
  ARRAY[
    'application/pdf', 'image/png', 'image/jpeg', 'text/csv',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ]
)
ON CONFLICT (id) DO NOTHING;

CREATE OR REPLACE FUNCTION public._exam_file_access(p_name TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_parts   TEXT[] := string_to_array(p_name, '/');
  v_ws      UUID;
  v_student UUID;
BEGIN
  IF array_length(v_parts, 1) <> 3 THEN
    RETURN FALSE;
  END IF;
  BEGIN
    v_ws := v_parts[1]::UUID;
    v_student := v_parts[2]::UUID;
  EXCEPTION WHEN invalid_text_representation THEN
    RETURN FALSE;
  END;
  RETURN public._student_in_workspace(v_student, v_ws)
     AND public.has_workspace_role(v_ws, ARRAY['owner', 'teacher']);
END;
$fn$;

REVOKE ALL ON FUNCTION public._exam_file_access(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public._exam_file_access(TEXT) TO authenticated;

DROP POLICY IF EXISTS exam_files_select ON storage.objects;
CREATE POLICY exam_files_select ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'exam-files' AND public._exam_file_access(name));

DROP POLICY IF EXISTS exam_files_insert ON storage.objects;
CREATE POLICY exam_files_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'exam-files' AND public._exam_file_access(name));

DROP POLICY IF EXISTS exam_files_delete ON storage.objects;
CREATE POLICY exam_files_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'exam-files' AND public._exam_file_access(name));

-- Silme: sınav silinince eki, öğrenci silinince klasörü depodan da
-- silinir (166 kuyruğu; dosyayı günlük iş siler).
CREATE OR REPLACE FUNCTION public._queue_exam_file_cleanup()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
BEGIN
  IF OLD.file_path IS NOT NULL THEN
    INSERT INTO public.storage_cleanup_queue (bucket, path, reason)
    VALUES ('exam-files', OLD.file_path, 'exam_deleted');
  END IF;
  RETURN OLD;
END;
$fn$;

CREATE OR REPLACE FUNCTION public._queue_student_exam_files_cleanup()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
BEGIN
  INSERT INTO public.storage_cleanup_queue (bucket, prefix, reason)
  VALUES ('exam-files', OLD.workspace_id::TEXT || '/' || OLD.id::TEXT || '/', 'student_deleted');
  RETURN OLD;
END;
$fn$;

REVOKE ALL ON FUNCTION public._queue_exam_file_cleanup() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._queue_student_exam_files_cleanup() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS student_exams_queue_file_cleanup ON public.student_exams;
CREATE TRIGGER student_exams_queue_file_cleanup
  AFTER DELETE ON public.student_exams
  FOR EACH ROW EXECUTE FUNCTION public._queue_exam_file_cleanup();

DROP TRIGGER IF EXISTS students_queue_exam_files_cleanup ON public.students;
CREATE TRIGGER students_queue_exam_files_cleanup
  AFTER DELETE ON public.students
  FOR EACH ROW EXECUTE FUNCTION public._queue_student_exam_files_cleanup();

DO $dogrula$
BEGIN
  IF has_table_privilege('anon', 'public.student_exams', 'SELECT') THEN
    RAISE EXCEPTION '174 DOĞRULAMA: sınav kayıtları anon''a açık.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'exam-files' AND public = FALSE) THEN
    RAISE EXCEPTION '174 DOĞRULAMA: exam-files özel alanı kurulamadı.';
  END IF;
  IF (SELECT count(*) FROM pg_policies WHERE tablename IN ('student_exams', 'student_exam_topics', 'student_exam_questions')) <> 3 THEN
    RAISE EXCEPTION '174 DOĞRULAMA: sınav politikaları eksik.';
  END IF;
END
$dogrula$;
