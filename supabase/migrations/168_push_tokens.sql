-- ============================================================
-- 168 — Mobil bildirim anahtarları (docs/mobile-plan.md §6, F6)
--
-- Her cihazın Expo push anahtarı (ExponentPushToken[...]) burada durur.
-- Bir anahtar tek profile aittir: aynı telefonda başka hesapla girilirse
-- anahtar yeni hesaba geçer, eski hesap o cihaza bildirim almaz.
--
-- YETKİ:
--   * İstemci yalnız KENDİ satırlarını görür ve siler (RLS).
--   * Ekleme/güncelleme yalnız register_push_token() ile: anahtar biçimi
--     doğrulanır, sahip current_profile_id()'den gelir (istemciden değil),
--     profil başına en çok 10 cihaz tutulur.
--   * Gönderici (/api/push/dispatch) servis rolüyle okur; geçersiz
--     anahtarları (DeviceNotRegistered) siler.
-- Başkasının anahtarı hiçbir yoldan okunamaz.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.push_tokens (
  id            BIGSERIAL PRIMARY KEY,
  profile_id    UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  platform      TEXT NOT NULL,
  expo_token    TEXT NOT NULL,
  app_version   TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.push_tokens DROP CONSTRAINT IF EXISTS push_tokens_expo_token_key;
ALTER TABLE public.push_tokens ADD CONSTRAINT push_tokens_expo_token_key UNIQUE (expo_token);
ALTER TABLE public.push_tokens DROP CONSTRAINT IF EXISTS push_tokens_platform_check;
ALTER TABLE public.push_tokens ADD CONSTRAINT push_tokens_platform_check CHECK (platform IN ('ios', 'android'));
ALTER TABLE public.push_tokens DROP CONSTRAINT IF EXISTS push_tokens_token_format;
ALTER TABLE public.push_tokens ADD CONSTRAINT push_tokens_token_format
  CHECK (expo_token ~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,200}\]$');
ALTER TABLE public.push_tokens DROP CONSTRAINT IF EXISTS push_tokens_app_version_len;
ALTER TABLE public.push_tokens ADD CONSTRAINT push_tokens_app_version_len CHECK (char_length(app_version) <= 40);

CREATE INDEX IF NOT EXISTS idx_push_tokens_profile ON public.push_tokens (profile_id);

ALTER TABLE public.push_tokens ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.push_tokens FROM PUBLIC, anon, authenticated;
REVOKE ALL ON SEQUENCE public.push_tokens_id_seq FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.push_tokens TO authenticated;
GRANT SELECT, DELETE ON public.push_tokens TO service_role;

DROP POLICY IF EXISTS push_tokens_select_own ON public.push_tokens;
CREATE POLICY push_tokens_select_own ON public.push_tokens
  FOR SELECT TO authenticated
  USING (profile_id = public.current_profile_id());

DROP POLICY IF EXISTS push_tokens_delete_own ON public.push_tokens;
CREATE POLICY push_tokens_delete_own ON public.push_tokens
  FOR DELETE TO authenticated
  USING (profile_id = public.current_profile_id());

CREATE OR REPLACE FUNCTION public.register_push_token(p_token TEXT, p_platform TEXT, p_app_version TEXT DEFAULT NULL)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_profile UUID := public.current_profile_id();
BEGIN
  IF v_profile IS NULL THEN
    RAISE EXCEPTION 'Oturum bulunamadı.' USING ERRCODE = '42501';
  END IF;
  IF p_token IS NULL OR p_token !~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,200}\]$' THEN
    RAISE EXCEPTION 'Geçersiz bildirim anahtarı.' USING ERRCODE = '22023';
  END IF;
  IF p_platform NOT IN ('ios', 'android') THEN
    RAISE EXCEPTION 'Geçersiz platform.' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.push_tokens (profile_id, platform, expo_token, app_version)
  VALUES (v_profile, p_platform, p_token, left(p_app_version, 40))
  ON CONFLICT (expo_token) DO UPDATE
     SET profile_id   = EXCLUDED.profile_id,
         platform     = EXCLUDED.platform,
         app_version  = EXCLUDED.app_version,
         last_seen_at = NOW();

  -- Profil başına en çok 10 cihaz: en eski görülenler düşer.
  DELETE FROM public.push_tokens
   WHERE profile_id = v_profile
     AND id NOT IN (
       SELECT id FROM public.push_tokens
        WHERE profile_id = v_profile
        ORDER BY last_seen_at DESC
        LIMIT 10
     );
END;
$fn$;

CREATE OR REPLACE FUNCTION public.unregister_push_token(p_token TEXT)
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
  DELETE FROM public.push_tokens
   WHERE expo_token = p_token
     AND profile_id = public.current_profile_id();
$fn$;

REVOKE ALL ON FUNCTION public.register_push_token(TEXT, TEXT, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.unregister_push_token(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_push_token(TEXT, TEXT, TEXT) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.unregister_push_token(TEXT) TO authenticated, service_role;

DO $dogrula$
BEGIN
  IF has_table_privilege('anon', 'public.push_tokens', 'SELECT')
     OR has_table_privilege('authenticated', 'public.push_tokens', 'INSERT')
     OR has_table_privilege('authenticated', 'public.push_tokens', 'UPDATE') THEN
    RAISE EXCEPTION '168 DOĞRULAMA: push_tokens yazma yetkisi istemciye açık.';
  END IF;
  IF has_function_privilege('anon', 'public.register_push_token(text, text, text)', 'EXECUTE') THEN
    RAISE EXCEPTION '168 DOĞRULAMA: register_push_token anon''a açık.';
  END IF;
END
$dogrula$;
