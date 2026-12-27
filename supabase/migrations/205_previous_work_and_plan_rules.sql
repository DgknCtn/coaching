-- 205_previous_work_and_plan_rules (Revize 4.0, parça 1)
--
-- 1) ÖNCEDEN YAPILMIŞ iş: öğrencinin kitap atanmadan önce yaptığı sayfa/test.
--    test_completions.source = 'before_assignment'. Bitmiş sayılır ve yüzdeye
--    girer; konu teması, teslim günü ve başlangıç temposu SAYMAZ.
-- 2) mark_units_done_before: bu işareti koyan tek yol. Birim ödevdeyse ödevden
--    düşer (çalışma olarak tamamlanmaz, haftalık çalışmada görünmez).
-- 3) Bitmiş birim yeniden ödeve eklenemez: denetim artık kayıt anında da var
--    (devir ve geri alma bu kuralın dışında).
-- 4) tracking_mode='section' yazılmış ama birimlerinin TAMAMI "N. Test" olan
--    kitaplar 'test' olur; ekranlarda ve WhatsApp metninde "Bölüm 4" yerine
--    "Test 4" yazar. Birim, numara ve ilerleme kayıtları DEĞİŞMEZ.
--
-- Tekrar çalıştırılabilir. Mevcut öğrenci kayıtlarına dokunmaz.

BEGIN;

-- 1) Kaynak değeri ------------------------------------------------------------
ALTER TABLE public.test_completions DROP CONSTRAINT IF EXISTS test_completions_source_check;
ALTER TABLE public.test_completions
  ADD CONSTRAINT test_completions_source_check
  CHECK (source IN ('homework', 'teacher_manual', 'import', 'before_assignment'));

-- 2) Önceden yapılmış olarak işle ---------------------------------------------
CREATE OR REPLACE FUNCTION public.mark_units_done_before(
  p_student_book_assignment_id UUID,
  p_book_test_ids              UUID[]
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_sba        public.student_book_assignments%ROWTYPE;
  v_ids        UUID[];
  v_open_items UUID[];
  v_marked     INT := 0;
BEGIN
  SELECT * INTO v_sba FROM public.student_book_assignments WHERE id = p_student_book_assignment_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Kitap ataması bulunamadı'; END IF;
  IF NOT public.has_workspace_role(v_sba.workspace_id, ARRAY['owner', 'teacher']) THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;

  SELECT array_agg(DISTINCT u) INTO v_ids FROM unnest(COALESCE(p_book_test_ids, ARRAY[]::UUID[])) u;
  IF v_ids IS NULL THEN RETURN jsonb_build_object('completed', 0, 'skipped', 0); END IF;

  IF EXISTS (
    SELECT 1 FROM unnest(v_ids) u
    WHERE NOT EXISTS (SELECT 1 FROM public.book_tests bt WHERE bt.id = u AND bt.book_id = v_sba.book_id)
  ) THEN
    RAISE EXCEPTION 'Birim bu kitaba ait değil';
  END IF;

  SELECT array_agg(hi.id) INTO v_open_items
  FROM public.homework_items hi
  WHERE hi.student_book_assignment_id = v_sba.id
    AND hi.book_test_id = ANY(v_ids)
    AND hi.status IN ('pending', 'pending_approval');
  IF v_open_items IS NOT NULL THEN
    PERFORM public.release_homework_items(v_open_items, 'Önceden yapılmış');
  END IF;

  INSERT INTO public.test_completions (
    workspace_id, academic_term_id, student_id, student_book_assignment_id, book_test_id,
    completed_at, completed_by_profile_id, source, status
  )
  SELECT v_sba.workspace_id, v_sba.academic_term_id, v_sba.student_id, v_sba.id, u,
         NOW(), public.current_profile_id(), 'before_assignment', 'active'
  FROM unnest(v_ids) u
  ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS v_marked = ROW_COUNT;

  RETURN jsonb_build_object('completed', v_marked, 'skipped', cardinality(v_ids) - v_marked);
END;
$fn$;

REVOKE ALL ON FUNCTION public.mark_units_done_before(UUID, UUID[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_units_done_before(UUID, UUID[]) TO authenticated;

-- 3) Bitmiş birim yeniden ödeve eklenemez -------------------------------------
CREATE OR REPLACE FUNCTION public.reject_completed_homework_item()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.test_completions tc
    WHERE tc.student_book_assignment_id = NEW.student_book_assignment_id
      AND tc.book_test_id = NEW.book_test_id
      AND tc.status = 'active'
  ) THEN
    RAISE EXCEPTION 'Seçilen çalışmalardan biri bitmiş; yeniden ödeve eklenemez. Sepetten çıkarıp tekrar deneyin.';
  END IF;
  RETURN NEW;
END;
$fn$;

REVOKE ALL ON FUNCTION public.reject_completed_homework_item() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS reject_completed_item_insert ON public.homework_items;
CREATE TRIGGER reject_completed_item_insert
  BEFORE INSERT ON public.homework_items
  FOR EACH ROW
  WHEN (NEW.status = 'pending' AND NEW.carried_from_item_id IS NULL)
  EXECUTE FUNCTION public.reject_completed_homework_item();

DROP TRIGGER IF EXISTS reject_completed_item_reopen ON public.homework_items;
CREATE TRIGGER reject_completed_item_reopen
  BEFORE UPDATE OF status ON public.homework_items
  FOR EACH ROW
  WHEN (OLD.status = 'cancelled' AND NEW.status = 'pending')
  EXECUTE FUNCTION public.reject_completed_homework_item();

-- Önceden yapılmış iş, konuya "bugün dokunuldu" yazdırmaz ----------------------
CREATE OR REPLACE VIEW public.student_topic_contact_view
WITH (security_invoker = on) AS
WITH all_contacts AS (
  SELECT
    tc.workspace_id,
    tc.student_id,
    bs.topic_id,
    COALESCE(tc.studied_on, tc.completed_at::DATE) AS activity_date,
    'homework'::TEXT                               AS source_kind
  FROM public.test_completions tc
  JOIN public.book_tests    bt ON bt.id = tc.book_test_id
  JOIN public.book_sections bs ON bs.id = bt.section_id
  WHERE tc.status = 'active'
    AND tc.source <> 'before_assignment'
    AND bs.topic_id IS NOT NULL
  UNION ALL
  SELECT
    c.workspace_id,
    c.student_id,
    c.topic_id,
    c.activity_date,
    c.kind AS source_kind
  FROM public.topic_contacts c
),
ranked AS (
  SELECT
    a.*,
    ROW_NUMBER() OVER (
      PARTITION BY a.workspace_id, a.student_id, a.topic_id
      ORDER BY a.activity_date DESC
    ) AS rn,
    COUNT(*) OVER (PARTITION BY a.workspace_id, a.student_id, a.topic_id) AS total_contacts,
    COUNT(*) OVER (PARTITION BY a.workspace_id, a.student_id, a.topic_id, a.activity_date) AS day_contacts
  FROM all_contacts a
)
SELECT
  r.workspace_id,
  r.student_id,
  r.topic_id,
  r.activity_date  AS last_contact_date,
  r.source_kind    AS last_contact_source,
  r.total_contacts,
  r.day_contacts   AS last_contact_amount
FROM ranked r
WHERE r.rn = 1;

ALTER VIEW public.student_topic_contact_view SET (security_invoker = on);

-- Değerlendirme takviminin "son teslim" günü de önceden yapılmışı saymaz.
-- İşlevin geri kalanı aynen korunur.
DO $son_teslim$
DECLARE
  v_eski CONSTANT TEXT := 'tc.student_id = s.id AND tc.status = ''active'')';
  v_yeni CONSTANT TEXT := 'tc.student_id = s.id AND tc.status = ''active'' AND tc.source <> ''before_assignment'')';
  v_fn   REGPROCEDURE;
  v_def  TEXT;
BEGIN
  SELECT p.oid::regprocedure INTO STRICT v_fn
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'ensure_student_check_ins';
  v_def := pg_get_functiondef(v_fn);
  IF position(v_yeni IN v_def) = 0 THEN
    IF position(v_eski IN v_def) = 0 THEN
      RAISE EXCEPTION '205: ensure_student_check_ins beklenen tanımda değil.';
    END IF;
    EXECUTE replace(v_def, v_eski, v_yeni);
  END IF;
END;
$son_teslim$;

-- Kitap ilerlemesi görünümü: önceden yapılan sayısı (sona eklenen tek sütun) ---
CREATE OR REPLACE VIEW public.student_book_progress_view
WITH (security_invoker = on) AS
SELECT
  sba.workspace_id,
  sba.academic_term_id,
  sba.student_id,
  sba.id                                   AS student_book_assignment_id,
  sba.book_id,
  b.title                                  AS book_title,
  b.subject,
  b.exam_type,
  b.publisher,
  sba.start_date,
  sba.target_end_date,
  sba.status                               AS assignment_status,
  kt.aktif_test                            AS total_tests,
  tam.tamamlanan                           AS completed_tests,
  kt.aktif_test - tam.tamamlanan           AS remaining_tests,
  CASE
    WHEN kt.aktif_test = 0 THEN 0::NUMERIC
    ELSE round(tam.tamamlanan::NUMERIC / kt.aktif_test::NUMERIC * 100::NUMERIC)
  END                                      AS completion_percentage,
  b.tracking_mode,
  tam.onceden                              AS previous_tests
FROM public.student_book_assignments sba
JOIN public.books b ON b.id = sba.book_id
JOIN LATERAL (
  SELECT
    count(*) FILTER (WHERE bt.status = 'active') AS aktif_test,
    count(*)                                    AS tum_test
  FROM public.book_tests bt
  WHERE bt.book_id = sba.book_id
) kt ON kt.tum_test > 0
LEFT JOIN LATERAL (
  SELECT count(*) AS tamamlanan,
         count(*) FILTER (WHERE tc.source = 'before_assignment') AS onceden
  FROM public.test_completions tc
  JOIN public.book_tests bt2 ON bt2.id = tc.book_test_id
  WHERE tc.student_book_assignment_id = sba.id
    AND tc.status = 'active'
    AND bt2.book_id = sba.book_id
) tam ON true
WHERE sba.status = 'active';

-- 4) "Bölüm" yazan ama testle ilerleyen kitaplar ------------------------------
UPDATE public.books b
SET tracking_mode = 'test'
WHERE b.tracking_mode = 'section'
  AND EXISTS (SELECT 1 FROM public.book_tests t WHERE t.book_id = b.id)
  AND NOT EXISTS (SELECT 1 FROM public.book_tests t WHERE t.book_id = b.id AND t.title !~ '^\d+\. Test$');

DO $dogrula$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_class
    WHERE oid = 'public.student_topic_contact_view'::regclass AND reloptions @> ARRAY['security_invoker=on']
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_class
    WHERE oid = 'public.student_book_progress_view'::regclass AND reloptions @> ARRAY['security_invoker=on']
  ) THEN
    RAISE EXCEPTION '205 DOĞRULAMA: görünümlerden biri security_invoker değil.';
  END IF;
  IF has_function_privilege('anon', 'public.mark_units_done_before(uuid, uuid[])', 'EXECUTE') THEN
    RAISE EXCEPTION '205 DOĞRULAMA: işlev ziyaretçiye açık.';
  END IF;
  RAISE NOTICE '205: önceden yapılmış iş ve ödev kuralları hazır.';
END;
$dogrula$;

COMMIT;

NOTIFY pgrst, 'reload schema';
