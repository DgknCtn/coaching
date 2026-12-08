-- ============================================================
-- 188 — Sınav ve konuların resmî müfredata bağları (Müfredat Mantığı,
--       07.12.2026)
--
--   * student_exam_themes: okul sınavının kapsadığı TYMM temaları
--     (174'teki konu kapsamının yanında; konu kapsamı silinmez).
--   * student_exam_questions.outcome_id / outcome_code: OYSS'deki her
--     soru bir öğrenme çıktısına bağlanır. Ham kod (MAT.10.1.2) ayrıca
--     saklanır: katalog sonradan dolunca yeniden eşlenebilsin.
--   * academic_scopes.curriculum_course_id: öğretmenin dersi ↔ resmî ders.
--   * topic_curriculum_links: öğretmenin konusu bir ya da birkaç çıktıya
--     (ya da yalnız temaya) bağlanır. "Üçgenin Yardımcı Elemanları ve
--     Alan" → MAT.10.1.2 + MAT.10.1.3.
--
-- Sonuç okuma kuralı uygulamada (exam-curriculum-table): soru çıktıya
-- bağlıysa çıktı düzeyi, değilse tema düzeyi. Sınav ekranı yalnız
-- öğretmende (174 ile aynı).
--
-- GERİ ALMA: DROP TABLE student_exam_themes, topic_curriculum_links;
--            DROP FUNCTION set_topic_curriculum_links;
--            ALTER TABLE ... DROP COLUMN outcome_id, outcome_code, curriculum_course_id.
-- ============================================================

ALTER TABLE public.academic_scopes
  ADD COLUMN IF NOT EXISTS curriculum_course_id UUID REFERENCES public.curriculum_courses(id) ON DELETE SET NULL;

ALTER TABLE public.student_exam_questions
  ADD COLUMN IF NOT EXISTS outcome_id UUID REFERENCES public.curriculum_outcomes(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS outcome_code TEXT CHECK (outcome_code IS NULL OR char_length(outcome_code) <= 20);


CREATE TABLE IF NOT EXISTS public.student_exam_themes (
  exam_id       UUID NOT NULL REFERENCES public.student_exams(id) ON DELETE CASCADE,
  theme_id      UUID NOT NULL REFERENCES public.curriculum_themes(id) ON DELETE RESTRICT,
  workspace_id  UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  PRIMARY KEY (exam_id, theme_id)
);

ALTER TABLE public.student_exam_themes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.student_exam_themes FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.student_exam_themes TO authenticated;

DROP POLICY IF EXISTS student_exam_themes_teacher ON public.student_exam_themes;
CREATE POLICY student_exam_themes_teacher ON public.student_exam_themes
  FOR ALL TO authenticated
  USING ((SELECT public.has_workspace_role(workspace_id, ARRAY['owner', 'teacher'])))
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.student_exams e WHERE e.id = exam_id AND e.workspace_id = student_exam_themes.workspace_id)
    AND (SELECT public.has_workspace_role(workspace_id, ARRAY['owner', 'teacher']))
  );


CREATE TABLE IF NOT EXISTS public.topic_curriculum_links (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id           UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  topic_id               UUID NOT NULL REFERENCES public.topics(id) ON DELETE CASCADE,
  theme_id               UUID NOT NULL REFERENCES public.curriculum_themes(id) ON DELETE RESTRICT,
  outcome_id             UUID REFERENCES public.curriculum_outcomes(id) ON DELETE RESTRICT,
  created_by_profile_id  UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS uniq_topic_link_outcome
  ON public.topic_curriculum_links (topic_id, outcome_id) WHERE outcome_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uniq_topic_link_theme
  ON public.topic_curriculum_links (topic_id, theme_id) WHERE outcome_id IS NULL;

ALTER TABLE public.topic_curriculum_links ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.topic_curriculum_links FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.topic_curriculum_links TO authenticated;

DROP POLICY IF EXISTS topic_curriculum_links_teacher ON public.topic_curriculum_links;
CREATE POLICY topic_curriculum_links_teacher ON public.topic_curriculum_links
  FOR SELECT TO authenticated
  USING ((SELECT public.has_workspace_role(workspace_id, ARRAY['owner', 'teacher'])));


-- Konunun bağları tamamen yeniden yazılır: p_nodes = [{theme_id, outcome_id?}]
CREATE OR REPLACE FUNCTION public.set_topic_curriculum_links(p_topic_id UUID, p_nodes JSONB)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_ws   UUID;
  v_node JSONB;
BEGIN
  SELECT workspace_id INTO v_ws FROM public.topics WHERE id = p_topic_id;
  IF v_ws IS NULL THEN RAISE EXCEPTION 'Konu bulunamadı'; END IF;
  IF NOT public.has_workspace_role(v_ws, ARRAY['owner', 'teacher']) THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;
  IF p_nodes IS NULL OR jsonb_typeof(p_nodes) <> 'array' OR jsonb_array_length(p_nodes) > 20 THEN
    RAISE EXCEPTION 'En çok 20 bağ';
  END IF;

  DELETE FROM public.topic_curriculum_links WHERE topic_id = p_topic_id;
  FOR v_node IN SELECT * FROM jsonb_array_elements(p_nodes) LOOP
    PERFORM public._check_curriculum_node((v_node->>'theme_id')::UUID, NULLIF(v_node->>'outcome_id', '')::UUID);
    INSERT INTO public.topic_curriculum_links (workspace_id, topic_id, theme_id, outcome_id, created_by_profile_id)
    VALUES (v_ws, p_topic_id, (v_node->>'theme_id')::UUID, NULLIF(v_node->>'outcome_id', '')::UUID, public.current_profile_id())
    ON CONFLICT DO NOTHING;
  END LOOP;
END;
$fn$;
REVOKE ALL ON FUNCTION public.set_topic_curriculum_links(UUID, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_topic_curriculum_links(UUID, JSONB) TO authenticated, service_role;


DO $dogrulama$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_schema = 'public' AND table_name = 'student_exam_questions' AND column_name = 'outcome_id') THEN
    RAISE EXCEPTION '188 DOĞRULAMA: soru → çıktı kolonu eklenmedi.';
  END IF;
  IF has_table_privilege('anon', 'public.student_exam_themes', 'SELECT')
     OR has_table_privilege('authenticated', 'public.topic_curriculum_links', 'INSERT') THEN
    RAISE EXCEPTION '188 DOĞRULAMA: yetkiler yanlış.';
  END IF;
  RAISE NOTICE '188: sınav ve konu bağları hazır.';
END;
$dogrulama$;
