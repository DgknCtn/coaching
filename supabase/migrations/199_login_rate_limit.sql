-- ============================================================
-- 199 — Giriş hız sınırı: paylaşılan ağlar ve yeni PIN
--
-- SORUN (canlıda uçtan uca PIN testinde görüldü, 17.12.2026):
--   * 'login' kovası hem IP'ye hem hesaba 15 dakikada 10 deneme
--     uyguluyordu ve BAŞARILI girişleri de sayıyordu. Aynı Wi-Fi'daki
--     bir sınıf/dershane ya da operatörün ortak IP'si (CGNAT) arkasındaki
--     öğrenciler 11. girişten sonra birbirini kilitliyordu.
--   * Öğretmen yeni PIN verse de hesabın sayacı sıfırlanmıyordu; öğrenci
--     doğru yeni PIN'le 15 dakika daha bekliyordu (veritabanı kilidi —
--     member_login_codes.locked_until — yeni PIN'de zaten sıfırlanıyor).
--
-- ÇÖZÜM:
--   * IP kovası ayrı eylem: 'loginIp' 15 dakikada 60 (geniş deneme yine
--     durur, paylaşılan ağ kilitlenmez). Hesap kovası 'login' 10'da kalır.
--   * reset_rate_limit: yalnız sunucu (service_role) çağırır; başarılı
--     girişte ve öğretmen yeni PIN verince HESAP kovası sıfırlanır. Böylece
--     hesap kovasında yalnız ardışık yanlış denemeler birikir.
--   * Yalnız 'login' eylemi sıfırlanabilir (IP kovası ve diğer eylemler
--     dışarıdan boşaltılamaz).
--   * DİKKAT: check_rate_limit yeniden tanımlanırken search_path'e
--     `extensions` EKLİ kalmalı (110). Unutulursa digest bulunamaz ve
--     BÜTÜN girişler düşer; aşağıdaki doğrulama bunu yakalar.
-- Uygulama tarafı: apps/web/lib/rate-limit.ts, lib/auth/login-core.ts,
-- lib/member-logins-core.ts. Sınır değerleri RATE_LIMITS ile eş
-- (tests/rate-limit-sql-parity.test.ts bu dosyayı okur).
-- ============================================================

CREATE OR REPLACE FUNCTION public.check_rate_limit(
  p_action  TEXT,
  p_subject TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
-- extensions: digest (pgcrypto) orada; 110 bu yolu ekledi, burada korunur.
SET search_path = public, pg_temp, extensions
AS $fn$
DECLARE
  v_max          INTEGER;
  v_window       INTEGER;
  v_salt         TEXT;
  v_bucket_key   TEXT;
  v_window_start TIMESTAMPTZ;
  v_attempts     INTEGER;
BEGIN
  -- EYLEM→LİMİT EŞLEMESİ BURADA. Değerler lib/rate-limit.ts'teki
  -- RATE_LIMITS ile aynı; orası artık yalnız BELGELEME, karar burada.
  CASE p_action
    WHEN 'login'         THEN v_max := 10; v_window := 15 * 60;
    WHEN 'loginIp'       THEN v_max := 60; v_window := 15 * 60;
    WHEN 'register'      THEN v_max := 5;  v_window := 60 * 60;
    WHEN 'passwordReset' THEN v_max := 5;  v_window := 60 * 60;
    WHEN 'inviteAccept'  THEN v_max := 10; v_window := 15 * 60;
    ELSE
      -- Bilinmeyen eylem SESSİZCE GEÇİLMEZ: yanlış yazılmış bir eylem
      -- adı, koruması hiç çalışmayan bir akış demektir.
      RAISE EXCEPTION 'Bilinmeyen hız sınırı eylemi: %', p_action;
  END CASE;

  SELECT salt INTO v_salt FROM public.rate_limit_salt WHERE id;

  -- Konu verilmediyse (yalnız IP kovası) çağıran zaten kendi
  -- anahtarını veremiyor; boş konu tek bir ortak kovaya düşer.
  v_bucket_key := p_action || ':' ||
    encode(
      digest(v_salt || ':' || COALESCE(LOWER(TRIM(p_subject)), ''), 'sha256'),
      'hex'
    );

  -- Pencereyi tabana yuvarla: aynı pencereye düşen tüm denemeler tek satır.
  v_window_start := to_timestamp(
    floor(extract(epoch FROM NOW()) / v_window) * v_window
  );

  INSERT INTO public.rate_limit_counters (bucket_key, window_start, attempts)
  VALUES (v_bucket_key, v_window_start, 1)
  ON CONFLICT (bucket_key, window_start)
  DO UPDATE SET attempts = public.rate_limit_counters.attempts + 1
  RETURNING attempts INTO v_attempts;

  -- Fırsatçı temizlik: her 100 çağrıda bir eski pencereleri sil.
  IF (random() < 0.01) THEN
    DELETE FROM public.rate_limit_counters
    WHERE window_start < NOW() - INTERVAL '1 day';
  END IF;

  RETURN jsonb_build_object(
    'allowed', v_attempts <= v_max,
    'remaining', GREATEST(0, v_max - v_attempts),
    'retry_after_seconds',
      GREATEST(
        0,
        CEIL(EXTRACT(epoch FROM (v_window_start + make_interval(secs => v_window) - NOW())))
      )::INTEGER
  );
END;
$fn$;

-- 068'deki gibi: eski üç parametreli imza aşırı yükleme olarak kalmasın.
DROP FUNCTION IF EXISTS public.check_rate_limit(TEXT, INTEGER, INTEGER);

CREATE OR REPLACE FUNCTION public.reset_rate_limit(
  p_action  TEXT,
  p_subject TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
-- extensions: digest (pgcrypto) orada; 110 bu yolu ekledi, burada korunur.
SET search_path = public, pg_temp, extensions
AS $fn$
DECLARE
  v_salt TEXT;
BEGIN
  IF p_action IS DISTINCT FROM 'login' THEN
    RAISE EXCEPTION 'Bu hız sınırı sıfırlanamaz: %', p_action;
  END IF;
  IF COALESCE(TRIM(p_subject), '') = '' THEN
    RAISE EXCEPTION 'Sıfırlanacak hesap belirtilmedi.';
  END IF;

  SELECT salt INTO v_salt FROM public.rate_limit_salt WHERE id;

  -- Anahtar check_rate_limit ile AYNI kuralla kurulur.
  DELETE FROM public.rate_limit_counters
  WHERE bucket_key = p_action || ':' ||
    encode(digest(v_salt || ':' || LOWER(TRIM(p_subject)), 'sha256'), 'hex');
END;
$fn$;

-- İkisi de yalnız sunucu (165 O-02 ile aynı ilke).
REVOKE ALL ON FUNCTION public.check_rate_limit(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_rate_limit(TEXT, TEXT) TO service_role;
REVOKE ALL ON FUNCTION public.reset_rate_limit(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reset_rate_limit(TEXT, TEXT) TO service_role;

DO $$
BEGIN
  IF has_function_privilege('anon', 'public.reset_rate_limit(text,text)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.reset_rate_limit(text,text)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.check_rate_limit(text,text)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.check_rate_limit(text,text)', 'EXECUTE') THEN
    RAISE EXCEPTION '199 DOĞRULAMA: hız sınırı fonksiyonları istemci rollerine açık.';
  END IF;
  IF (public.check_rate_limit('loginIp', 'ip:199-dogrulama')->>'allowed')::boolean IS NOT TRUE THEN
    RAISE EXCEPTION '199 DOĞRULAMA: loginIp eylemi çalışmıyor.';
  END IF;
  -- Doğrulamanın bıraktığı deneme sayacı silinir.
  DELETE FROM public.rate_limit_counters
  WHERE bucket_key = 'loginIp:' || encode(extensions.digest((SELECT salt FROM public.rate_limit_salt WHERE id) || ':ip:199-dogrulama', 'sha256'), 'hex');
  RAISE NOTICE '199: loginIp (60/15 dk) ve reset_rate_limit hazır; yalnız service_role.';
END $$;
