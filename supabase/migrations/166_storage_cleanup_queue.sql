-- ============================================================
-- 166 — Silinen öğrencinin depodaki fotoğrafları da silinir
--        (Denetim 2026-11 · O-06, KVKK)
--
-- SORUN: Hata Defteri fotoğrafları (161, mistake-photos alanı) yalnız
-- TEK bir hata kaydı silindiğinde depodan siliniyordu (sunucu eylemi).
-- Öğrenci ya da çalışma alanı silindiğinde — admin_delete_workspace,
-- purge_archived_student, close_own_empty_workspace — veritabanı
-- satırları zincirleme siliniyor, depodaki görseller kalıyordu. Reşit
-- olmayan öğrencinin içeriği silme talebinden sonra da saklanıyordu ve
-- gizlilik metnindeki "Kayıt silinince fotoğraf da silinir" cümlesi
-- kısmen yanlıştı.
--
-- NEDEN KUYRUK: depodaki dosya ancak Storage API ile silinir;
-- storage.objects satırını SQL'den silmek dosyanın kendisini kaldırmaz.
-- Bu yüzden silme anında yalnız NE silineceği kaydedilir; günlük iş
-- (/api/cron/hatirlatmalar → lib/storage-cleanup.ts) servis istemcisiyle
-- dosyaları siler. Tetikleyiciler silmenin HANGİ yoldan yapıldığına
-- bakmaz: yönetici, öğretmen ya da zincirleme silme hepsi yakalanır.
--
--   mistakes AFTER DELETE  → soru ve çözüm fotoğrafının yolu
--   students AFTER DELETE  → öğrencinin klasörü ({alan}/{öğrenci}/),
--                            kayda bağlanmamış yüklemeler dahil
-- ============================================================

CREATE TABLE IF NOT EXISTS public.storage_cleanup_queue (
  id            BIGSERIAL PRIMARY KEY,
  bucket        TEXT NOT NULL,
  path          TEXT,
  prefix        TEXT,
  reason        TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at  TIMESTAMPTZ,
  attempts      INTEGER NOT NULL DEFAULT 0,
  last_error    TEXT,
  CONSTRAINT storage_cleanup_one_target CHECK ((path IS NULL) <> (prefix IS NULL))
);

CREATE INDEX IF NOT EXISTS idx_storage_cleanup_pending
  ON public.storage_cleanup_queue (created_at)
  WHERE processed_at IS NULL;

-- Kuyruk yalnız servis rolüne açık: politika YOK, istemci yetkisi YOK.
ALTER TABLE public.storage_cleanup_queue ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.storage_cleanup_queue FROM PUBLIC, anon, authenticated;
REVOKE ALL ON SEQUENCE public.storage_cleanup_queue_id_seq FROM PUBLIC, anon, authenticated;
-- DELETE: işlenmiş satırlar 30 gün sonra kuyruktan silinir (lib/storage-cleanup.ts).
GRANT SELECT, UPDATE, DELETE ON public.storage_cleanup_queue TO service_role;

CREATE OR REPLACE FUNCTION public._queue_mistake_photo_cleanup()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
BEGIN
  IF OLD.question_photo_path IS NOT NULL THEN
    INSERT INTO public.storage_cleanup_queue (bucket, path, reason)
    VALUES ('mistake-photos', OLD.question_photo_path, 'mistake_deleted');
  END IF;
  IF OLD.solution_photo_path IS NOT NULL THEN
    INSERT INTO public.storage_cleanup_queue (bucket, path, reason)
    VALUES ('mistake-photos', OLD.solution_photo_path, 'mistake_deleted');
  END IF;
  RETURN OLD;
END;
$fn$;

CREATE OR REPLACE FUNCTION public._queue_student_storage_cleanup()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
BEGIN
  INSERT INTO public.storage_cleanup_queue (bucket, prefix, reason)
  VALUES ('mistake-photos', OLD.workspace_id::TEXT || '/' || OLD.id::TEXT || '/', 'student_deleted');
  RETURN OLD;
END;
$fn$;

REVOKE ALL ON FUNCTION public._queue_mistake_photo_cleanup() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._queue_student_storage_cleanup() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS mistakes_queue_photo_cleanup ON public.mistakes;
CREATE TRIGGER mistakes_queue_photo_cleanup
  AFTER DELETE ON public.mistakes
  FOR EACH ROW EXECUTE FUNCTION public._queue_mistake_photo_cleanup();

DROP TRIGGER IF EXISTS students_queue_storage_cleanup ON public.students;
CREATE TRIGGER students_queue_storage_cleanup
  AFTER DELETE ON public.students
  FOR EACH ROW EXECUTE FUNCTION public._queue_student_storage_cleanup();

-- Bugüne dek silinmiş öğrencilerden kalan klasörler: depoda olup artık
-- hiçbir öğrenciye ait olmayan klasörler kuyruğa alınır (bir kerelik).
INSERT INTO public.storage_cleanup_queue (bucket, prefix, reason)
SELECT DISTINCT 'mistake-photos',
       split_part(o.name, '/', 1) || '/' || split_part(o.name, '/', 2) || '/',
       'orphan_backfill'
  FROM storage.objects o
 WHERE o.bucket_id = 'mistake-photos'
   AND split_part(o.name, '/', 2) ~ '^[0-9a-f-]{36}$'
   AND NOT EXISTS (
     SELECT 1 FROM public.students s WHERE s.id::TEXT = split_part(o.name, '/', 2)
   )
   AND NOT EXISTS (
     SELECT 1 FROM public.storage_cleanup_queue q
      WHERE q.prefix = split_part(o.name, '/', 1) || '/' || split_part(o.name, '/', 2) || '/'
   );

DO $dogrula$
BEGIN
  IF has_table_privilege('authenticated', 'public.storage_cleanup_queue', 'SELECT')
     OR has_table_privilege('anon', 'public.storage_cleanup_queue', 'SELECT') THEN
    RAISE EXCEPTION '166 DOĞRULAMA: temizlik kuyruğu istemci rollerine açık.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'students_queue_storage_cleanup')
     OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'mistakes_queue_photo_cleanup') THEN
    RAISE EXCEPTION '166 DOĞRULAMA: temizlik tetikleyicileri kurulamadı.';
  END IF;
  RAISE NOTICE '166: silinen öğrenci ve hata kayıtlarının fotoğrafları kuyruğa alınıyor.';
END;
$dogrula$;
