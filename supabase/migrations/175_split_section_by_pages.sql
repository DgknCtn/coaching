-- ============================================================
-- 175 — Bölümü sayfa aralığına bölmek (İz Revize 3.0 · Ekran 5)
--
-- SORUN: eşleme bölüm düzeyinde. Kitabın bir bölümü iki konu taşıyorsa
-- (Parkur B1: trigonometri + sinüs-kosinüs) konulardan biri konu
-- tablosunda kayboluyor ya da sayfalar iki konuda birden sayılıyor.
--
-- ÇÖZÜM: sayfa takipli kitapta bir bölüm, adı kitaptaki gibi kalarak alt
-- bölümlere ayrılır: sayfa aralığı + müfredat konusu.
--
-- KRİTİK KURAL — GEÇMİŞ KAYBOLMAZ: sayfa takipli kitapta her sayfa bir
-- book_tests satırıdır (022). Ödev (homework_items.book_test_id) ve onay
-- (test_completions.book_test_id) bölüme değil SAYFA SATIRINA bağlı. Bu
-- fonksiyon sayfa satırlarını SİLMEZ, kimliği değişmeden alt bölümlere
-- TAŞIR. Yalnız kopya tutan yerler güncellenir:
--   homework_items.section_id                 taşınan sayfanın yeni bölümü
--   student_book_targets.scope_data.section_ids  ana bölüm seçiliyse alt
--                                             bölümler de eklenir
--   book_section_topics                       alt bölümlere yazılır
--                                             (source='split'); ana bölümün
--                                             eşlemesi kaldırılır
--
-- 061/076'NIN YASAĞI KORUNUR: "sayfa kaynağında alt bölüm açılamaz"
-- kuralının amacı ikinci bir ilerleme sayacını önlemek. Bölme yeni birim
-- üretmez, mevcut sayfaları gruplar; sayaç tek kalır. add_book_subsection
-- yasağı aynen yerinde.
--
-- Parçalar bölümün sayfalarını BOŞLUKSUZ ve ÇAKIŞMASIZ kaplamalı; ya hepsi
-- olur ya hiçbiri (tek işlem).
-- ============================================================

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

-- Önizleme: bölmeden ÖNCE "bu bölümden verilmiş N ödev ve M onaylı sayfa"
-- öğretmene gösterilir. Yalnız okur.
CREATE OR REPLACE FUNCTION public.section_split_preview(p_section_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_ws UUID;
  v_result JSONB;
BEGIN
  SELECT workspace_id INTO v_ws FROM public.book_sections WHERE id = p_section_id;
  IF v_ws IS NULL THEN RAISE EXCEPTION 'Bölüm bulunamadı'; END IF;
  IF NOT public.has_workspace_role(v_ws, ARRAY['owner', 'teacher']) THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;
  SELECT jsonb_build_object(
    'first_page', (SELECT MIN(page_start) FROM public.book_tests WHERE section_id = p_section_id),
    'last_page',  (SELECT MAX(page_start) FROM public.book_tests WHERE section_id = p_section_id),
    'batches',    (SELECT COUNT(DISTINCT hi.homework_batch_id) FROM public.homework_items hi WHERE hi.section_id = p_section_id),
    'completed_units', (
      SELECT COUNT(*) FROM public.test_completions tc
        JOIN public.book_tests bt ON bt.id = tc.book_test_id
       WHERE bt.section_id = p_section_id AND tc.status = 'active'
    )
  ) INTO v_result;
  RETURN v_result;
END;
$fn$;

REVOKE ALL ON FUNCTION public.section_split_preview(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.section_split_preview(UUID) TO authenticated, service_role;

DO $dogrula$
BEGIN
  IF has_function_privilege('anon', 'public.split_section_by_pages(uuid, jsonb)', 'EXECUTE') THEN
    RAISE EXCEPTION '175 DOĞRULAMA: split_section_by_pages anon''a açık.';
  END IF;
  IF pg_get_functiondef('public.split_section_by_pages(uuid, jsonb)'::regprocedure) ~* 'DELETE FROM public\.book_tests' THEN
    RAISE EXCEPTION '175 DOĞRULAMA: bölme sayfa satırı silmemeli.';
  END IF;
END
$dogrula$;
