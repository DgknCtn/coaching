-- ============================================================
-- 189 — Öğretmen panelinde iki aşamalı doğrulama tercihi (07.12.2026)
--
-- Doğrulayıcı kurmuş kullanıcı, ÖĞRETMEN PANELİNE girerken kod
-- sorulmamasını seçebilir. Doğrulayıcı hesapta kalır; YÖNETİM PANELİ
-- (bütün alanların verisi, 177) kod istemeye devam eder.
--
-- GÜVENLİK:
--   * Tercih ayrı tabloda; istemci doğrudan YAZAMAZ (yalnız RPC).
--   * KAPATMAK (kod sorulmasın) yalnız kodla doğrulanmış oturumda (aal2)
--     mümkün: yalnız şifreyi ele geçiren biri ayarı kendisi kapatamaz.
--   * AÇMAK (kod sorulsun) her zaman serbest.
--   * Middleware tercihi yalnız "doğrulayıcısı var ama oturum aal1"
--     durumunda okur; diğer isteklerde ek sorgu yok.
--
-- GERİ ALMA: DROP FUNCTION set_mfa_panel_skip; DROP TABLE mfa_preferences;
-- ============================================================

CREATE TABLE IF NOT EXISTS public.mfa_preferences (
  auth_user_id        UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  skip_teacher_panel  BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.mfa_preferences ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.mfa_preferences FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.mfa_preferences TO authenticated, service_role;

DROP POLICY IF EXISTS mfa_preferences_own ON public.mfa_preferences;
CREATE POLICY mfa_preferences_own ON public.mfa_preferences
  FOR SELECT TO authenticated
  USING (auth_user_id = (SELECT auth.uid()));


CREATE OR REPLACE FUNCTION public.set_mfa_panel_skip(p_skip BOOLEAN)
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
  -- Kodu kapatmak kodla doğrulanmış oturum ister.
  IF p_skip AND COALESCE(auth.jwt() ->> 'aal', '') <> 'aal2' THEN
    RAISE EXCEPTION 'Bu ayarı değiştirmek için önce doğrulama kodunu girin';
  END IF;
  INSERT INTO public.mfa_preferences (auth_user_id, skip_teacher_panel, updated_at)
  VALUES (v_auth_user_id, COALESCE(p_skip, FALSE), NOW())
  ON CONFLICT (auth_user_id) DO UPDATE
    SET skip_teacher_panel = EXCLUDED.skip_teacher_panel, updated_at = NOW();
END;
$fn$;
REVOKE ALL ON FUNCTION public.set_mfa_panel_skip(BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_mfa_panel_skip(BOOLEAN) TO authenticated;


DO $dogrulama$
BEGIN
  IF has_table_privilege('authenticated', 'public.mfa_preferences', 'INSERT')
     OR has_table_privilege('authenticated', 'public.mfa_preferences', 'UPDATE')
     OR has_table_privilege('anon', 'public.mfa_preferences', 'SELECT') THEN
    RAISE EXCEPTION '189 DOĞRULAMA: tercih tablosu doğrudan yazılabiliyor.';
  END IF;
  IF pg_get_functiondef('public.set_mfa_panel_skip(boolean)'::regprocedure) NOT LIKE '%aal2%' THEN
    RAISE EXCEPTION '189 DOĞRULAMA: kapatma aal2 istemiyor.';
  END IF;
  RAISE NOTICE '189: panel doğrulama tercihi hazır.';
END;
$dogrulama$;
