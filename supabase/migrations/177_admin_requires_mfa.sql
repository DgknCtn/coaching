-- ============================================================
-- 177 — YÖNETİM YETKİSİ İKİ AŞAMALI DOĞRULAMA İSTER
--        (İnceleme raporu P0-2, 05.12.2026)
--
-- SORUN: platform yöneticisi yalnız şifreyle giriyordu; paylaşılan bir
-- test hesabı yönetici bayrağı taşıyordu ve şifresi dolaşımdaydı. Yönetim
-- paneli bütün çalışma alanlarını, tahsilatı ve kullanıcı sayılarını
-- gösteriyor.
--
-- ÇÖZÜM: yetkinin TEK kaynağı is_platform_admin(). 23 migration'daki
-- yönetim kontrolleri (RPC'ler, RLS politikaları) bu fonksiyonu çağırıyor.
-- Fonksiyon artık bayrağa EK OLARAK oturumun iki aşamalı doğrulanmış
-- (Supabase MFA, JWT 'aal' = 'aal2') olmasını istiyor. Şifreyle açılan
-- oturum aal1'dir; TOTP kodu doğrulanınca aal2 olur. Böylece sayfa
-- yönlendirmesi atlanıp RPC doğrudan çağrılsa da yetki yok.
--
-- Yöneticinin İLK TOTP kaydı aal1 oturumla yapılır (/yonetici-dogrulama);
-- o sayfa yönetici bayrağını kendi profilinden okur (profiles_select_own),
-- bu fonksiyondan değil.
--
-- GERİ ALMA: 060'taki gövde (aal şartı olmadan).
-- ============================================================

CREATE OR REPLACE FUNCTION public.is_platform_admin()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
  SELECT COALESCE(
    (SELECT is_platform_admin FROM public.profiles WHERE auth_user_id = auth.uid()),
    FALSE
  )
  AND COALESCE(auth.jwt() ->> 'aal', 'aal1') = 'aal2';
$fn$;

REVOKE ALL ON FUNCTION public.is_platform_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_platform_admin() TO authenticated, service_role;

DO $dogrula$
BEGIN
  IF pg_get_functiondef('public.is_platform_admin()'::regprocedure) NOT LIKE '%aal2%' THEN
    RAISE EXCEPTION '177 DOĞRULAMA: is_platform_admin iki aşamalı doğrulama istemiyor.';
  END IF;
  IF has_function_privilege('anon', 'public.is_platform_admin()', 'EXECUTE') THEN
    RAISE EXCEPTION '177 DOĞRULAMA: is_platform_admin anon''a açık.';
  END IF;
END
$dogrula$;

-- UYGULADIKTAN SONRA (elle, SQL Editor'de) — paylaşılan test hesabından
-- yönetici bayrağını alın ve kendi yönetici hesabınıza verin:
--
--   UPDATE public.profiles SET is_platform_admin = FALSE WHERE email = 'burak@test.com';
--   UPDATE public.profiles SET is_platform_admin = TRUE  WHERE email = '<yönetici e-postanız>';
--   SELECT email FROM public.profiles WHERE is_platform_admin;   -- yalnız sizinki görünmeli
