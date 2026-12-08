-- ============================================================
-- 192 — Yönetim panelinde iki aşamalı doğrulama tercihi (08.12.2026)
--
-- 177'den beri yönetim paneli (is_platform_admin) her zaman kodla
-- doğrulanmış oturum (aal2) istiyordu. Yönetici artık Ayarlar'dan
-- "Yönetim paneline girerken kod sor" seçeneğini kapatabilir.
--
-- GÜVENLİK (189 ile aynı kurallar):
--   * Tercih istemciden doğrudan YAZILAMAZ (yalnız RPC).
--   * KAPATMAK yalnız kodla doğrulanmış oturumda (aal2) ve yalnız
--     yönetici bayrağı olan hesapta mümkün: yalnız şifreyi ele geçiren
--     biri ayarı kendisi kapatamaz.
--   * AÇMAK her zaman serbest.
--   * Kapalıyken yönetim paneli yalnız şifreyle açılır: bütün alanların
--     verisi tek şifreye kalır. Ekran bunu açıkça yazar.
--
-- GERİ ALMA: 177'deki is_platform_admin gövdesi yeniden çalıştırılır;
--            DROP FUNCTION set_mfa_admin_skip;
--            ALTER TABLE mfa_preferences DROP COLUMN skip_admin_panel.
-- ============================================================

ALTER TABLE public.mfa_preferences
  ADD COLUMN IF NOT EXISTS skip_admin_panel BOOLEAN NOT NULL DEFAULT FALSE;

-- Yetkinin tek kaynağı (177): bayrak VE (aal2 YA DA yöneticinin kendi
-- kapattığı kod tercihi).
CREATE OR REPLACE FUNCTION public.is_platform_admin()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
  SELECT COALESCE(
    (SELECT is_platform_admin FROM public.profiles WHERE auth_user_id = auth.uid()),
    FALSE
  )
  AND (
    COALESCE(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
    OR EXISTS (SELECT 1 FROM public.mfa_preferences m WHERE m.auth_user_id = auth.uid() AND m.skip_admin_panel)
  );
$fn$;

REVOKE ALL ON FUNCTION public.is_platform_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_platform_admin() TO authenticated, service_role;


CREATE OR REPLACE FUNCTION public.set_mfa_admin_skip(p_skip BOOLEAN)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_auth_user_id UUID := auth.uid();
BEGIN
  IF v_auth_user_id IS NULL THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;
  IF NOT COALESCE((SELECT is_platform_admin FROM public.profiles WHERE auth_user_id = v_auth_user_id), FALSE) THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;
  -- Kodu kapatmak kodla doğrulanmış oturum ister.
  IF p_skip AND COALESCE(auth.jwt() ->> 'aal', '') <> 'aal2' THEN
    RAISE EXCEPTION 'Bu ayarı değiştirmek için önce doğrulama kodunu girin';
  END IF;
  INSERT INTO public.mfa_preferences (auth_user_id, skip_admin_panel, updated_at)
  VALUES (v_auth_user_id, COALESCE(p_skip, FALSE), NOW())
  ON CONFLICT (auth_user_id) DO UPDATE
    SET skip_admin_panel = EXCLUDED.skip_admin_panel, updated_at = NOW();
END;
$fn$;
REVOKE ALL ON FUNCTION public.set_mfa_admin_skip(BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_mfa_admin_skip(BOOLEAN) TO authenticated;


DO $dogrulama$
BEGIN
  IF pg_get_functiondef('public.is_platform_admin()'::regprocedure) NOT LIKE '%aal2%' THEN
    RAISE EXCEPTION '192 DOĞRULAMA: is_platform_admin aal2 şartını kaybetti.';
  END IF;
  IF has_function_privilege('anon', 'public.is_platform_admin()', 'EXECUTE') THEN
    RAISE EXCEPTION '192 DOĞRULAMA: is_platform_admin anon''a açık.';
  END IF;
  IF pg_get_functiondef('public.set_mfa_admin_skip(boolean)'::regprocedure) NOT LIKE '%aal2%' THEN
    RAISE EXCEPTION '192 DOĞRULAMA: kapatma aal2 istemiyor.';
  END IF;
  IF has_table_privilege('authenticated', 'public.mfa_preferences', 'UPDATE') THEN
    RAISE EXCEPTION '192 DOĞRULAMA: tercih tablosu doğrudan yazılabiliyor.';
  END IF;
  RAISE NOTICE '192: yönetim paneli doğrulama tercihi hazır.';
END;
$dogrulama$;
