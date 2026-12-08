-- ============================================================
-- 186 — Resmî müfredat kataloğu (TYMM) (Müfredat Mantığı, 07.12.2026)
--
-- Kitapların üst çatısı: ders (sınıf + branş) → tema (sıralı, ders
-- saatli) → öğrenme çıktısı (resmî kod, MAT.10.1.1; a/b/c süreç
-- bileşenleri). Kaynak tymm.meb.gov.tr; İZ müfredat uydurmaz.
--
-- PLATFORM GENELİ TEK KATALOG: çalışma alanına bağlı değil. Kimlikler
-- her alanda aynı olduğu için kitap eşlemeleri (187) kütüphane
-- kopyasıyla alanlar arası taşınabilir.
--
-- OKUMA: oturumu olan herkes. YAZMA: yalnız admin_save_curriculum_course
-- (platform yöneticisi, gerekçe zorunlu, Yönetim Kaydı'na yazılır).
-- SİLME YOK: kaldırılan tema/çıktı pasife alınır; kitap ve sınav
-- bağları ona işaret ediyor olabilir (FK RESTRICT).
--
-- level_exam ve subject, books.level_exam / books.subject ile AYNI
-- kelime dağarcığı (packages/shared/src/book-taxonomy.ts): kitap
-- düzenleme ekranı dersi düz eşitlikle bulur.
--
-- GERİ ALMA: DROP FUNCTION admin_save_curriculum_course;
--            DROP TABLE curriculum_outcomes, curriculum_themes, curriculum_courses;
-- ============================================================

CREATE TABLE IF NOT EXISTS public.curriculum_courses (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  program                TEXT NOT NULL DEFAULT 'Türkiye Yüzyılı Maarif Modeli',
  level_exam             TEXT NOT NULL,
  subject                TEXT NOT NULL,
  -- Çıktı kodlarının ön eki ve sınıf: MAT.10.<tema>.<çıktı>
  code_prefix            TEXT NOT NULL CHECK (code_prefix ~ '^[A-ZÇĞİÖŞÜ]{2,5}$'),
  grade                  SMALLINT NOT NULL CHECK (grade BETWEEN 1 AND 12),
  name                   TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 120),
  active                 BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order             INTEGER NOT NULL DEFAULT 0,
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by_profile_id  UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  UNIQUE (program, level_exam, subject)
);

CREATE TABLE IF NOT EXISTS public.curriculum_themes (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id  UUID NOT NULL REFERENCES public.curriculum_courses(id) ON DELETE RESTRICT,
  ord        SMALLINT NOT NULL CHECK (ord BETWEEN 1 AND 30),
  name       TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 200),
  hours      SMALLINT CHECK (hours IS NULL OR hours BETWEEN 1 AND 500),
  active     BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE (course_id, ord)
);

CREATE TABLE IF NOT EXISTS public.curriculum_outcomes (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  theme_id       UUID NOT NULL REFERENCES public.curriculum_themes(id) ON DELETE RESTRICT,
  code           TEXT NOT NULL UNIQUE CHECK (code ~ '^[A-ZÇĞİÖŞÜ]{2,5}\.[0-9]{1,2}\.[0-9]{1,2}\.[0-9]{1,2}$'),
  ord            SMALLINT NOT NULL CHECK (ord BETWEEN 1 AND 99),
  -- Metin yönetici tarafından doldurulur; boşken arayüz "Metin bekleniyor" der.
  text           TEXT CHECK (text IS NULL OR char_length(text) <= 2000),
  -- [{"key":"a","text":"…"}] — süreç bileşenleri
  process_items  JSONB NOT NULL DEFAULT '[]'::JSONB CHECK (jsonb_typeof(process_items) = 'array'),
  active         BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE INDEX IF NOT EXISTS idx_curriculum_themes_course ON public.curriculum_themes (course_id, ord);
CREATE INDEX IF NOT EXISTS idx_curriculum_outcomes_theme ON public.curriculum_outcomes (theme_id, ord);

-- Yetki: Supabase'in varsayılan yetkileri yeni tabloda authenticated'a
-- yazma da verir; hepsi geri alınıp yalnız okuma verilir.
ALTER TABLE public.curriculum_courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.curriculum_themes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.curriculum_outcomes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.curriculum_courses, public.curriculum_themes, public.curriculum_outcomes
  FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.curriculum_courses, public.curriculum_themes, public.curriculum_outcomes
  TO authenticated, service_role;

DROP POLICY IF EXISTS curriculum_courses_read ON public.curriculum_courses;
CREATE POLICY curriculum_courses_read ON public.curriculum_courses FOR SELECT TO authenticated USING (TRUE);
DROP POLICY IF EXISTS curriculum_themes_read ON public.curriculum_themes;
CREATE POLICY curriculum_themes_read ON public.curriculum_themes FOR SELECT TO authenticated USING (TRUE);
DROP POLICY IF EXISTS curriculum_outcomes_read ON public.curriculum_outcomes;
CREATE POLICY curriculum_outcomes_read ON public.curriculum_outcomes FOR SELECT TO authenticated USING (TRUE);


-- ------------------------------------------------------------
-- Yönetici: bir dersin bütün ağacını kaydet
--
-- p_course = {id?, level_exam, subject, code_prefix, grade, name,
--             themes: [{ord, name, hours, outcomes: [{code, ord, text, process_items}]}]}
-- Tema (ders, ord) ile, çıktı kod ile eşlenir. Gönderilmeyen tema ve
-- çıktılar silinmez, PASİFE alınır.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_save_curriculum_course(p_reason TEXT, p_course JSONB)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_course_id  UUID;
  v_prefix     TEXT;
  v_grade      SMALLINT;
  v_theme      JSONB;
  v_outcome    JSONB;
  v_theme_id   UUID;
  v_theme_ord  SMALLINT;
  v_code       TEXT;
  v_theme_ids  UUID[] := '{}';
  v_codes      TEXT[] := '{}';
  v_before     JSONB;
BEGIN
  IF NOT public.is_platform_admin() THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;
  PERFORM public.require_admin_reason(p_reason);

  IF p_course IS NULL OR jsonb_typeof(p_course->'themes') <> 'array' THEN
    RAISE EXCEPTION 'Ders ve tema listesi gerekli';
  END IF;
  v_prefix := upper(btrim(p_course->>'code_prefix'));
  v_grade := (p_course->>'grade')::SMALLINT;

  -- Ders: id varsa güncelle, yoksa (program, düzey, branş) ile bul/oluştur.
  IF p_course ? 'id' AND (p_course->>'id') IS NOT NULL THEN
    v_course_id := (p_course->>'id')::UUID;
    SELECT jsonb_build_object('themes', COUNT(DISTINCT t.id), 'outcomes', COUNT(o.id)) INTO v_before
    FROM public.curriculum_themes t LEFT JOIN public.curriculum_outcomes o ON o.theme_id = t.id
    WHERE t.course_id = v_course_id AND t.active;
    UPDATE public.curriculum_courses
    SET level_exam = p_course->>'level_exam', subject = p_course->>'subject', code_prefix = v_prefix,
        grade = v_grade, name = btrim(p_course->>'name'), updated_at = NOW(),
        updated_by_profile_id = public.current_profile_id()
    WHERE id = v_course_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Ders bulunamadı'; END IF;
  ELSE
    INSERT INTO public.curriculum_courses (level_exam, subject, code_prefix, grade, name, updated_by_profile_id)
    VALUES (p_course->>'level_exam', p_course->>'subject', v_prefix, v_grade, btrim(p_course->>'name'),
            public.current_profile_id())
    ON CONFLICT (program, level_exam, subject) DO UPDATE
      SET code_prefix = EXCLUDED.code_prefix, grade = EXCLUDED.grade, name = EXCLUDED.name,
          updated_at = NOW(), updated_by_profile_id = EXCLUDED.updated_by_profile_id
    RETURNING id INTO v_course_id;
    v_before := jsonb_build_object('themes', 0, 'outcomes', 0);
  END IF;

  FOR v_theme IN SELECT * FROM jsonb_array_elements(p_course->'themes') LOOP
    v_theme_ord := (v_theme->>'ord')::SMALLINT;
    INSERT INTO public.curriculum_themes (course_id, ord, name, hours, active)
    VALUES (v_course_id, v_theme_ord, btrim(v_theme->>'name'), NULLIF(v_theme->>'hours', '')::SMALLINT, TRUE)
    ON CONFLICT (course_id, ord) DO UPDATE
      SET name = EXCLUDED.name, hours = EXCLUDED.hours, active = TRUE
    RETURNING id INTO v_theme_id;
    v_theme_ids := v_theme_ids || v_theme_id;

    FOR v_outcome IN SELECT * FROM jsonb_array_elements(COALESCE(v_theme->'outcomes', '[]'::JSONB)) LOOP
      v_code := upper(btrim(v_outcome->>'code'));
      -- Kod dersin ön eki, sınıfı ve temanın sırasıyla başlamalı.
      IF v_code NOT LIKE v_prefix || '.' || v_grade || '.' || v_theme_ord || '.%' THEN
        RAISE EXCEPTION 'Çıktı kodu % bu temaya ait değil (% . % . % . … bekleniyor)', v_code, v_prefix, v_grade, v_theme_ord;
      END IF;
      INSERT INTO public.curriculum_outcomes (theme_id, code, ord, text, process_items, active)
      VALUES (v_theme_id, v_code, (v_outcome->>'ord')::SMALLINT, NULLIF(btrim(v_outcome->>'text'), ''),
              COALESCE(v_outcome->'process_items', '[]'::JSONB), TRUE)
      ON CONFLICT (code) DO UPDATE
        SET theme_id = EXCLUDED.theme_id, ord = EXCLUDED.ord, text = EXCLUDED.text,
            process_items = EXCLUDED.process_items, active = TRUE;
      v_codes := v_codes || v_code;
    END LOOP;
  END LOOP;

  -- Gönderilmeyenler pasife.
  UPDATE public.curriculum_outcomes o SET active = FALSE
  FROM public.curriculum_themes t
  WHERE o.theme_id = t.id AND t.course_id = v_course_id AND NOT (o.code = ANY (v_codes));
  UPDATE public.curriculum_themes SET active = FALSE
  WHERE course_id = v_course_id AND NOT (id = ANY (v_theme_ids));

  PERFORM public.record_admin_action(
    'curriculum.save', NULL, v_course_id, p_reason,
    v_before,
    jsonb_build_object('themes', COALESCE(array_length(v_theme_ids, 1), 0), 'outcomes', COALESCE(array_length(v_codes, 1), 0))
  );
  RETURN v_course_id;
END;
$fn$;
REVOKE ALL ON FUNCTION public.admin_save_curriculum_course(TEXT, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_save_curriculum_course(TEXT, JSONB) TO authenticated;


-- ------------------------------------------------------------
-- Tohum: 10. Sınıf Matematik · 1. Tema (Müfredat Mantığı sayfası).
-- Çıktı metinleri boş: yönetici TYMM'den yapıştırarak doldurur. Yeniden
-- çalıştırma yöneticinin girdiğini ezmez (ON CONFLICT DO NOTHING).
-- ------------------------------------------------------------
INSERT INTO public.curriculum_courses (level_exam, subject, code_prefix, grade, name)
VALUES ('10. Sınıf', 'Matematik', 'MAT', 10, '10. Sınıf Matematik')
ON CONFLICT (program, level_exam, subject) DO NOTHING;

INSERT INTO public.curriculum_themes (course_id, ord, name, hours)
SELECT id, 1, 'Geometrik Şekiller', 36 FROM public.curriculum_courses
WHERE program = 'Türkiye Yüzyılı Maarif Modeli' AND level_exam = '10. Sınıf' AND subject = 'Matematik'
ON CONFLICT (course_id, ord) DO NOTHING;

INSERT INTO public.curriculum_outcomes (theme_id, code, ord)
SELECT t.id, v.code, v.ord
FROM public.curriculum_themes t
JOIN public.curriculum_courses c ON c.id = t.course_id
CROSS JOIN (VALUES ('MAT.10.1.1', 1), ('MAT.10.1.2', 2), ('MAT.10.1.3', 3), ('MAT.10.1.4', 4)) AS v(code, ord)
WHERE c.level_exam = '10. Sınıf' AND c.subject = 'Matematik' AND t.ord = 1
ON CONFLICT (code) DO NOTHING;


DO $dogrulama$
BEGIN
  IF (SELECT COUNT(*) FROM public.curriculum_outcomes WHERE code LIKE 'MAT.10.1.%') < 4 THEN
    RAISE EXCEPTION '186 DOĞRULAMA: 10. sınıf Matematik 1. tema çıktıları eklenmedi.';
  END IF;
  IF has_table_privilege('authenticated', 'public.curriculum_outcomes', 'INSERT')
     OR has_table_privilege('anon', 'public.curriculum_outcomes', 'SELECT') THEN
    RAISE EXCEPTION '186 DOĞRULAMA: katalog yetkileri yanlış.';
  END IF;
  RAISE NOTICE '186: müfredat kataloğu hazır.';
END;
$dogrulama$;
