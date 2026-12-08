-- ============================================================
-- 190 — Kitap SAYFA ARALIĞI → resmî müfredat (Müfredat Mantığı, 08.12.2026)
--
-- Belgedeki kitap girişi: "Bu kitabın hangi sayfaları temaya giriyor?"
-- (Parkur sf. 2-97) ve "Hangi aralık hangi öğrenme çıktısına hizmet
-- ediyor?" (sf. 22-27 → MAT.10.1.4). Kalan sayfalar tema genelidir.
--
-- BÖLÜM YAPISI DEĞİŞMEZ: kitabın içindekiler olduğu gibi kalır (kitabın
-- dili kitabın içinde). Aralıklar kitap düzeyinde ayrı tabloda durur.
--
-- ÖNCELİK: sayfa bir aralığa düşüyorsa onun bağı; düşmüyorsa bölüm bağı
-- (187, üst bölümden miras). Kural tek yerde: packages/shared/src/
-- curriculum-coverage.ts (nodeForUnit).
--
-- Bir kitap + tema için aralıklar tek seferde yazılır (set_book_page_
-- curriculum): kapsam boşluksuz bölünür, çıktı aralıkları çakışmaz.
--
-- GERİ ALMA: 187'deki _copy_book_tree yeniden çalıştırılır;
--            DROP FUNCTION set_book_page_curriculum; DROP TABLE book_page_curriculum.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.book_page_curriculum (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id           UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  book_id                UUID NOT NULL REFERENCES public.books(id) ON DELETE CASCADE,
  page_start             INTEGER NOT NULL CHECK (page_start >= 1),
  page_end               INTEGER NOT NULL,
  theme_id               UUID NOT NULL REFERENCES public.curriculum_themes(id) ON DELETE RESTRICT,
  outcome_id             UUID REFERENCES public.curriculum_outcomes(id) ON DELETE RESTRICT,
  created_by_profile_id  UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (page_end >= page_start AND page_end - page_start < 5000)
);
CREATE INDEX IF NOT EXISTS idx_bpc_book ON public.book_page_curriculum (book_id, page_start);
CREATE INDEX IF NOT EXISTS idx_bpc_theme ON public.book_page_curriculum (theme_id);

ALTER TABLE public.book_page_curriculum ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.book_page_curriculum FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.book_page_curriculum TO authenticated, service_role;

-- Kitabı görebilen aralıklarını da görür (books RLS'i). Yazma yalnız RPC.
DROP POLICY IF EXISTS book_page_curriculum_select ON public.book_page_curriculum;
CREATE POLICY book_page_curriculum_select ON public.book_page_curriculum
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.books b WHERE b.id = book_id));


-- Bir kitabın bir temadaki aralıkları tamamen yeniden yazılır.
-- p_ranges = [{"start":2,"end":21,"outcome_id":"…"}, {"start":74,"end":97,"outcome_id":null}]
-- Boş dizi: o temanın aralıkları silinir.
CREATE OR REPLACE FUNCTION public.set_book_page_curriculum(p_book_id UUID, p_theme_id UUID, p_ranges JSONB)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_ws    UUID;
  v_r     JSONB;
  v_s     INTEGER;
  v_e     INTEGER;
  v_prev  INTEGER := 0;
  v_n     INTEGER := 0;
BEGIN
  SELECT workspace_id INTO v_ws FROM public.books WHERE id = p_book_id;
  IF v_ws IS NULL THEN RAISE EXCEPTION 'Kitap bulunamadı'; END IF;
  IF NOT public.has_workspace_role(v_ws, ARRAY['owner', 'teacher']) THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;
  IF p_ranges IS NULL OR jsonb_typeof(p_ranges) <> 'array' OR jsonb_array_length(p_ranges) > 200 THEN
    RAISE EXCEPTION 'En çok 200 aralık';
  END IF;

  DELETE FROM public.book_page_curriculum WHERE book_id = p_book_id AND theme_id = p_theme_id;

  -- Sırayla, çakışmasız; çıktı bu temaya ait olmalı.
  FOR v_r IN SELECT value FROM jsonb_array_elements(p_ranges) ORDER BY (value->>'start')::INTEGER LOOP
    v_s := (v_r->>'start')::INTEGER;
    v_e := (v_r->>'end')::INTEGER;
    IF v_s IS NULL OR v_e IS NULL OR v_s < 1 OR v_e < v_s THEN
      RAISE EXCEPTION 'Geçersiz sayfa aralığı';
    END IF;
    IF v_s <= v_prev THEN
      RAISE EXCEPTION 'Sayfa aralıkları çakışıyor (sf. %)', v_s;
    END IF;
    PERFORM public._check_curriculum_node(p_theme_id, NULLIF(v_r->>'outcome_id', '')::UUID);
    INSERT INTO public.book_page_curriculum (workspace_id, book_id, page_start, page_end, theme_id, outcome_id, created_by_profile_id)
    VALUES (v_ws, p_book_id, v_s, v_e, p_theme_id, NULLIF(v_r->>'outcome_id', '')::UUID, public.current_profile_id());
    v_prev := v_e;
    v_n := v_n + 1;
  END LOOP;

  -- Başka bir temanın aralığıyla çakışma da olmaz.
  IF EXISTS (
    SELECT 1 FROM public.book_page_curriculum a
    JOIN public.book_page_curriculum b ON b.book_id = a.book_id AND b.id <> a.id
    WHERE a.book_id = p_book_id AND a.theme_id = p_theme_id AND b.theme_id <> p_theme_id
      AND a.page_start <= b.page_end AND b.page_start <= a.page_end
  ) THEN
    RAISE EXCEPTION 'Bu sayfalar başka bir temaya bağlı';
  END IF;
  RETURN v_n;
END;
$fn$;
REVOKE ALL ON FUNCTION public.set_book_page_curriculum(UUID, UUID, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_book_page_curriculum(UUID, UUID, JSONB) TO authenticated, service_role;


-- ------------------------------------------------------------
-- _copy_book_tree — 187 gövdesi + sayfa aralıklarının kopyası
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._copy_book_tree(
  p_book_id             UUID,
  p_target_workspace_id UUID,
  p_term_id             UUID    DEFAULT NULL,
  p_title               TEXT    DEFAULT NULL,
  p_edition_year        INTEGER DEFAULT NULL,
  p_library_source      UUID    DEFAULT NULL,
  p_library_status      TEXT    DEFAULT 'none'
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_src          public.books%ROWTYPE;
  v_new_book_id  UUID;
  v_cross        BOOLEAN;
  v_part         RECORD;
  v_section      RECORD;
  v_new_section  UUID;
  v_new_part     UUID;
  v_part_map     JSONB := '{}'::JSONB;
  v_section_map  JSONB := '{}'::JSONB;
BEGIN
  SELECT * INTO v_src FROM public.books WHERE id = p_book_id;
  IF v_src.id IS NULL THEN RAISE EXCEPTION 'Kitap bulunamadı'; END IF;

  v_cross := v_src.workspace_id IS DISTINCT FROM p_target_workspace_id;

  INSERT INTO public.books (
    workspace_id, academic_term_id, title, subject, publisher,
    exam_type, level_exam, edition_year, description,
    tracking_mode, video_mode, video_url,
    curriculum_program, resource_type, structure_kind,
    created_by_profile_id, library_source_book_id, library_status
  ) VALUES (
    p_target_workspace_id,
    p_term_id,
    COALESCE(NULLIF(TRIM(COALESCE(p_title, '')), ''), v_src.title),
    v_src.subject, v_src.publisher,
    v_src.exam_type, v_src.level_exam,
    COALESCE(p_edition_year, v_src.edition_year),
    v_src.description,
    v_src.tracking_mode, v_src.video_mode, v_src.video_url,
    v_src.curriculum_program, v_src.resource_type, v_src.structure_kind,
    public.current_profile_id(), p_library_source, p_library_status
  ) RETURNING id INTO v_new_book_id;

  -- Sayfa aralığı → müfredat (190): kitap düzeyinde, bölümden bağımsız;
  -- katalog kimlikleri global olduğu için her kopyada taşınır.
  INSERT INTO public.book_page_curriculum (workspace_id, book_id, page_start, page_end, theme_id, outcome_id, created_by_profile_id)
  SELECT p_target_workspace_id, v_new_book_id, bpc.page_start, bpc.page_end, bpc.theme_id, bpc.outcome_id, public.current_profile_id()
  FROM public.book_page_curriculum bpc
  WHERE bpc.book_id = p_book_id;

  -- Parçalar bölümlerden ÖNCE: bölüm satırı part_id'yi bilmek zorunda.
  FOR v_part IN
    SELECT * FROM public.book_parts
    WHERE book_id = p_book_id
    ORDER BY order_index
  LOOP
    INSERT INTO public.book_parts (workspace_id, book_id, title, order_index)
    VALUES (p_target_workspace_id, v_new_book_id, v_part.title, v_part.order_index)
    RETURNING id INTO v_new_part;

    v_part_map := v_part_map || jsonb_build_object(v_part.id::TEXT, v_new_part::TEXT);
  END LOOP;

  -- ============================================================
  -- 1. GEÇİŞ: üst düzey bölümler
  -- ============================================================
  FOR v_section IN
    SELECT * FROM public.book_sections
    WHERE book_id = p_book_id AND status = 'active' AND parent_section_id IS NULL
    ORDER BY order_index
  LOOP
    INSERT INTO public.book_sections (
      workspace_id, book_id, title, order_index, note, video_url,
      page_start, page_end, part_id, topic_id,
      group_label, theme_label, test_start, test_end
    )
    VALUES (
      p_target_workspace_id, v_new_book_id, v_section.title, v_section.order_index,
      v_section.note, v_section.video_url,
      v_section.page_start, v_section.page_end,
      NULLIF(v_part_map ->> v_section.part_id::TEXT, '')::UUID,
      CASE WHEN v_cross THEN NULL ELSE v_section.topic_id END,
      v_section.group_label, v_section.theme_label,
      v_section.test_start, v_section.test_end
    )
    RETURNING id INTO v_new_section;

    v_section_map := v_section_map || jsonb_build_object(v_section.id::TEXT, v_new_section::TEXT);

    INSERT INTO public.book_tests (workspace_id, book_id, section_id, title, order_index, page_start, page_end)
    SELECT p_target_workspace_id, v_new_book_id, v_new_section, bt.title, bt.order_index, bt.page_start, bt.page_end
    FROM public.book_tests bt
    WHERE bt.section_id = v_section.id AND bt.status = 'active';

    -- Müfredat eşlemesi (187): katalog kimlikleri global olduğu için
    -- alanlar arası kopyada da taşınır (konu bağlarının aksine).
    INSERT INTO public.book_section_curriculum (section_id, workspace_id, book_id, theme_id, outcome_id, source, created_by_profile_id)
    SELECT v_new_section, p_target_workspace_id, v_new_book_id, bsc.theme_id, bsc.outcome_id, 'copy', public.current_profile_id()
    FROM public.book_section_curriculum bsc
    WHERE bsc.section_id = v_section.id
    ON CONFLICT (section_id) DO NOTHING;

    IF NOT v_cross THEN
      INSERT INTO public.book_section_topics (workspace_id, section_id, topic_id, sort_order)
      SELECT p_target_workspace_id, v_new_section, bst.topic_id, bst.sort_order
      FROM public.book_section_topics bst
      WHERE bst.section_id = v_section.id
      ON CONFLICT (section_id, topic_id) DO NOTHING;
    END IF;
  END LOOP;

  -- ============================================================
  -- 2. GEÇİŞ: alt bölümler
  --
  -- Ebeveyni bu kitapta bulunamayan (ör. arşivlenmiş) alt bölüm ATLANIR:
  -- sahipsiz bir alt bölüm kopyada yetim satır olurdu.
  -- ============================================================
  FOR v_section IN
    SELECT * FROM public.book_sections
    WHERE book_id = p_book_id AND status = 'active' AND parent_section_id IS NOT NULL
    ORDER BY order_index
  LOOP
    IF (v_section_map ->> v_section.parent_section_id::TEXT) IS NULL THEN
      CONTINUE;
    END IF;

    INSERT INTO public.book_sections (
      workspace_id, book_id, title, order_index, note, video_url,
      page_start, page_end, part_id, topic_id,
      group_label, theme_label, test_start, test_end, parent_section_id
    )
    VALUES (
      p_target_workspace_id, v_new_book_id, v_section.title, v_section.order_index,
      v_section.note, v_section.video_url,
      v_section.page_start, v_section.page_end,
      NULLIF(v_part_map ->> v_section.part_id::TEXT, '')::UUID,
      CASE WHEN v_cross THEN NULL ELSE v_section.topic_id END,
      v_section.group_label, v_section.theme_label,
      v_section.test_start, v_section.test_end,
      (v_section_map ->> v_section.parent_section_id::TEXT)::UUID
    )
    RETURNING id INTO v_new_section;

    INSERT INTO public.book_tests (workspace_id, book_id, section_id, title, order_index, page_start, page_end)
    SELECT p_target_workspace_id, v_new_book_id, v_new_section, bt.title, bt.order_index, bt.page_start, bt.page_end
    FROM public.book_tests bt
    WHERE bt.section_id = v_section.id AND bt.status = 'active';

    -- Müfredat eşlemesi (187): katalog kimlikleri global olduğu için
    -- alanlar arası kopyada da taşınır (konu bağlarının aksine).
    INSERT INTO public.book_section_curriculum (section_id, workspace_id, book_id, theme_id, outcome_id, source, created_by_profile_id)
    SELECT v_new_section, p_target_workspace_id, v_new_book_id, bsc.theme_id, bsc.outcome_id, 'copy', public.current_profile_id()
    FROM public.book_section_curriculum bsc
    WHERE bsc.section_id = v_section.id
    ON CONFLICT (section_id) DO NOTHING;

    IF NOT v_cross THEN
      INSERT INTO public.book_section_topics (workspace_id, section_id, topic_id, sort_order)
      SELECT p_target_workspace_id, v_new_section, bst.topic_id, bst.sort_order
      FROM public.book_section_topics bst
      WHERE bst.section_id = v_section.id
      ON CONFLICT (section_id, topic_id) DO NOTHING;
    END IF;
  END LOOP;

  RETURN v_new_book_id;
END;
$fn$;

-- 163 (Y-01): iç yardımcı istemci rollerine kapalı kalır.
REVOKE ALL ON FUNCTION public._copy_book_tree(UUID, UUID, UUID, TEXT, INTEGER, UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._copy_book_tree(UUID, UUID, UUID, TEXT, INTEGER, UUID, TEXT) TO service_role;


DO $dogrulama$
BEGIN
  IF pg_get_functiondef('public._copy_book_tree(uuid,uuid,uuid,text,integer,uuid,text)'::regprocedure) NOT LIKE '%book_page_curriculum%' THEN
    RAISE EXCEPTION '190 DOĞRULAMA: kopya sayfa aralıklarını taşımıyor.';
  END IF;
  IF has_table_privilege('authenticated', 'public.book_page_curriculum', 'INSERT') THEN
    RAISE EXCEPTION '190 DOĞRULAMA: aralık tablosu doğrudan yazılabiliyor.';
  END IF;
  RAISE NOTICE '190: kitap sayfa aralıkları müfredata bağlanabilir.';
END;
$dogrulama$;
