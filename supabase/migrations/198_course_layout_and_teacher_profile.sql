-- ============================================================
-- 198 — Ders düzeni ve öğretmene özel öğrenci profili (Revize 3.2)
--
-- S1/S2 DERS DÜZENİ: öğretmen öğrencinin derslerini iki sütunda istediği
-- sıraya dizer; Dersler sekmesi ve Kaynak Planı aynı düzeni okur.
-- `layout_col` 0 = sol, 1 = sağ; `layout_pos` sütundaki sıra. İkisi de
-- NULL = öğretmen dokunmadı (başlangıç düzeni koddan:
-- @iz/shared/academic-tasks courseLayout). Yazma 148'in
-- student_courses_write_teacher politikasıyla (yalnız owner/teacher).
--
-- S4 ÖĞRENCİ PROFİLİ: veli adı, yakınlığı, ikinci veli, okul, şube,
-- dershane/kurs. "Kim görür: yalnız öğretmen." students satırı veliye ve
-- öğrenciye AÇIK (students_select, 092) — bu alanlar oraya konsaydı veli
-- PostgREST'ten okuyabilirdi (193'teki not sızıntısıyla aynı). Bu yüzden
-- ayrı, öğretmene özel tablo.
-- ============================================================

-- ------------------------------------------------------------
-- 1) Ders düzeni
-- ------------------------------------------------------------
ALTER TABLE public.student_courses ADD COLUMN IF NOT EXISTS layout_col SMALLINT;
ALTER TABLE public.student_courses ADD COLUMN IF NOT EXISTS layout_pos INTEGER;

ALTER TABLE public.student_courses DROP CONSTRAINT IF EXISTS student_courses_layout_chk;
ALTER TABLE public.student_courses ADD CONSTRAINT student_courses_layout_chk
  CHECK (
    (layout_col IS NULL AND layout_pos IS NULL)
    -- IS NOT NULL açıkça: `NULL BETWEEN ...` NULL döner ve CHECK NULL'u
    -- geçer sayar; yalnız biri dolu satır böyle sızardı (PGlite ile görüldü).
    OR (layout_col IS NOT NULL AND layout_pos IS NOT NULL AND layout_col IN (0, 1) AND layout_pos BETWEEN 0 AND 999)
  );

-- ------------------------------------------------------------
-- 2) Öğretmene özel öğrenci profili
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.student_teacher_profiles (
  student_id        UUID PRIMARY KEY REFERENCES public.students(id) ON DELETE CASCADE,
  workspace_id      UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  guardian_name     TEXT CHECK (guardian_name IS NULL OR char_length(guardian_name) <= 120),
  guardian_relation TEXT CHECK (guardian_relation IS NULL OR guardian_relation IN ('anne', 'baba', 'diger')),
  guardian2_name    TEXT CHECK (guardian2_name IS NULL OR char_length(guardian2_name) <= 120),
  guardian2_phone   TEXT CHECK (guardian2_phone IS NULL OR char_length(guardian2_phone) BETWEEN 7 AND 30),
  school            TEXT CHECK (school IS NULL OR char_length(school) <= 160),
  school_class      TEXT CHECK (school_class IS NULL OR char_length(school_class) <= 40),
  prep_school       TEXT CHECK (prep_school IS NULL OR char_length(prep_school) <= 160),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.student_teacher_profiles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.student_teacher_profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_teacher_profiles TO authenticated;
GRANT ALL ON public.student_teacher_profiles TO service_role;

DROP POLICY IF EXISTS student_teacher_profiles_teacher ON public.student_teacher_profiles;
CREATE POLICY student_teacher_profiles_teacher ON public.student_teacher_profiles
  FOR ALL
  USING (workspace_id IN (SELECT public.my_workspace_ids(ARRAY['owner'::text, 'teacher'::text])))
  WITH CHECK (
    workspace_id IN (SELECT public.my_workspace_ids(ARRAY['owner'::text, 'teacher'::text]))
    AND EXISTS (SELECT 1 FROM public.students s WHERE s.id = student_id AND s.workspace_id = student_teacher_profiles.workspace_id)
  );
