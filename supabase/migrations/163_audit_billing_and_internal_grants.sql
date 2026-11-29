-- ============================================================
-- 163 — Denetim 2026-11: ödeme ve iç yardımcı fonksiyon yetkileri
--
-- KÖK NEDEN: Supabase, public şemasında oluşturulan her fonksiyona
-- varsayılan olarak `authenticated` (ve `anon`) için EXECUTE veriyor;
-- 109 da varsayılanı bilinçli olarak authenticated'a açtı. Migration'lar
-- yalnız `REVOKE ... FROM PUBLIC` yazdığı için açıkça verilmiş bu
-- yetkiler geri alınmadı. Oturum açmış her kullanıcı aşağıdaki
-- fonksiyonları REST (/rest/v1/rpc/...) üzerinden doğrudan çağırabiliyordu.
--
-- Bu dosyadaki her bölüm bir denetim bulgusunu kapatır; bulgu ID'si
-- bölüm başlığında. Varsayılan yetkinin kendisi 164'te kapanıyor (Y-02).
--
-- ÇAĞIRANLAR ETKİLENMEZ: bu fonksiyonları içeriden çağıran
-- admin_resolve_order, approve_book_for_library, copy_library_books,
-- duplicate_book_as_edition ve publish_books_to_library postgres sahipli
-- SECURITY DEFINER fonksiyonlardır; iç çağrı sahibin yetkisiyle yapılır.
-- Ödeme callback'i servis rolüyle çağırır (lib/supabase/service.ts).
-- ============================================================

-- ------------------------------------------------------------
-- K-01 · settle_billing_order: ödemesiz lisans
--
-- Fonksiyon çağıranı denetlemiyor; siparişi 'paid' yapıp lisansı
-- uzatıyor. Bir öğretmen create_billing_order ile sipariş açıp kimliğini
-- RLS ile okuyabildiği için REST'ten settle çağırarak ödemeden lisans
-- alabiliyordu. Tek meşru çağıran imza ve tutar doğrulayan callback.
-- ------------------------------------------------------------
REVOKE ALL ON FUNCTION public.settle_billing_order(UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_billing_order(UUID, TEXT, TEXT) TO service_role;

-- Ödeme başlatma (app/(dashboard)/teacher/ayarlar/abonelik/actions.ts)
-- iki işi kullanıcı oturumuyla yapıyordu:
--   1. sağlayıcı belirtecini siparişe yazmak — billing_orders'ta UPDATE
--      politikası OLMADIĞI için RLS satırı sessizce eliyordu; belirteç
--      hiç kaydedilmiyor, callback her ödemede yedek yoldan eşleşiyordu;
--   2. belirteç yazılamazsa siparişi 'failed' yapmak — fail_billing_order
--      ile (O-01'de kapanıyor).
-- İkisi de sipariş SAHİBİNE ve dar koşullara bağlı fonksiyonlara taşındı.

CREATE OR REPLACE FUNCTION public.attach_checkout_token(p_order_id UUID, p_token TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_order public.billing_orders%ROWTYPE;
BEGIN
  IF p_token IS NULL OR length(btrim(p_token)) = 0 OR length(p_token) > 200 THEN
    RAISE EXCEPTION 'Geçersiz ödeme belirteci';
  END IF;

  SELECT * INTO v_order FROM public.billing_orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sipariş bulunamadı';
  END IF;
  IF NOT public.has_workspace_role(v_order.workspace_id, ARRAY['owner']) THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;
  -- Yalnız henüz ödemeye gönderilmemiş bekleyen sipariş: belirteç bir
  -- kez yazılır, sonradan başka bir ödemeye bağlanamaz.
  IF v_order.status <> 'pending' OR v_order.provider_token IS NOT NULL THEN
    RAISE EXCEPTION 'Sipariş ödeme başlatmaya uygun değil';
  END IF;

  UPDATE public.billing_orders
     SET provider_token = p_token,
         updated_at = NOW()
   WHERE id = p_order_id;
END;
$fn$;

CREATE OR REPLACE FUNCTION public.abandon_own_billing_order(p_order_id UUID, p_reason TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_order public.billing_orders%ROWTYPE;
BEGIN
  SELECT * INTO v_order FROM public.billing_orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sipariş bulunamadı';
  END IF;
  IF NOT public.has_workspace_role(v_order.workspace_id, ARRAY['owner']) THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;
  -- Yalnız sağlayıcıya HİÇ gönderilmemiş sipariş kapatılabilir: ödeme
  -- sayfası açılmış bir siparişin sonucu callback'in işidir.
  IF v_order.status <> 'pending' OR v_order.provider_token IS NOT NULL THEN
    RETURN;
  END IF;

  UPDATE public.billing_orders
     SET status = 'failed',
         failure_reason = LEFT(COALESCE(p_reason, ''), 500),
         updated_at = NOW()
   WHERE id = p_order_id;
END;
$fn$;

REVOKE ALL ON FUNCTION public.attach_checkout_token(UUID, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.abandon_own_billing_order(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.attach_checkout_token(UUID, TEXT) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.abandon_own_billing_order(UUID, TEXT) TO authenticated, service_role;

DO $dogrula_k01$
BEGIN
  IF has_function_privilege('authenticated', 'public.settle_billing_order(uuid,text,text)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.settle_billing_order(uuid,text,text)', 'EXECUTE') THEN
    RAISE EXCEPTION '163 DOĞRULAMA (K-01): settle_billing_order istemci rollerine hâlâ açık.';
  END IF;
  IF NOT has_function_privilege('service_role', 'public.settle_billing_order(uuid,text,text)', 'EXECUTE') THEN
    RAISE EXCEPTION '163 DOĞRULAMA (K-01): callback (service_role) settle_billing_order çağıramıyor.';
  END IF;
  RAISE NOTICE '163 K-01: settle_billing_order yalnız service_role.';
END;
$dogrula_k01$;

-- ------------------------------------------------------------
-- Y-01 · _copy_book_tree: iç yardımcı yetkisiz çağrılabiliyordu
--
-- Fonksiyon yalnız kitabın varlığını denetliyor; kaynak kitap ve hedef
-- çalışma alanı parametreden geliyor. Doğrudan çağrılınca kimliği bilinen
-- herhangi bir alanın kitabı okunup herhangi bir alana kitap
-- yazılabiliyordu. Meşru çağıranların hepsi yetki denetleyen postgres
-- sahipli definer fonksiyonlar (başlığa bakın).
-- ------------------------------------------------------------
REVOKE ALL ON FUNCTION public._copy_book_tree(UUID, UUID, UUID, TEXT, INTEGER, UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._copy_book_tree(UUID, UUID, UUID, TEXT, INTEGER, UUID, TEXT) TO service_role;

DO $dogrula_y01$
BEGIN
  IF has_function_privilege('authenticated', 'public._copy_book_tree(uuid,uuid,uuid,text,integer,uuid,text)', 'EXECUTE')
     OR has_function_privilege('anon', 'public._copy_book_tree(uuid,uuid,uuid,text,integer,uuid,text)', 'EXECUTE') THEN
    RAISE EXCEPTION '163 DOĞRULAMA (Y-01): _copy_book_tree istemci rollerine hâlâ açık.';
  END IF;
  RAISE NOTICE '163 Y-01: _copy_book_tree yalnız service_role ve definer çağıranlar.';
END;
$dogrula_y01$;

-- ------------------------------------------------------------
-- O-01 · fail_billing_order: yetki denetimi yok
--
-- Oturum açmış herkes kimliğini bildiği bekleyen bir siparişi 'failed'
-- yapabiliyordu. Meşru çağıranlar callback (service_role) ve
-- admin_resolve_order (definer). Kullanıcının kendi siparişini kapatma
-- ihtiyacı abandon_own_billing_order'a taşındı (K-01).
-- ------------------------------------------------------------
REVOKE ALL ON FUNCTION public.fail_billing_order(UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fail_billing_order(UUID, TEXT) TO service_role;

DO $dogrula_o01$
BEGIN
  IF has_function_privilege('authenticated', 'public.fail_billing_order(uuid,text)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.fail_billing_order(uuid,text)', 'EXECUTE') THEN
    RAISE EXCEPTION '163 DOĞRULAMA (O-01): fail_billing_order istemci rollerine hâlâ açık.';
  END IF;
  RAISE NOTICE '163 O-01: fail_billing_order yalnız service_role.';
END;
$dogrula_o01$;

-- ------------------------------------------------------------
-- K-02 · workspaces: sahip plan, deneme ve limit sütunlarını yazabiliyordu
--
-- workspaces_update_owner politikası (092) ve tablo düzeyindeki UPDATE
-- yetkisi sahibe satırın TÜM sütunlarını açıyordu: plan, trial_ends_at,
-- student_limit, status, is_library, referred_by_partner_id. Bir deneme
-- hesabı tek bir REST isteğiyle planını yükseltip öğrenci limitini
-- kaldırabiliyordu; koruyan bir tetikleyici yoktu.
--
-- Uygulama bu tabloyu doğrudan GÜNCELLEMİYOR: ad değişikliği
-- rename_workspace (postgres sahipli definer) ile; plan ve lisans
-- değişiklikleri settle_billing_order ve admin_* fonksiyonlarıyla.
-- Bu yüzden istemci rollerinin UPDATE yetkisi tamamen kaldırılıyor.
-- ------------------------------------------------------------
DROP POLICY IF EXISTS "workspaces_update_owner" ON public.workspaces;
REVOKE UPDATE ON public.workspaces FROM anon, authenticated;

DO $dogrula_k02$
BEGIN
  IF has_table_privilege('authenticated', 'public.workspaces', 'UPDATE')
     OR has_column_privilege('authenticated', 'public.workspaces', 'plan', 'UPDATE')
     OR has_column_privilege('authenticated', 'public.workspaces', 'trial_ends_at', 'UPDATE')
     OR has_column_privilege('authenticated', 'public.workspaces', 'student_limit', 'UPDATE') THEN
    RAISE EXCEPTION '163 DOĞRULAMA (K-02): workspaces istemci tarafından güncellenebiliyor.';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'workspaces'
             AND cmd IN ('UPDATE', 'ALL')) THEN
    RAISE EXCEPTION '163 DOĞRULAMA (K-02): workspaces üzerinde UPDATE politikası duruyor.';
  END IF;
  RAISE NOTICE '163 K-02: workspaces yalnız definer fonksiyonlarla güncellenir.';
END;
$dogrula_k02$;
