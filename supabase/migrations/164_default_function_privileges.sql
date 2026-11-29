-- ============================================================
-- 164 — Varsayılan fonksiyon yetkisi kapanıyor (Denetim 2026-11 · Y-02)
--
-- KÖK NEDEN (K-01, Y-01, O-01'in ortak sebebi): public şemasında
-- oluşturulan her yeni fonksiyon `anon` ve `authenticated` için EXECUTE
-- ile doğuyordu. Supabase'in varsayılanı buydu; 109 da varsayılanı
-- bilinçli olarak authenticated'a açtı. Migration'lar yalnız
-- `REVOKE ... FROM PUBLIC` yazdığı için bu açık yetkiler kalıyor ve
-- çağıranı denetlemeyen iç fonksiyonlar REST'ten çağrılabiliyordu.
--
-- BUNDAN SONRA: yeni fonksiyon istemci rollerine KAPALI doğar. İstemciye
-- açılacak her fonksiyon migration'da açıkça GRANT edilir;
-- tests/function-grants.test.ts, authenticated'a açılan her SECURITY
-- DEFINER fonksiyonun izin listesinde olmasını zorunlu kılar
-- (tests/fixtures/authenticated-definer-allowlist.ts).
--
-- MEVCUT FONKSİYONLAR ETKİLENMEZ: ALTER DEFAULT PRIVILEGES yalnız bundan
-- sonra oluşturulanlara uygulanır. CREATE OR REPLACE mevcut fonksiyonun
-- yetkilerini korur. Bu yüzden canlıdaki hiçbir ekran bozulmaz.
--
-- SINIR: varsayılan yetkiler oluşturan role bağlıdır. Migration'lar SQL
-- Editor'dan postgres rolüyle çalışıyor; supabase_admin'in varsayılanları
-- bu rolden değiştirilemez. Panelden başka bir rolle açılan fonksiyonu
-- yalnız testteki katalog sorgusu yakalar (başlığa bakın).
-- ============================================================

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated;

-- Sunucu tarafı (callback, cron) servis rolüyle çalışmaya devam eder.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT EXECUTE ON FUNCTIONS TO service_role;

DO $dogrula$
DECLARE
  v_acl TEXT;
BEGIN
  SELECT d.defaclacl::TEXT INTO v_acl
    FROM pg_default_acl d
    JOIN pg_namespace n ON n.oid = d.defaclnamespace
   WHERE n.nspname = 'public'
     AND d.defaclobjtype = 'f'
     AND d.defaclrole = 'postgres'::regrole;

  IF v_acl ~ '(^|[{,])(anon|authenticated)=' OR v_acl ~ '(^|[{,])=X' THEN
    RAISE EXCEPTION '164 DOĞRULAMA: postgres varsayılanı istemci rollerine hâlâ EXECUTE veriyor: %', v_acl;
  END IF;
  RAISE NOTICE '164: yeni fonksiyonlar istemci rollerine kapalı doğar (%).', v_acl;
END;
$dogrula$;
