-- ============================================================
-- 187 — Kitap sayfa aralığı → resmî müfredat (Müfredat Mantığı, 07.12.2026)
--
-- Bir kitap bölümü (ya da bölmeyle oluşan sayfa aralığı) katalogda TEK
-- bir düğüme bağlanır: tema her zaman, öğrenme çıktısı isteğe bağlı.
-- Çıktısız bağ "tema artığı"dır: karma testler, genel tekrarlar. Böylece
-- temaya giren hiçbir sayfa açıkta kalmaz (zorunlu değil; kitap
-- düzenleme ekranı eşlenmemiş sayfaları gösterir).
--
-- MİRAS: alt bölümün kendi bağı yoksa üst bölümünkü geçerli. Kural tek
-- yerde: packages/shared/src/curriculum-coverage.ts.
--
-- KONU EŞLEMESİ (book_section_topics) OLDUĞU GİBİ KALIR: akış ve koruma
-- havuzu onu okuyor. Bu tablo onun yanında, resmî katmanı taşır.
--
-- KOPYA: katalog kimlikleri global olduğundan _copy_book_tree eşlemeyi
-- kütüphane → koç, koç → kütüphane ve yeni baskı kopyalarında da taşır.
-- Fonksiyonun gövdesi 069'dakiyle BİREBİR aynı, yalnız iki eşleme satırı
-- eklendi; bölme (175) için de aynısı.
--
-- GERİ ALMA: 069'daki _copy_book_tree ile 175'teki split_section_by_pages
--            yeniden çalıştırılır; DROP FUNCTION set_section_curriculum,
--            _check_curriculum_node; DROP TABLE book_section_curriculum.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.book_section_curriculum (
  section_id             UUID PRIMARY KEY REFERENCES public.book_sections(id) ON DELETE CASCADE,
  workspace_id           UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  book_id                UUID NOT NULL REFERENCES public.books(id) ON DELETE CASCADE,
  theme_id               UUID NOT NULL REFERENCES public.curriculum_themes(id) ON DELETE RESTRICT,
  outcome_id             UUID REFERENCES public.curriculum_outcomes(id) ON DELETE RESTRICT,
  source                 TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'split', 'copy', 'suggest')),
  created_by_profile_id  UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bsc_book ON public.book_section_curriculum (book_id);
CREATE INDEX IF NOT EXISTS idx_bsc_theme ON public.book_section_curriculum (theme_id);
CREATE INDEX IF NOT EXISTS idx_bsc_outcome ON public.book_section_curriculum (outcome_id) WHERE outcome_id IS NOT NULL;

ALTER TABLE public.book_section_curriculum ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.book_section_curriculum FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.book_section_curriculum TO authenticated, service_role;

-- Bölümü görebilen eşlemesini de görür (book_sections RLS'i: öğretmen,
-- atanmış öğrenci/veli, onaylı kütüphane kitabı). Yazma yalnız RPC ile.
DROP POLICY IF EXISTS book_section_curriculum_select ON public.book_section_curriculum;
CREATE POLICY book_section_curriculum_select ON public.book_section_curriculum
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.book_sections s WHERE s.id = section_id));


-- Düğüm denetimi: tema etkin olmalı; çıktı verildiyse o temaya ait olmalı.
CREATE OR REPLACE FUNCTION public._check_curriculum_node(p_theme_id UUID, p_outcome_id UUID)
RETURNS VOID
LANGUAGE plpgsql STABLE
SET search_path = public, pg_temp
AS $fn$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.curriculum_themes WHERE id = p_theme_id) THEN
    RAISE EXCEPTION 'Müfredat teması bulunamadı';
  END IF;
  IF p_outcome_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.curriculum_outcomes WHERE id = p_outcome_id AND theme_id = p_theme_id
  ) THEN
    RAISE EXCEPTION 'Öğrenme çıktısı bu temaya ait değil';
  END IF;
END;
$fn$;
REVOKE ALL ON FUNCTION public._check_curriculum_node(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public._check_curriculum_node(UUID, UUID) TO authenticated, service_role;


-- Bölümü bir düğüme bağla; tema NULL → bağı kaldır.
CREATE OR REPLACE FUNCTION public.set_section_curriculum(
  p_section_id UUID,
  p_theme_id   UUID,
  p_outcome_id UUID DEFAULT NULL,
  p_source     TEXT DEFAULT 'manual'
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_ws   UUID;
  v_book UUID;
BEGIN
  SELECT workspace_id, book_id INTO v_ws, v_book FROM public.book_sections WHERE id = p_section_id;
  IF v_ws IS NULL THEN RAISE EXCEPTION 'Bölüm bulunamadı'; END IF;
  IF NOT public.has_workspace_role(v_ws, ARRAY['owner', 'teacher']) THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;
  IF p_source NOT IN ('manual', 'suggest') THEN
    RAISE EXCEPTION 'Geçersiz kaynak';
  END IF;

  IF p_theme_id IS NULL THEN
    DELETE FROM public.book_section_curriculum WHERE section_id = p_section_id;
    RETURN;
  END IF;

  PERFORM public._check_curriculum_node(p_theme_id, p_outcome_id);
  INSERT INTO public.book_section_curriculum (section_id, workspace_id, book_id, theme_id, outcome_id, source, created_by_profile_id)
  VALUES (p_section_id, v_ws, v_book, p_theme_id, p_outcome_id, p_source, public.current_profile_id())
  ON CONFLICT (section_id) DO UPDATE
    SET theme_id = EXCLUDED.theme_id, outcome_id = EXCLUDED.outcome_id, source = EXCLUDED.source,
        created_by_profile_id = EXCLUDED.created_by_profile_id, created_at = NOW();
END;
$fn$;
REVOKE ALL ON FUNCTION public.set_section_curriculum(UUID, UUID, UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_section_curriculum(UUID, UUID, UUID, TEXT) TO authenticated, service_role;


-- ------------------------------------------------------------
-- _copy_book_tree — 069 gövdesi + müfredat eşlemesinin kopyası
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


-- ------------------------------------------------------------
-- split_section_by_pages — 175 gövdesi + parça başına müfredat düğümü
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.split_section_by_pages(p_section_id UUID, p_parts JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_ws        UUID;
  v_book      UUID;
  v_parent    UUID;
  v_tracking  TEXT;
  v_min       INT;
  v_max       INT;
  v_expect    INT;
  v_count     INT;
  v_part      JSONB;
  v_ord       INT := 0;
  v_start     INT;
  v_end       INT;
  v_title     TEXT;
  v_topics    UUID[];
  v_new       UUID;
  v_created   UUID[] := ARRAY[]::UUID[];
  v_units     INT := 0;
  v_items     INT := 0;
  v_n         INT;
BEGIN
  SELECT s.workspace_id, s.book_id, s.parent_section_id, b.tracking_mode
    INTO v_ws, v_book, v_parent, v_tracking
    FROM public.book_sections s JOIN public.books b ON b.id = s.book_id
   WHERE s.id = p_section_id;
  IF v_ws IS NULL THEN RAISE EXCEPTION 'Bölüm bulunamadı'; END IF;
  IF NOT public.has_workspace_role(v_ws, ARRAY['owner', 'teacher']) THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;
  IF v_tracking IS DISTINCT FROM 'page' THEN
    RAISE EXCEPTION 'Sayfa aralığına bölme yalnız sayfa ile takip edilen kaynakta yapılır';
  END IF;
  IF v_parent IS NOT NULL THEN
    RAISE EXCEPTION 'Alt bölüm yeniden bölünemez';
  END IF;
  IF EXISTS (SELECT 1 FROM public.book_sections WHERE parent_section_id = p_section_id) THEN
    RAISE EXCEPTION 'Bu bölüm zaten alt bölümlere ayrılmış';
  END IF;

  IF jsonb_typeof(p_parts) <> 'array' OR jsonb_array_length(p_parts) NOT BETWEEN 2 AND 20 THEN
    RAISE EXCEPTION 'Bölüm en az 2, en çok 20 parçaya ayrılabilir';
  END IF;

  SELECT MIN(page_start), MAX(page_start), COUNT(*) INTO v_min, v_max, v_count
    FROM public.book_tests WHERE section_id = p_section_id;
  IF v_count = 0 OR v_min IS NULL THEN
    RAISE EXCEPTION 'Bölümde sayfa yok';
  END IF;

  -- Kapsama: parçalar sayfa sırasıyla, ilk sayfadan son sayfaya boşluksuz.
  v_expect := v_min;
  FOR v_part IN SELECT value FROM jsonb_array_elements(p_parts) ORDER BY (value->>'page_start')::INT LOOP
    v_start := (v_part->>'page_start')::INT;
    v_end   := (v_part->>'page_end')::INT;
    v_title := btrim(COALESCE(v_part->>'title', ''));
    IF v_title = '' OR char_length(v_title) > 200 THEN
      RAISE EXCEPTION 'Her alt bölümün bir adı olmalı';
    END IF;
    IF v_start IS NULL OR v_end IS NULL OR v_end < v_start THEN
      RAISE EXCEPTION 'Geçersiz sayfa aralığı: %', v_title;
    END IF;
    IF v_start <> v_expect THEN
      RAISE EXCEPTION 'Sayfa aralıkları boşluksuz ve çakışmasız olmalı (% sayfasından başlamalı)', v_expect;
    END IF;
    v_expect := v_end + 1;
  END LOOP;
  IF v_expect - 1 <> v_max THEN
    RAISE EXCEPTION 'Son alt bölüm % sayfasında bitmeli', v_max;
  END IF;

  FOR v_part IN SELECT value FROM jsonb_array_elements(p_parts) ORDER BY (value->>'page_start')::INT LOOP
    v_ord   := v_ord + 1;
    v_start := (v_part->>'page_start')::INT;
    v_end   := (v_part->>'page_end')::INT;
    v_title := btrim(v_part->>'title');
    SELECT COALESCE(array_agg(x::UUID), ARRAY[]::UUID[]) INTO v_topics
      FROM jsonb_array_elements_text(COALESCE(v_part->'topic_ids', '[]'::JSONB)) AS x;
    IF EXISTS (
      SELECT 1 FROM unnest(v_topics) AS t(id)
       WHERE NOT EXISTS (SELECT 1 FROM public.topics tp WHERE tp.id = t.id AND tp.workspace_id = v_ws)
    ) THEN
      RAISE EXCEPTION 'Konu bulunamadı';
    END IF;

    INSERT INTO public.book_sections (workspace_id, book_id, title, order_index, parent_section_id, page_start, page_end, topic_id)
    VALUES (v_ws, v_book, v_title, v_ord, p_section_id, v_start, v_end, v_topics[1])
    RETURNING id INTO v_new;
    v_created := v_created || v_new;

    -- Sayfa satırları taşınır; kimlikleri (ve bağlı ödev/onaylar) aynı kalır.
    UPDATE public.book_tests
       SET section_id = v_new, updated_at = NOW()
     WHERE section_id = p_section_id AND page_start BETWEEN v_start AND v_end;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_units := v_units + v_n;

    UPDATE public.homework_items hi
       SET section_id = v_new
      FROM public.book_tests bt
     WHERE bt.id = hi.book_test_id AND bt.section_id = v_new AND hi.section_id = p_section_id;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_items := v_items + v_n;

    INSERT INTO public.book_section_topics (workspace_id, section_id, topic_id, sort_order, created_by_profile_id, source)
    SELECT v_ws, v_new, t.id, t.ord, public.current_profile_id(), 'split'
      FROM unnest(v_topics) WITH ORDINALITY AS t(id, ord)
    ON CONFLICT (section_id, topic_id) DO NOTHING;

    -- Müfredat (187): parça bir çıktıya ya da temaya bağlanabilir.
    -- Verilmezse ana bölümün eşlemesini miras alır (o silinmez).
    IF NULLIF(v_part->>'theme_id', '') IS NOT NULL THEN
      PERFORM public._check_curriculum_node((v_part->>'theme_id')::UUID, NULLIF(v_part->>'outcome_id', '')::UUID);
      INSERT INTO public.book_section_curriculum (section_id, workspace_id, book_id, theme_id, outcome_id, source, created_by_profile_id)
      VALUES (v_new, v_ws, v_book, (v_part->>'theme_id')::UUID, NULLIF(v_part->>'outcome_id', '')::UUID, 'split', public.current_profile_id())
      ON CONFLICT (section_id) DO UPDATE SET theme_id = EXCLUDED.theme_id, outcome_id = EXCLUDED.outcome_id, source = 'split';
    END IF;
  END LOOP;

  IF EXISTS (SELECT 1 FROM public.book_tests WHERE section_id = p_section_id) THEN
    RAISE EXCEPTION 'Bazı sayfalar hiçbir alt bölüme düşmedi';
  END IF;

  -- Ana bölüm artık kapsayıcı: eşlemesi alt bölümlere geçti.
  DELETE FROM public.book_section_topics WHERE section_id = p_section_id;
  UPDATE public.book_sections SET topic_id = NULL, updated_at = NOW() WHERE id = p_section_id;

  -- Kaynak Planı hedefinde ana bölüm seçiliyse alt bölümler de seçili olur.
  UPDATE public.student_book_targets t
     SET scope_data = jsonb_set(
           t.scope_data, '{section_ids}',
           (t.scope_data->'section_ids') || to_jsonb(v_created)
         ),
         updated_at = NOW()
   WHERE t.scope_type = 'sections'
     AND t.scope_data->'section_ids' ? p_section_id::TEXT;

  PERFORM public.log_audit_event(
    v_ws, 'book.section_split', 'book_section', p_section_id,
    jsonb_build_object('book_id', v_book, 'parts', jsonb_array_length(p_parts), 'units', v_units, 'homework_items', v_items)
  );

  RETURN jsonb_build_object('created', to_jsonb(v_created), 'units', v_units, 'homework_items', v_items);
END;
$fn$;

REVOKE ALL ON FUNCTION public.split_section_by_pages(UUID, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.split_section_by_pages(UUID, JSONB) TO authenticated, service_role;


DO $dogrulama$
BEGIN
  IF pg_get_functiondef('public._copy_book_tree(uuid,uuid,uuid,text,integer,uuid,text)'::regprocedure) NOT LIKE '%book_section_curriculum%' THEN
    RAISE EXCEPTION '187 DOĞRULAMA: kopya müfredat eşlemesini taşımıyor.';
  END IF;
  IF has_function_privilege('authenticated', 'public._copy_book_tree(uuid,uuid,uuid,text,integer,uuid,text)', 'EXECUTE') THEN
    RAISE EXCEPTION '187 DOĞRULAMA: _copy_book_tree istemciye açıldı.';
  END IF;
  IF has_table_privilege('authenticated', 'public.book_section_curriculum', 'INSERT') THEN
    RAISE EXCEPTION '187 DOĞRULAMA: eşleme tablosu doğrudan yazılabiliyor.';
  END IF;
  RAISE NOTICE '187: kitap sayfaları müfredata bağlanabilir.';
END;
$dogrulama$;
