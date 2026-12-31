-- ============================================================
-- 207 — Sınav konu dağılımları ve yazılı düzeni (Revize 5.0, 31.12.2026)
--
--   * exam_distributions / exam_distribution_rows: "hangi konudan kaç
--     soru" kaydı. ÖĞRENCİDEN BAĞIMSIZ: bir kez girilir, her öğrencide
--     kullanılır; ileride herkese açık sayfa da aynı kayıttan okur.
--       workspace_id NULL  → platform kaydı (MEB senaryosu, ülke geneli);
--                            herkes okur, yalnız platform yöneticisi yazar.
--       workspace_id dolu  → okulun ya da öğretmenin kendi listesi.
--     SİLME YOK: yeni tablo yüklenince eskisi pasife alınır, yılıyla durur.
--   * student_exams: dönem, kaçıncı yazılı, yerine geçtiği sınav (mazeret)
--     ve seçilen dağılım. Eski sınavlarda hepsi boş başlar.
--   * student_exam_rows: sınavın KENDİ konu satırları. Dağılımdan
--     KOPYALANIR; sonradan yüklenen tablo kayıtlı sınavı değiştirmez,
--     öğretmenin elle değiştirdiği sayı yalnız o sınavda değişir.
--   * topic_study_logs: konuya TARİHLİ çalışma kaydı (video, özet,
--     tekrar). Yalnız altyapı; hiçbir ekran okumaz (madde 7).
--
-- Tekrar çalıştırılabilir. Var olan hiçbir satırı değiştirmez.
--
-- GERİ ALMA: DROP FUNCTION replace_exam_rows, save_exam_distribution,
--              admin_import_exam_distributions;
--            DROP TABLE topic_study_logs, student_exam_rows;
--            ALTER TABLE student_exams DROP COLUMN term, exam_no,
--              makeup_of, distribution_id, rows_mode, rows_source;
--            DROP TABLE exam_distribution_rows, exam_distributions;
-- ============================================================

BEGIN;

-- 1) Dağılım -----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.exam_distributions (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id           UUID REFERENCES public.workspaces(id) ON DELETE CASCADE,
  name                   TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 160),
  exam_type              TEXT NOT NULL DEFAULT 'okul_yazilisi'
                           CHECK (exam_type IN ('okul_yazilisi', 'lgs', 'tyt', 'ayt', 'kpss', 'ags')),
  kind                   TEXT NOT NULL CHECK (kind IN ('meb_senaryo', 'ulke_geneli', 'okul', 'ogretmen')),
  school_year            TEXT NOT NULL CHECK (school_year ~ '^20[0-9]{2}-20[0-9]{2}$'),
  grade                  SMALLINT CHECK (grade IS NULL OR grade BETWEEN 1 AND 12),
  subject                TEXT NOT NULL CHECK (char_length(btrim(subject)) BETWEEN 1 AND 80),
  term                   SMALLINT CHECK (term IS NULL OR term IN (1, 2)),
  exam_no                SMALLINT CHECK (exam_no IS NULL OR exam_no BETWEEN 1 AND 5),
  scenario_no            SMALLINT CHECK (scenario_no IS NULL OR scenario_no BETWEEN 1 AND 40),
  exam_date              DATE,
  source                 TEXT CHECK (source IS NULL OR char_length(source) <= 200),
  source_date            DATE,
  active                 BOOLEAN NOT NULL DEFAULT TRUE,
  created_by_profile_id  UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- Platform kaydı ile alan kaydı türünden ayrılır.
  CONSTRAINT exam_distributions_owner_check CHECK ((workspace_id IS NULL) = (kind IN ('meb_senaryo', 'ulke_geneli'))),
  CONSTRAINT exam_distributions_scenario_check CHECK (kind <> 'meb_senaryo' OR scenario_no IS NOT NULL)
);
CREATE UNIQUE INDEX IF NOT EXISTS uniq_exam_distribution_platform
  ON public.exam_distributions (exam_type, school_year, COALESCE(grade, 0), lower(btrim(subject)), COALESCE(term, 0), COALESCE(exam_no, 0), kind, COALESCE(scenario_no, 0))
  WHERE workspace_id IS NULL AND active;
CREATE INDEX IF NOT EXISTS idx_exam_distributions_find
  ON public.exam_distributions (school_year, grade, term, exam_no) WHERE active;
CREATE INDEX IF NOT EXISTS idx_exam_distributions_workspace
  ON public.exam_distributions (workspace_id) WHERE workspace_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.exam_distribution_rows (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  distribution_id  UUID NOT NULL REFERENCES public.exam_distributions(id) ON DELETE CASCADE,
  ord              SMALLINT NOT NULL,
  label            TEXT NOT NULL CHECK (char_length(btrim(label)) BETWEEN 1 AND 300),
  theme_id         UUID REFERENCES public.curriculum_themes(id) ON DELETE RESTRICT,
  outcome_id       UUID REFERENCES public.curriculum_outcomes(id) ON DELETE RESTRICT,
  -- Ham kod ayrıca durur: katalog sonradan dolarsa yeniden bağlanabilir.
  outcome_code     TEXT CHECK (outcome_code IS NULL OR char_length(outcome_code) <= 20),
  topic_id         UUID REFERENCES public.topics(id) ON DELETE SET NULL,
  questions        SMALLINT NOT NULL CHECK (questions BETWEEN 0 AND 200),
  UNIQUE (distribution_id, ord)
);

ALTER TABLE public.exam_distributions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_distribution_rows ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.exam_distributions, public.exam_distribution_rows FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.exam_distributions TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.exam_distribution_rows TO authenticated;
GRANT SELECT ON public.exam_distributions, public.exam_distribution_rows TO service_role;

DROP POLICY IF EXISTS exam_distributions_read ON public.exam_distributions;
CREATE POLICY exam_distributions_read ON public.exam_distributions
  FOR SELECT TO authenticated
  USING (workspace_id IS NULL OR (SELECT public.has_workspace_role(workspace_id, ARRAY['owner', 'teacher'])));
DROP POLICY IF EXISTS exam_distributions_insert ON public.exam_distributions;
CREATE POLICY exam_distributions_insert ON public.exam_distributions
  FOR INSERT TO authenticated
  WITH CHECK (workspace_id IS NOT NULL AND (SELECT public.has_workspace_role(workspace_id, ARRAY['owner', 'teacher'])));
DROP POLICY IF EXISTS exam_distributions_update ON public.exam_distributions;
CREATE POLICY exam_distributions_update ON public.exam_distributions
  FOR UPDATE TO authenticated
  USING (workspace_id IS NOT NULL AND (SELECT public.has_workspace_role(workspace_id, ARRAY['owner', 'teacher'])))
  WITH CHECK (workspace_id IS NOT NULL AND (SELECT public.has_workspace_role(workspace_id, ARRAY['owner', 'teacher'])));

DROP POLICY IF EXISTS exam_distribution_rows_read ON public.exam_distribution_rows;
CREATE POLICY exam_distribution_rows_read ON public.exam_distribution_rows
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.exam_distributions d WHERE d.id = distribution_id));
DROP POLICY IF EXISTS exam_distribution_rows_insert ON public.exam_distribution_rows;
CREATE POLICY exam_distribution_rows_insert ON public.exam_distribution_rows
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.exam_distributions d
    WHERE d.id = distribution_id AND d.workspace_id IS NOT NULL
      AND public.has_workspace_role(d.workspace_id, ARRAY['owner', 'teacher'])
      AND (topic_id IS NULL OR EXISTS (SELECT 1 FROM public.topics t WHERE t.id = topic_id AND t.workspace_id = d.workspace_id))
  ));
DROP POLICY IF EXISTS exam_distribution_rows_delete ON public.exam_distribution_rows;
CREATE POLICY exam_distribution_rows_delete ON public.exam_distribution_rows
  FOR DELETE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.exam_distributions d
    WHERE d.id = distribution_id AND d.workspace_id IS NOT NULL
      AND public.has_workspace_role(d.workspace_id, ARRAY['owner', 'teacher'])
  ));

-- 2) Sınav: dönem, yazılı, mazeret, seçilen dağılım ---------------------------
ALTER TABLE public.student_exams
  ADD COLUMN IF NOT EXISTS term SMALLINT CHECK (term IS NULL OR term IN (1, 2)),
  ADD COLUMN IF NOT EXISTS exam_no SMALLINT CHECK (exam_no IS NULL OR exam_no BETWEEN 1 AND 5),
  ADD COLUMN IF NOT EXISTS makeup_of UUID,
  ADD COLUMN IF NOT EXISTS distribution_id UUID REFERENCES public.exam_distributions(id) ON DELETE SET NULL,
  -- dagilim: tablodan kopyalandı · bilinmiyor: senaryo belli değil · elle
  ADD COLUMN IF NOT EXISTS rows_mode TEXT CHECK (rows_mode IS NULL OR rows_mode IN ('dagilim', 'bilinmiyor', 'elle')),
  -- "Senaryo 3 · MEB, 28.12.2026": seçildiği andaki hâliyle.
  ADD COLUMN IF NOT EXISTS rows_source TEXT CHECK (rows_source IS NULL OR char_length(rows_source) <= 200);
CREATE UNIQUE INDEX IF NOT EXISTS uniq_student_exams_id_student ON public.student_exams (id, student_id);
-- Mazeret yalnız AYNI öğrencinin sınavına bağlanır; asıl sınav silinirse
-- mazeret kaydı durur.
ALTER TABLE public.student_exams DROP CONSTRAINT IF EXISTS student_exams_makeup_fk;
ALTER TABLE public.student_exams ADD CONSTRAINT student_exams_makeup_fk
  FOREIGN KEY (makeup_of, student_id) REFERENCES public.student_exams (id, student_id) ON DELETE SET NULL (makeup_of);
ALTER TABLE public.student_exams DROP CONSTRAINT IF EXISTS student_exams_makeup_self_check;
ALTER TABLE public.student_exams ADD CONSTRAINT student_exams_makeup_self_check CHECK (makeup_of IS NULL OR makeup_of <> id);
CREATE INDEX IF NOT EXISTS idx_student_exams_makeup ON public.student_exams (makeup_of) WHERE makeup_of IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.student_exam_rows (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id         UUID NOT NULL REFERENCES public.student_exams(id) ON DELETE CASCADE,
  workspace_id    UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  ord             SMALLINT NOT NULL,
  label           TEXT NOT NULL CHECK (char_length(btrim(label)) BETWEEN 1 AND 300),
  theme_id        UUID REFERENCES public.curriculum_themes(id) ON DELETE RESTRICT,
  outcome_id      UUID REFERENCES public.curriculum_outcomes(id) ON DELETE RESTRICT,
  outcome_code    TEXT CHECK (outcome_code IS NULL OR char_length(outcome_code) <= 20),
  topic_id        UUID REFERENCES public.topics(id) ON DELETE SET NULL,
  -- NULL: soru sayısı bilinmiyor (tahmin edilmez).
  questions       SMALLINT CHECK (questions IS NULL OR questions BETWEEN 0 AND 200),
  -- Senaryo bilinmiyorken: "7 senaryonun 6'sında".
  scenario_hits   SMALLINT CHECK (scenario_hits IS NULL OR scenario_hits >= 0),
  scenario_total  SMALLINT CHECK (scenario_total IS NULL OR scenario_total > 0),
  UNIQUE (exam_id, ord)
);
ALTER TABLE public.student_exam_rows ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.student_exam_rows FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.student_exam_rows TO authenticated;
DROP POLICY IF EXISTS student_exam_rows_teacher ON public.student_exam_rows;
CREATE POLICY student_exam_rows_teacher ON public.student_exam_rows
  FOR ALL TO authenticated
  USING ((SELECT public.has_workspace_role(workspace_id, ARRAY['owner', 'teacher'])))
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.student_exams e WHERE e.id = exam_id AND e.workspace_id = student_exam_rows.workspace_id)
    AND (topic_id IS NULL OR EXISTS (SELECT 1 FROM public.topics t WHERE t.id = topic_id AND t.workspace_id = student_exam_rows.workspace_id))
    AND (SELECT public.has_workspace_role(workspace_id, ARRAY['owner', 'teacher']))
  );

-- Satırlar tek işlemde yenilenir (yarım kalan kayıt olmaz). RLS geçerli.
CREATE OR REPLACE FUNCTION public.replace_exam_rows(p_exam_id UUID, p_rows JSONB)
RETURNS VOID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_ws UUID;
BEGIN
  SELECT workspace_id INTO v_ws FROM public.student_exams WHERE id = p_exam_id;
  IF v_ws IS NULL THEN RAISE EXCEPTION 'Sınav bulunamadı'; END IF;
  IF p_rows IS NULL OR jsonb_typeof(p_rows) <> 'array' OR jsonb_array_length(p_rows) > 100 THEN
    RAISE EXCEPTION 'En çok 100 konu satırı';
  END IF;
  DELETE FROM public.student_exam_rows WHERE exam_id = p_exam_id;
  INSERT INTO public.student_exam_rows
    (exam_id, workspace_id, ord, label, theme_id, outcome_id, outcome_code, topic_id, questions, scenario_hits, scenario_total)
  SELECT p_exam_id, v_ws, r.ord, btrim(r.v->>'label'), COALESCE(o.theme_id, (r.v->>'theme_id')::UUID), o.id,
         COALESCE(o.code, NULLIF(r.v->>'outcome_code', '')), (r.v->>'topic_id')::UUID,
         (r.v->>'questions')::SMALLINT, (r.v->>'scenario_hits')::SMALLINT, (r.v->>'scenario_total')::SMALLINT
  FROM jsonb_array_elements(p_rows) WITH ORDINALITY AS r(v, ord)
  LEFT JOIN public.curriculum_outcomes o ON o.id = (r.v->>'outcome_id')::UUID;
END;
$fn$;
REVOKE ALL ON FUNCTION public.replace_exam_rows(UUID, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.replace_exam_rows(UUID, JSONB) TO authenticated;

-- 3) Okulun / öğretmenin kendi dağılımı ----------------------------------------
CREATE OR REPLACE FUNCTION public.save_exam_distribution(p_workspace_id UUID, p_id UUID, p_data JSONB)
RETURNS UUID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_id   UUID := p_id;
  v_rows JSONB := p_data->'rows';
BEGIN
  IF v_rows IS NULL OR jsonb_typeof(v_rows) <> 'array' OR jsonb_array_length(v_rows) NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'En az bir konu satırı girin';
  END IF;
  IF v_id IS NULL THEN
    INSERT INTO public.exam_distributions
      (workspace_id, name, kind, school_year, grade, subject, term, exam_no, exam_date, source, source_date, created_by_profile_id)
    VALUES (p_workspace_id, btrim(p_data->>'name'), p_data->>'kind', p_data->>'school_year', (p_data->>'grade')::SMALLINT,
            btrim(p_data->>'subject'), (p_data->>'term')::SMALLINT, (p_data->>'exam_no')::SMALLINT, (p_data->>'exam_date')::DATE,
            NULLIF(btrim(p_data->>'source'), ''), (p_data->>'source_date')::DATE, public.current_profile_id())
    RETURNING id INTO v_id;
  ELSE
    UPDATE public.exam_distributions
    SET name = btrim(p_data->>'name'), kind = p_data->>'kind', school_year = p_data->>'school_year',
        grade = (p_data->>'grade')::SMALLINT, subject = btrim(p_data->>'subject'), term = (p_data->>'term')::SMALLINT,
        exam_no = (p_data->>'exam_no')::SMALLINT, exam_date = (p_data->>'exam_date')::DATE,
        source = NULLIF(btrim(p_data->>'source'), ''), source_date = (p_data->>'source_date')::DATE
    WHERE id = v_id AND workspace_id = p_workspace_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Dağılım bulunamadı'; END IF;
    DELETE FROM public.exam_distribution_rows WHERE distribution_id = v_id;
  END IF;
  INSERT INTO public.exam_distribution_rows (distribution_id, ord, label, theme_id, outcome_id, outcome_code, topic_id, questions)
  SELECT v_id, r.ord, btrim(r.v->>'label'), COALESCE(o.theme_id, (r.v->>'theme_id')::UUID), o.id, o.code,
         (r.v->>'topic_id')::UUID, (r.v->>'questions')::SMALLINT
  FROM jsonb_array_elements(v_rows) WITH ORDINALITY AS r(v, ord)
  LEFT JOIN public.curriculum_outcomes o ON o.id = (r.v->>'outcome_id')::UUID;
  RETURN v_id;
END;
$fn$;
REVOKE ALL ON FUNCTION public.save_exam_distribution(UUID, UUID, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_exam_distribution(UUID, UUID, JSONB) TO authenticated;

-- 4) Platform dağılımları: MEB tablosunu yükle ----------------------------------
-- p_items = [{name, exam_type?, kind, school_year, grade, subject, term, exam_no,
--             scenario_no, exam_date, source, source_date, rows: [{label, code, questions}]}]
-- Aynı sınavın eski tablosu SİLİNMEZ, pasife alınır. Kayıtlı sınavlar
-- kendi satırlarını taşıdığı için değişmez.
CREATE OR REPLACE FUNCTION public.admin_import_exam_distributions(p_reason TEXT, p_items JSONB)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_item     JSONB;
  v_id       UUID;
  v_count    INTEGER := 0;
  v_rows     INTEGER := 0;
  v_replaced INTEGER := 0;
  v_n        INTEGER;
BEGIN
  IF NOT public.is_platform_admin() THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;
  PERFORM public.require_admin_reason(p_reason);
  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) NOT BETWEEN 1 AND 500 THEN
    RAISE EXCEPTION 'Yüklenecek dağılım yok';
  END IF;
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    IF jsonb_typeof(v_item->'rows') IS DISTINCT FROM 'array' OR jsonb_array_length(v_item->'rows') = 0 THEN
      RAISE EXCEPTION 'Konu satırı olmayan dağılım: %', v_item->>'name';
    END IF;
    UPDATE public.exam_distributions d SET active = FALSE
    WHERE d.workspace_id IS NULL AND d.active
      AND d.exam_type = COALESCE(v_item->>'exam_type', 'okul_yazilisi')
      AND d.school_year = v_item->>'school_year'
      AND d.kind = v_item->>'kind'
      AND lower(btrim(d.subject)) = lower(btrim(v_item->>'subject'))
      AND d.grade IS NOT DISTINCT FROM (v_item->>'grade')::SMALLINT
      AND d.term IS NOT DISTINCT FROM (v_item->>'term')::SMALLINT
      AND d.exam_no IS NOT DISTINCT FROM (v_item->>'exam_no')::SMALLINT
      AND d.scenario_no IS NOT DISTINCT FROM (v_item->>'scenario_no')::SMALLINT;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_replaced := v_replaced + v_n;
    INSERT INTO public.exam_distributions
      (name, exam_type, kind, school_year, grade, subject, term, exam_no, scenario_no, exam_date, source, source_date, created_by_profile_id)
    VALUES (btrim(v_item->>'name'), COALESCE(v_item->>'exam_type', 'okul_yazilisi'), v_item->>'kind', v_item->>'school_year',
            (v_item->>'grade')::SMALLINT, btrim(v_item->>'subject'), (v_item->>'term')::SMALLINT, (v_item->>'exam_no')::SMALLINT,
            (v_item->>'scenario_no')::SMALLINT, (v_item->>'exam_date')::DATE, NULLIF(btrim(v_item->>'source'), ''),
            (v_item->>'source_date')::DATE, public.current_profile_id())
    RETURNING id INTO v_id;
    INSERT INTO public.exam_distribution_rows (distribution_id, ord, label, theme_id, outcome_id, outcome_code, questions)
    SELECT v_id, r.ord, btrim(r.v->>'label'), o.theme_id, o.id, NULLIF(upper(btrim(r.v->>'code')), ''), (r.v->>'questions')::SMALLINT
    FROM jsonb_array_elements(v_item->'rows') WITH ORDINALITY AS r(v, ord)
    LEFT JOIN public.curriculum_outcomes o ON o.code = upper(btrim(r.v->>'code'));
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_rows := v_rows + v_n;
    v_count := v_count + 1;
  END LOOP;
  PERFORM public.record_admin_action(
    'exam_distribution.import', NULL, NULL, p_reason,
    jsonb_build_object('replaced', v_replaced),
    jsonb_build_object('distributions', v_count, 'rows', v_rows)
  );
  RETURN v_count;
END;
$fn$;
REVOKE ALL ON FUNCTION public.admin_import_exam_distributions(TEXT, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_import_exam_distributions(TEXT, JSONB) TO authenticated;

-- 5) Konuya tarihli çalışma kaydı (yalnız altyapı) -------------------------------
-- Tik değil TARİH: "bir buçuk ay önce izlendi" ile "dün tekrar edildi"
-- ayrılabilsin diye her çalışma ayrı satır.
CREATE TABLE IF NOT EXISTS public.topic_study_logs (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id           UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  student_id             UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  theme_id               UUID REFERENCES public.curriculum_themes(id) ON DELETE RESTRICT,
  outcome_id             UUID REFERENCES public.curriculum_outcomes(id) ON DELETE RESTRICT,
  topic_id               UUID REFERENCES public.topics(id) ON DELETE CASCADE,
  kind                   TEXT NOT NULL CHECK (kind IN ('video', 'ozet', 'tekrar', 'diger')),
  studied_on             DATE NOT NULL,
  note                   TEXT CHECK (note IS NULL OR char_length(note) <= 500),
  created_by_profile_id  UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT topic_study_logs_target_check CHECK (theme_id IS NOT NULL OR outcome_id IS NOT NULL OR topic_id IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_topic_study_logs_student ON public.topic_study_logs (student_id, studied_on DESC);
ALTER TABLE public.topic_study_logs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.topic_study_logs FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.topic_study_logs TO authenticated;
DROP POLICY IF EXISTS topic_study_logs_teacher ON public.topic_study_logs;
CREATE POLICY topic_study_logs_teacher ON public.topic_study_logs
  FOR ALL TO authenticated
  USING ((SELECT public.has_workspace_role(workspace_id, ARRAY['owner', 'teacher'])))
  WITH CHECK (
    (SELECT public.has_workspace_role(workspace_id, ARRAY['owner', 'teacher']))
    AND public._student_in_workspace(student_id, workspace_id)
    AND (topic_id IS NULL OR EXISTS (SELECT 1 FROM public.topics t WHERE t.id = topic_id AND t.workspace_id = topic_study_logs.workspace_id))
  );

DO $dogrulama$
DECLARE
  v_t TEXT;
BEGIN
  FOREACH v_t IN ARRAY ARRAY['exam_distributions', 'exam_distribution_rows', 'student_exam_rows', 'topic_study_logs'] LOOP
    IF has_table_privilege('anon', 'public.' || v_t, 'SELECT') THEN
      RAISE EXCEPTION '207 DOĞRULAMA: % anon''a açık.', v_t;
    END IF;
    IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = ('public.' || v_t)::regclass) THEN
      RAISE EXCEPTION '207 DOĞRULAMA: % satır güvenliği kapalı.', v_t;
    END IF;
  END LOOP;
  IF has_table_privilege('authenticated', 'public.exam_distributions', 'DELETE') THEN
    RAISE EXCEPTION '207 DOĞRULAMA: dağılım silinebiliyor.';
  END IF;
  IF has_function_privilege('anon', 'public.admin_import_exam_distributions(text, jsonb)', 'EXECUTE') THEN
    RAISE EXCEPTION '207 DOĞRULAMA: yükleme fonksiyonu anon''a açık.';
  END IF;
  RAISE NOTICE '207: sınav konu dağılımları hazır.';
END;
$dogrulama$;

COMMIT;

NOTIFY pgrst, 'reload schema';
