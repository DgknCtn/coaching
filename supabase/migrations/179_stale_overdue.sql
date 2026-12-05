-- ============================================================
-- 179 — ESKİ GECİKMELER AYRI SAYILIR (İnceleme raporu B3, 05.12.2026)
--
-- SORUN: "geciken çalışma" teslim tarihi geçmiş BÜTÜN bekleyen kalemleri
-- sayıyordu, ne kadar eski olursa olsun. Canlıda "Süresi Geçen: 453" ve
-- bu sayı sıfırdan büyük kaldıkça her öğrencide bir risk işareti yanıyor,
-- ikinci bir işaretle birleşince "Müdahale Gerekli" çıkıyordu. Görünen
-- 14 öğrencinin hepsi müdahale durumundaydı; sinyal gürültüye dönmüştü.
--
-- DÜZELTME:
--   overdue_items        yalnız SON 30 GÜNÜN gecikmesi (durum motoru,
--                        öğrenci listesi ve "Süresi Geçen" bunu okur;
--                        teacher_student_operation_view üzerinden)
--   stale_overdue_items  30 günden eski gecikmeler (YENİ, sona eklendi —
--                        CREATE OR REPLACE VIEW yalnız sona sütun ekler)
--
-- Eski kalemler SİLİNMEZ ve sayım dışı bırakılıp unutulmaz: dashboard'da
-- ayrıca gösterilir ve öğretmen close_stale_overdue ile topluca serbest
-- bırakabilir (135'teki release_homework_items: status='cancelled',
-- gerekçe yazılı, geri alınabilir değil ama izlenebilir).
--
-- GERİ ALMA: 114'teki görünüm gövdesi (30 gün koşulu olmadan).
-- ============================================================

CREATE OR REPLACE VIEW public.student_overdue_homework_view
WITH (security_invoker = on) AS
SELECT
  hb.workspace_id,
  hb.student_id,
  COUNT(hi.id) FILTER (WHERE hb.due_date >= public.today_local() - 30)        AS overdue_items,
  MIN(hb.due_date) FILTER (WHERE hb.due_date >= public.today_local() - 30)    AS oldest_due_date,
  COUNT(hi.id) FILTER (WHERE hb.due_date < public.today_local() - 30)         AS stale_overdue_items
FROM public.homework_batches hb
JOIN public.homework_items hi
  ON hi.homework_batch_id = hb.id
 AND hi.workspace_id = hb.workspace_id
WHERE hb.status = 'active'
  AND hi.status = 'pending'
  AND hb.due_date < public.today_local()
GROUP BY hb.workspace_id, hb.student_id;

-- ------------------------------------------------------------
-- close_stale_overdue: 30 günden eski bekleyen kalemleri serbest bırakır.
-- SECURITY INVOKER: kalemler çağıranın RLS'iyle seçilir; serbest bırakma
-- 135'teki release_homework_items'ın kendi yetki denetiminden geçer.
-- p_student_id NULL ise çalışma alanının tamamı.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.close_stale_overdue(p_workspace_id UUID, p_student_id UUID DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_ids    UUID[];
  v_result JSONB;
BEGIN
  IF NOT public.has_workspace_role(p_workspace_id, ARRAY['owner', 'teacher']) THEN
    RAISE EXCEPTION 'Bu işlem için yetkiniz yok.';
  END IF;

  SELECT COALESCE(array_agg(hi.id), ARRAY[]::UUID[]) INTO v_ids
    FROM public.homework_items hi
    JOIN public.homework_batches hb ON hb.id = hi.homework_batch_id AND hb.workspace_id = hi.workspace_id
   WHERE hb.workspace_id = p_workspace_id
     AND hb.status = 'active'
     AND hi.status = 'pending'
     AND hb.due_date < public.today_local() - 30
     AND (p_student_id IS NULL OR hb.student_id = p_student_id);

  IF array_length(v_ids, 1) IS NULL THEN
    RETURN jsonb_build_object('released', 0, 'archived_batches', 0);
  END IF;

  v_result := public.release_homework_items(v_ids, 'Eski gecikme (30 günden eski) toplu kapatıldı');

  PERFORM public.log_audit_event(
    p_workspace_id, 'homework.close_stale', 'workspace', p_workspace_id,
    jsonb_build_object('student_id', p_student_id, 'released', v_result->'released')
  );
  RETURN v_result;
END;
$fn$;

REVOKE ALL ON FUNCTION public.close_stale_overdue(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.close_stale_overdue(UUID, UUID) TO authenticated;

DO $dogrula$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'student_overdue_homework_view' AND column_name = 'stale_overdue_items'
  ) THEN
    RAISE EXCEPTION '179 DOĞRULAMA: stale_overdue_items eklenemedi.';
  END IF;
END
$dogrula$;
