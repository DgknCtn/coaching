-- ============================================================
-- 173 — Konu eşlemesinde iz (İz Revize 3.0 · Ekran 6)
--
-- book_section_topics (043) yalnız created_at tutuyordu: eşlemeyi kimin,
-- elle mi toplu öneriden mi eklediği bilinmiyordu. Sonuç sayfasının konu
-- tablosu bu eşlemeye dayandığı için yanlış eşlemenin kaynağı
-- izlenebilmeli.
--
--   created_by_profile_id  eşlemeyi ekleyen (eski kayıtlarda NULL)
--   source                 manual | bulk | import | split (eski: NULL)
--
-- set_book_section_topics artık listeyi silip yeniden YAZMIYOR: yalnız
-- çıkarılanı siler, yeni olanı ekler. Böylece değişmeyen eşlemenin ilk
-- yazarı ve kaynağı korunur. Her değişiklik denetim kaydına düşer.
-- ============================================================

ALTER TABLE public.book_section_topics
  ADD COLUMN IF NOT EXISTS created_by_profile_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS source TEXT;

ALTER TABLE public.book_section_topics DROP CONSTRAINT IF EXISTS book_section_topics_source_check;
ALTER TABLE public.book_section_topics ADD CONSTRAINT book_section_topics_source_check
  CHECK (source IS NULL OR source IN ('manual', 'bulk', 'import', 'split'));

DROP FUNCTION IF EXISTS public.set_book_section_topics(UUID, UUID[]);

CREATE OR REPLACE FUNCTION public.set_book_section_topics(
  p_section_id UUID,
  p_topic_ids  UUID[] DEFAULT ARRAY[]::UUID[],
  p_source     TEXT DEFAULT 'manual'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_workspace_id UUID;
  v_book_id      UUID;
  v_primary      UUID;
  v_ids          UUID[] := COALESCE(p_topic_ids, ARRAY[]::UUID[]);
  v_added        UUID[];
  v_removed      UUID[];
BEGIN
  SELECT workspace_id, book_id INTO v_workspace_id, v_book_id
  FROM public.book_sections WHERE id = p_section_id;
  IF v_workspace_id IS NULL THEN RAISE EXCEPTION 'Bölüm bulunamadı'; END IF;

  IF NOT public.has_workspace_role(v_workspace_id, ARRAY['owner', 'teacher']) THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;
  IF p_source NOT IN ('manual', 'bulk') THEN
    RAISE EXCEPTION 'Geçersiz eşleme kaynağı';
  END IF;

  IF EXISTS (
    SELECT 1 FROM unnest(v_ids) AS wanted(id)
    WHERE NOT EXISTS (
      SELECT 1 FROM public.topics t WHERE t.id = wanted.id AND t.workspace_id = v_workspace_id
    )
  ) THEN
    RAISE EXCEPTION 'Konu bulunamadı';
  END IF;

  SELECT COALESCE(array_agg(topic_id), ARRAY[]::UUID[]) INTO v_removed
    FROM public.book_section_topics
   WHERE section_id = p_section_id AND NOT (topic_id = ANY (v_ids));
  SELECT COALESCE(array_agg(w.id), ARRAY[]::UUID[]) INTO v_added
    FROM unnest(v_ids) AS w(id)
   WHERE NOT EXISTS (SELECT 1 FROM public.book_section_topics x WHERE x.section_id = p_section_id AND x.topic_id = w.id);

  DELETE FROM public.book_section_topics
   WHERE section_id = p_section_id AND topic_id = ANY (v_removed);

  INSERT INTO public.book_section_topics (workspace_id, section_id, topic_id, sort_order, created_by_profile_id, source)
  SELECT v_workspace_id, p_section_id, t.id, t.ord, public.current_profile_id(), p_source
    FROM unnest(v_ids) WITH ORDINALITY AS t(id, ord)
   WHERE t.id = ANY (v_added)
  ON CONFLICT (section_id, topic_id) DO NOTHING;

  -- Sıra, öğretmenin verdiği listeyle aynı olsun (birincil = ilk eleman).
  UPDATE public.book_section_topics x
     SET sort_order = t.ord
    FROM unnest(v_ids) WITH ORDINALITY AS t(id, ord)
   WHERE x.section_id = p_section_id AND x.topic_id = t.id AND x.sort_order IS DISTINCT FROM t.ord;

  v_primary := v_ids[1];
  -- 040 uyumu: birincil eşleme kolonu listenin ilk elemanıyla senkron.
  UPDATE public.book_sections
     SET topic_id = v_primary, updated_at = NOW()
   WHERE id = p_section_id AND topic_id IS DISTINCT FROM v_primary;

  IF array_length(v_added, 1) > 0 OR array_length(v_removed, 1) > 0 THEN
    PERFORM public.log_audit_event(
      v_workspace_id, 'book.topic_map', 'book_section', p_section_id,
      jsonb_build_object('book_id', v_book_id, 'source', p_source, 'added', to_jsonb(v_added), 'removed', to_jsonb(v_removed))
    );
  END IF;

  RETURN jsonb_build_object(
    'section_id', p_section_id,
    'topic_count', COALESCE(array_length(v_ids, 1), 0),
    'primary_topic_id', v_primary
  );
END;
$fn$;

REVOKE ALL ON FUNCTION public.set_book_section_topics(UUID, UUID[], TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_book_section_topics(UUID, UUID[], TEXT) TO authenticated, service_role;

DO $dogrula$
BEGIN
  IF has_function_privilege('anon', 'public.set_book_section_topics(uuid, uuid[], text)', 'EXECUTE') THEN
    RAISE EXCEPTION '173 DOĞRULAMA: set_book_section_topics anon''a açık.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'book_section_topics' AND column_name = 'source'
  ) THEN
    RAISE EXCEPTION '173 DOĞRULAMA: source sütunu eklenemedi.';
  END IF;
END
$dogrula$;
