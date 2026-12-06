-- ============================================================
-- 182 — Veli haftalık özeti için bildirim tercihi (İnceleme raporu
--       §5.1-3, PRD 10.10; 06.12.2026)
--
-- 169'un olay listesine 'parent_weekly' eklenir. Satır yoksa olay AÇIK
-- sayılır (169'un kuralı); veli iletideki bağlantıyla kapatınca
-- enabled=false satırı servis rolüyle yazılır. Bu yüzden servis rolüne
-- INSERT/UPDATE verilir — yalnız bu tabloda, yalnız sunucu.
--
-- GERİ ALMA: CHECK'i 169'daki listeye döndür; service_role'den
--            INSERT, UPDATE'i geri al.
-- ============================================================

ALTER TABLE public.notification_preferences DROP CONSTRAINT IF EXISTS notification_preferences_event_check;
ALTER TABLE public.notification_preferences ADD CONSTRAINT notification_preferences_event_check
  CHECK (event IN ('homework_published', 'homework_reviewed', 'homework_submitted', 'support_reply', 'payment_notice', 'parent_weekly'));

GRANT INSERT, UPDATE ON public.notification_preferences TO service_role;

DO $dogrulama$
BEGIN
  IF NOT has_table_privilege('service_role', 'public.notification_preferences', 'INSERT') THEN
    RAISE EXCEPTION '182 DOĞRULAMA: service_role tercih yazamıyor.';
  END IF;
  IF has_table_privilege('anon', 'public.notification_preferences', 'SELECT') THEN
    RAISE EXCEPTION '182 DOĞRULAMA: tercihler anon''a açık.';
  END IF;
  RAISE NOTICE '182: parent_weekly tercihi hazır.';
END;
$dogrulama$;
