-- ============================================================
-- 171 — Bildirim gönderim zamanlayıcısı (docs/mobile-plan.md §6.3)
--
-- pg_cron her dakika bakar; kuyrukta gönderilecek satır VARSA pg_net ile
-- /api/push/dispatch'i çağırır (boşken dış istek yok). Vercel Hobby'de
-- cron günde bire sınırlı olduğu için zamanlayıcı veritabanında.
--
-- ÖN KOŞUL (bu dosyadan ÖNCE, SQL Editor'de bir kez):
--   SELECT vault.create_secret('https://www.matematiginmuhendisi.com/api/push/dispatch', 'push_dispatch_url');
--   SELECT vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'push_dispatch_secret');
-- Sonra sırrı okuyup Vercel'e PUSH_DISPATCH_SECRET olarak girin:
--   SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'push_dispatch_secret';
-- Sır dosyada ve depoda YOK; yalnız Vault'ta ve Vercel ortamında.
-- ============================================================

CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_cron;

DO $onkosul$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'push_dispatch_url')
     OR NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'push_dispatch_secret') THEN
    RAISE EXCEPTION '171 ÖN KOŞUL: Vault''ta push_dispatch_url ve push_dispatch_secret yok. Dosya başındaki iki SELECT vault.create_secret(...) satırını önce çalıştırın.';
  END IF;
END
$onkosul$;

SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'push-dispatch';

SELECT cron.schedule(
  'push-dispatch',
  '* * * * *',
  $cron$
  SELECT net.http_post(
    url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'push_dispatch_url'),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'push_dispatch_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 25000
  )
  WHERE EXISTS (
    SELECT 1 FROM public.notification_outbox
     WHERE sent_at IS NULL AND send_after <= NOW() AND attempts < 5
  );
  $cron$
);

DO $dogrula$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'push-dispatch') THEN
    RAISE EXCEPTION '171 DOĞRULAMA: push-dispatch zamanlanamadı.';
  END IF;
END
$dogrula$;
