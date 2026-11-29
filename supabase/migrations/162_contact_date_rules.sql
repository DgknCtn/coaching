-- ============================================================
-- 162 — Son temas tarihi kuralları (İz Revize 2.0.1 §2)
--
-- KURAL (Revize 2.0.1):
--   1. Temas yalnız TAMAMLANMIŞ işten doğar. Ödevin verilmesi ya da
--      teslim gününün gelmesi temas değildir. (Zaten böyle: görünüm
--      yalnız test_completions + topic_contacts okur — 151.)
--   2. Öğrenci "yaptım" dediyse o gün.
--   3. Öğrenci işaretlemediyse öğretmenin "tamamlandı" işaretlediği gün;
--      bu gün teslim gününden SONRAYSA teslim günü.
--   4. Ödevsiz çalışma (kitap haritasında "tamamlandı olarak işle"):
--      işaretlendiği gün. (Zaten böyle: complete_units_manually, 037.)
--   5. Onay ekranında tarih görünür ve düzeltilebilir.
--
-- OKUMA DEĞİŞMEZ: COALESCE(studied_on, completed_at::date) (037/151).
-- Bu dosya yalnız YAZILAN günü düzeltir.
--
-- KÖK NEDENLER
--   * complete_homework_items_manually (135) her zaman işaretleme gününü
--     yazıyordu; teslim günü hiç dikkate alınmıyordu (kural 3).
--   * Teslim yolları tarih gelmezse studied_on'ı BOŞ bırakıyordu
--     (COALESCE(p_studied_on, studied_on)); onay o zaman onay gününe
--     düşüyordu (kural 2).
-- ============================================================

-- ------------------------------------------------------------
-- 1) Teslimde gün garantisi (kural 2) — bütün teslim yolları tek yerden.
--    Kalem 'pending_approval'a geçerken günü yoksa o gün yazılır.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._homework_item_submit_day()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $fn$
BEGIN
  IF NEW.status = 'pending_approval'
     AND OLD.status IS DISTINCT FROM 'pending_approval'
     AND NEW.studied_on IS NULL THEN
    NEW.studied_on := public.today_local();
  END IF;
  RETURN NEW;
END;
$fn$;

DROP TRIGGER IF EXISTS homework_item_submit_day ON public.homework_items;
CREATE TRIGGER homework_item_submit_day
  BEFORE UPDATE OF status ON public.homework_items
  FOR EACH ROW EXECUTE FUNCTION public._homework_item_submit_day();

REVOKE ALL ON FUNCTION public._homework_item_submit_day() FROM PUBLIC, anon;

-- ------------------------------------------------------------
-- 2) Öğretmenin "tamamlandı işaretle"si (kural 3).
--    135'teki gövdenin AYNISI; tek fark kalem başına gün:
--      COALESCE(p_studied_on, LEAST(bugün, teslim günü))
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.complete_homework_items_manually(
  p_item_ids   UUID[],
  p_studied_on DATE DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_profile_id UUID;
  v_today      DATE;
  v_completed  INT := 0;
BEGIN
  v_profile_id := public.current_profile_id();
  v_today := public.today_local();

  IF p_item_ids IS NULL OR array_length(p_item_ids, 1) IS NULL THEN
    RETURN jsonb_build_object('completed', 0);
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.homework_items hi
    WHERE hi.id = ANY(p_item_ids)
      AND NOT public.has_workspace_role(hi.workspace_id, ARRAY['owner', 'teacher'])
  ) THEN
    RAISE EXCEPTION 'Bu işlem için yetkiniz yok.';
  END IF;

  IF p_studied_on IS NOT NULL AND p_studied_on > v_today THEN
    RAISE EXCEPTION 'Çalışma günü ileri bir tarih olamaz.';
  END IF;

  -- YALNIZ 'pending': öğrencinin teslim ettiği (pending_approval) kalem
  -- öğretmen kaynağıyla ezilmez. submitted_at'e DOKUNULMAZ (NULL kalır).
  WITH upd AS (
    UPDATE public.homework_items hi
       SET status = 'completed',
           completed_at = NOW(),
           completed_by_profile_id = v_profile_id,
           approved_at = NOW(),
           approved_by_profile_id = v_profile_id,
           -- Revize 2.0.1 kural 3: teslim günü geçtiyse teslim günü.
           studied_on = COALESCE(p_studied_on, LEAST(v_today, hb.due_date)),
           rejected_at = NULL,
           teacher_note = NULL,
           updated_at = NOW()
      FROM public.homework_batches hb
     WHERE hb.id = hi.homework_batch_id
       AND hb.status = 'active'
       AND hi.id = ANY(p_item_ids)
       AND hi.status = 'pending'
    RETURNING hi.id, hi.workspace_id, hi.student_book_assignment_id, hi.book_test_id,
              hi.studied_on, hb.academic_term_id, hb.student_id
  ),
  ins AS (
    INSERT INTO public.test_completions (
      workspace_id, academic_term_id, student_id,
      student_book_assignment_id, book_test_id,
      completed_at, completed_by_profile_id, studied_on,
      source, source_homework_item_id, status
    )
    SELECT
      u.workspace_id, u.academic_term_id, u.student_id,
      u.student_book_assignment_id, u.book_test_id,
      NOW(), v_profile_id, u.studied_on,
      'teacher_manual', u.id, 'active'
    FROM upd u
    -- Aynı birim için zaten aktif bir tamamlama varsa (tekil indeks)
    -- ikincisi yazılmaz; ilerleme iki kez sayılmaz.
    ON CONFLICT DO NOTHING
    RETURNING 1
  )
  SELECT COUNT(*) INTO v_completed FROM upd;

  RETURN jsonb_build_object('completed', v_completed);
END;
$fn$;

REVOKE ALL ON FUNCTION public.complete_homework_items_manually(UUID[], DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_homework_items_manually(UUID[], DATE) TO authenticated;

-- ------------------------------------------------------------
-- 3) Onay ekranında gün düzeltme (kural 5).
--    Yalnız öğretmen/sahip, yalnız onay bekleyen kalemler. Gün ileri
--    olamaz ve ödevin verildiği günden önce olamaz. Onay fonksiyonları
--    kalemin studied_on'ını tamamlamaya taşır (037).
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_homework_items_studied_on(
  p_item_ids UUID[],
  p_date     DATE
)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_count INT;
BEGIN
  IF p_item_ids IS NULL OR array_length(p_item_ids, 1) IS NULL THEN
    RETURN 0;
  END IF;
  IF p_date IS NULL THEN
    RAISE EXCEPTION 'Çalışma günü seçin.';
  END IF;
  IF p_date > public.today_local() THEN
    RAISE EXCEPTION 'Çalışma günü ileri bir tarih olamaz.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.homework_items hi
    WHERE hi.id = ANY(p_item_ids)
      AND NOT public.has_workspace_role(hi.workspace_id, ARRAY['owner', 'teacher'])
  ) THEN
    RAISE EXCEPTION 'Bu işlem için yetkiniz yok.';
  END IF;
  IF EXISTS (
    SELECT 1
      FROM public.homework_items hi
      JOIN public.homework_batches hb ON hb.id = hi.homework_batch_id
     WHERE hi.id = ANY(p_item_ids)
       AND hi.status = 'pending_approval'
       AND p_date < (hb.created_at AT TIME ZONE 'Europe/Istanbul')::DATE
  ) THEN
    RAISE EXCEPTION 'Çalışma günü ödevin verildiği günden önce olamaz.';
  END IF;

  UPDATE public.homework_items hi
     SET studied_on = p_date,
         updated_at = NOW()
   WHERE hi.id = ANY(p_item_ids)
     AND hi.status = 'pending_approval';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$fn$;

REVOKE ALL ON FUNCTION public.set_homework_items_studied_on(UUID[], DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_homework_items_studied_on(UUID[], DATE) TO authenticated;

-- ------------------------------------------------------------
-- 4) Geçmiş verinin düzeltilmesi — yalnız AÇIKÇA türetilebilen kayıtlar.
-- ------------------------------------------------------------

-- 4a) Öğretmenin elle tamamladığı (öğrenci teslim etmemiş) ve işaretleme
--     günü teslim gününden SONRA olan kalemler: teslim günü (kural 3).
UPDATE public.test_completions tc
   SET studied_on = hb.due_date
  FROM public.homework_items hi
  JOIN public.homework_batches hb ON hb.id = hi.homework_batch_id
 WHERE tc.source_homework_item_id = hi.id
   AND tc.source = 'teacher_manual'
   AND hi.submitted_at IS NULL
   AND tc.studied_on IS NOT NULL
   AND tc.studied_on > hb.due_date;

UPDATE public.homework_items hi
   SET studied_on = hb.due_date
  FROM public.homework_batches hb
 WHERE hb.id = hi.homework_batch_id
   AND hi.status = 'completed'
   AND hi.submitted_at IS NULL
   AND hi.studied_on IS NOT NULL
   AND hi.studied_on > hb.due_date;

-- 4b) Ödev kalemine bağlı, günü BOŞ tamamlamalar: kalemin günü, o da
--     yoksa öğrencinin gönderim günü (kural 2). Gönderim de yoksa
--     dokunulmaz (onay günü okunmaya devam eder).
UPDATE public.test_completions tc
   SET studied_on = COALESCE(hi.studied_on, (hi.submitted_at AT TIME ZONE 'Europe/Istanbul')::DATE)
  FROM public.homework_items hi
 WHERE tc.source_homework_item_id = hi.id
   AND tc.studied_on IS NULL
   AND (hi.studied_on IS NOT NULL OR hi.submitted_at IS NOT NULL);
