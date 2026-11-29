-- ============================================================
-- 165 — Kimlik akışı fonksiyonları yalnız sunucudan (Denetim 2026-11)
--
-- check_rate_limit, verify_member_pin ve log_auth_event oturumsuz
-- akışlar için anon'a açılmıştı (109'un izin listesi). Ama çağıranların
-- hepsi SUNUCU eylemleri: tarayıcı bu fonksiyonları hiç çağırmıyor.
-- Anon'a açık olmaları, herkesin REST'ten (/rest/v1/rpc/...) uygulamanın
-- sunucuda kurduğu korumaları atlayarak çağırabilmesi demekti.
--
-- Artık yalnız service_role çağırır; sunucu eylemleri servis istemcisini
-- kullanır (lib/supabase/service.ts, kural listesine eklendi). Her bölüm
-- bir bulguyu kapatır.
-- ============================================================

-- ------------------------------------------------------------
-- O-02 · check_rate_limit: kova anahtarını çağıran seçiyordu
--
-- Anahtar ('ip:...' ya da 'subject:<e-posta>') parametreden geliyor.
-- Doğrudan çağrılınca başkasının e-postasının kovası doldurulup o
-- öğretmenin girişi geçici olarak kilitlenebiliyordu. Anahtar artık
-- yalnız sunucuda, isteğin kendi IP'sinden ve girilen hedeften kurulur.
-- ------------------------------------------------------------
REVOKE ALL ON FUNCTION public.check_rate_limit(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_rate_limit(TEXT, TEXT) TO service_role;

DO $dogrula_o02$
BEGIN
  IF has_function_privilege('anon', 'public.check_rate_limit(text,text)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.check_rate_limit(text,text)', 'EXECUTE') THEN
    RAISE EXCEPTION '165 DOĞRULAMA (O-02): check_rate_limit istemci rollerine hâlâ açık.';
  END IF;
  RAISE NOTICE '165 O-02: check_rate_limit yalnız service_role.';
END;
$dogrula_o02$;

-- ------------------------------------------------------------
-- O-03 · verify_member_pin: uygulamanın IP sınırı atlanabiliyordu
--
-- PIN 5 yanlışta 15 dk kilitleniyor (138), ama fonksiyon anon'a açık
-- olduğu için uygulamanın IP ve kullanıcı adı sınırı (lib/rate-limit.ts)
-- doğrudan REST çağrısıyla atlanabiliyordu: kullanıcı adını bilen biri
-- bir öğrenciyi istediği kadar kilitleyebilir, çok hesaba yayılmış
-- tahmin IP sınırına takılmazdı. Artık yalnız giriş eylemi (sunucu,
-- servis istemcisi) çağırır; IP sınırı her denemede uygulanır.
-- ------------------------------------------------------------
REVOKE ALL ON FUNCTION public.verify_member_pin(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_member_pin(TEXT, TEXT) TO service_role;

DO $dogrula_o03$
BEGIN
  IF has_function_privilege('anon', 'public.verify_member_pin(text,text)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.verify_member_pin(text,text)', 'EXECUTE') THEN
    RAISE EXCEPTION '165 DOĞRULAMA (O-03): verify_member_pin istemci rollerine hâlâ açık.';
  END IF;
  RAISE NOTICE '165 O-03: verify_member_pin yalnız service_role.';
END;
$dogrula_o03$;
