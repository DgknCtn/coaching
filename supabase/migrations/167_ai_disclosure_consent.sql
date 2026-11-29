-- ============================================================
-- 167 — Yapay zekâ özeti için açık onay (Apple 5.1.2(i), KVKK)
--
-- AI haftalık özeti (lib/ai/gateway.ts) öğrencinin haftalık çalışma
-- sayılarını ve kitap adlarını Vercel AI Gateway üzerinden Anthropic
-- modeline gönderiyor. Ad, mesaj ve notlar gitmiyor; ama veri yine de
-- üçüncü taraf bir yapay zekâ sağlayıcısına aktarılıyor ve bu ne gizlilik
-- metninde ne de ekranda sağlayıcı adıyla belirtiliyordu.
--
-- Artık her öğretmen ilk kullanımda sağlayıcıyı ve gönderilen veriyi
-- gösteren bir bilgilendirmeyi onaylar; onay zamanı burada tutulur.
-- Sunucu eylemi onay yoksa özet üretmez ve kota düşmez.
--
-- Onay ZAMANI sunucuda yazılır (accept_ai_disclosure → NOW()). Sütun
-- profiles_update_own altında kişinin kendisi tarafından da
-- değiştirilebilir; bu yalnız kendi onayıdır, başkasının değil.
-- ============================================================

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS ai_consent_at TIMESTAMPTZ;

CREATE OR REPLACE FUNCTION public.accept_ai_disclosure()
RETURNS TIMESTAMPTZ
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_at TIMESTAMPTZ;
BEGIN
  -- Yalnız çağıranın kendi profili; oturumsuz çağrıda current_profile_id()
  -- NULL döner ve hiçbir satır güncellenmez.
  UPDATE public.profiles
     SET ai_consent_at = COALESCE(ai_consent_at, NOW())
   WHERE id = public.current_profile_id()
  RETURNING ai_consent_at INTO v_at;
  IF v_at IS NULL THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;
  RETURN v_at;
END;
$fn$;

REVOKE ALL ON FUNCTION public.accept_ai_disclosure() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_ai_disclosure() TO authenticated, service_role;

DO $dogrula$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'ai_consent_at') THEN
    RAISE EXCEPTION '167 DOĞRULAMA: profiles.ai_consent_at eklenemedi.';
  END IF;
  IF has_function_privilege('anon', 'public.accept_ai_disclosure()', 'EXECUTE') THEN
    RAISE EXCEPTION '167 DOĞRULAMA: accept_ai_disclosure anon''a açık.';
  END IF;
  RAISE NOTICE '167: yapay zekâ özeti açık onaya bağlandı.';
END;
$dogrula$;
