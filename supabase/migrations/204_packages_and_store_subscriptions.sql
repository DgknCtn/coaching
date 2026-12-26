-- ============================================================
-- 204 — Sabit paketler ve mağaza aboneliği (26.12.2026)
--
-- Web ve mobil AYNI paketleri aynı fiyatla satar: 5, 10, 20 öğrenci ×
-- aylık/yıllık. Mağazalar "öğrenci × ay" gibi sınırsız kombinasyon
-- satamadığı için serbest seçim kalkar.
--
-- 1) license_packages: paketlerin TEK fiyat kaynağı. İlk değerler o anki
--    pricing_config'ten hesaplanır; uygulandığı an 5/10/20 öğrencinin
--    1 ve 12 aylık fiyatı DEĞİŞMEZ.
-- 2) create_billing_order yalnız paket kabul eder. İmza aynı: eski web
--    sürümü de çalışır, paket dışı seçimde anlaşılır hata alır.
-- 3) settle_billing_order: süresi BİTMİŞ lisansın büyük sınırı yeni,
--    küçük pakete taşınmaz.
-- 4) store_subscriptions + apply_store_subscription: App Store / Play
--    aboneliği. Yalnız sunucu yazar (service_role); telefon yazamaz.
-- 5) Denemesi/lisansı BİTMİŞ alanın sahibi de satın alabilir (önceden
--    erişim kapısına takılıp hata alıyordu).
-- 6) YENİ açılan denemeye 3 öğrenci sınırı yazılır (sitede yazan sınır;
--    önceden hiçbir yerde uygulanmıyordu). Mevcut denemelere dokunulmaz.
--
-- GEÇMİŞ SİPARİŞLER VE SÜREN LİSANSLAR ETKİLENMEZ.
--
-- GERİ ALMA: 180'deki create_billing_order ve 059'daki settle_billing_order
--   yeniden çalıştırılır; 180'deki
--   workspace_partner_discount, 163'teki attach_checkout_token ve
--   abandon_own_billing_order da; DROP FUNCTION admin_set_packages,
--   package_price_kurus, apply_store_subscription, get_purchase_state,
--   _trial_student_limit (CASCADE: tetikleyicisi de gider); DROP TABLE store_subscriptions, license_packages.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.license_packages (
  student_limit         INTEGER PRIMARY KEY CHECK (student_limit BETWEEN 1 AND 500),
  monthly_kurus         BIGINT NOT NULL CHECK (monthly_kurus BETWEEN 100 AND 1000000000),
  yearly_kurus          BIGINT NOT NULL CHECK (yearly_kurus BETWEEN 100 AND 1000000000),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by_profile_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL
);

-- PARITY-BEGIN packages
-- 5:475000:3705000 10:900000:7020000 20:1700000:13260000
-- PARITY-END packages
-- (pricing_config varsayılan değerlerdeyken çıkan sonuç.)
INSERT INTO public.license_packages (student_limit, monthly_kurus, yearly_kurus)
SELECT n, public.license_price_kurus(n, 1), public.license_price_kurus(n, 12)
FROM unnest(ARRAY[5, 10, 20]) AS n
ON CONFLICT (student_limit) DO NOTHING;

ALTER TABLE public.license_packages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.license_packages FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.license_packages TO anon, authenticated, service_role;

DROP POLICY IF EXISTS license_packages_read ON public.license_packages;
CREATE POLICY license_packages_read ON public.license_packages
  FOR SELECT TO anon, authenticated USING (TRUE);


CREATE OR REPLACE FUNCTION public.package_price_kurus(p_students INTEGER, p_months INTEGER)
RETURNS BIGINT LANGUAGE sql STABLE
SET search_path = public, pg_temp
AS $fn$
  -- Paket yoksa NULL. Yalnız 1 ve 12 ay satılır.
  SELECT CASE p_months WHEN 1 THEN monthly_kurus WHEN 12 THEN yearly_kurus END
  FROM public.license_packages WHERE student_limit = p_students;
$fn$;


-- ------------------------------------------------------------
-- Yönetici: paket fiyatlarını değiştir
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_set_packages(p_reason TEXT, p_packages JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_old      JSONB;
  v_new      JSONB;
  v_item     JSONB;
  v_prev_m   BIGINT := 0;
  v_prev_y   BIGINT := 0;
  v_monthly  BIGINT;
  v_yearly   BIGINT;
BEGIN
  IF NOT public.is_platform_admin() THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;
  PERFORM public.require_admin_reason(p_reason);

  PERFORM 1 FROM public.license_packages FOR UPDATE;
  SELECT jsonb_agg(jsonb_build_object('students', student_limit, 'monthly', monthly_kurus, 'yearly', yearly_kurus) ORDER BY student_limit)
  INTO v_old FROM public.license_packages;

  IF p_packages IS NULL OR jsonb_typeof(p_packages) <> 'array' THEN
    RAISE EXCEPTION 'Paket listesi geçersiz';
  END IF;
  -- Her paket tam bir kez gelmeli: eksik gelen paket eski fiyatta kalıp
  -- sıralamayı bozamaz.
  IF (SELECT array_agg((x->>'students')::INTEGER ORDER BY (x->>'students')::INTEGER) FROM jsonb_array_elements(p_packages) x)
     IS DISTINCT FROM (SELECT array_agg(student_limit ORDER BY student_limit) FROM public.license_packages) THEN
    RAISE EXCEPTION 'Bütün paketlerin fiyatı birlikte gönderilmeli';
  END IF;

  FOR v_item IN SELECT x FROM jsonb_array_elements(p_packages) x ORDER BY (x->>'students')::INTEGER LOOP
    v_monthly := (v_item->>'monthly')::BIGINT;
    v_yearly  := (v_item->>'yearly')::BIGINT;
    IF v_monthly IS NULL OR v_yearly IS NULL OR v_monthly < 100 OR v_yearly < 100
       OR v_monthly > 1000000000 OR v_yearly > 1000000000 THEN
      RAISE EXCEPTION 'Paket fiyatı 1 ₺ ile 10.000.000 ₺ arasında olmalı';
    END IF;
    IF v_yearly <= v_monthly OR v_yearly > v_monthly * 12 THEN
      RAISE EXCEPTION '% öğrencilik paketin yıllık fiyatı aylıktan yüksek, 12 aylık toplamdan düşük olmalı', v_item->>'students';
    END IF;
    IF v_monthly <= v_prev_m OR v_yearly <= v_prev_y THEN
      RAISE EXCEPTION 'Büyük paket küçük paketten pahalı olmalı';
    END IF;
    v_prev_m := v_monthly;
    v_prev_y := v_yearly;

    UPDATE public.license_packages
    SET monthly_kurus = v_monthly, yearly_kurus = v_yearly,
        updated_at = NOW(), updated_by_profile_id = public.current_profile_id()
    WHERE student_limit = (v_item->>'students')::INTEGER;
  END LOOP;

  SELECT jsonb_agg(jsonb_build_object('students', student_limit, 'monthly', monthly_kurus, 'yearly', yearly_kurus) ORDER BY student_limit)
  INTO v_new FROM public.license_packages;

  PERFORM public.record_admin_action('pricing.update', NULL, NULL, p_reason,
    jsonb_build_object('packages', v_old), jsonb_build_object('packages', v_new));

  RETURN v_new;
END;
$fn$;
REVOKE ALL ON FUNCTION public.admin_set_packages(TEXT, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_packages(TEXT, JSONB) TO authenticated;


-- ------------------------------------------------------------
-- Mağaza aboneliği: alan başına tek satır, son bilinen durum
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.store_subscriptions (
  workspace_id  UUID PRIMARY KEY REFERENCES public.workspaces(id) ON DELETE CASCADE,
  store         TEXT NOT NULL CHECK (store IN ('app_store', 'play_store')),
  product_id    TEXT NOT NULL,
  student_count INTEGER NOT NULL CHECK (student_count >= 1),
  months        INTEGER NOT NULL CHECK (months IN (1, 12)),
  reference     TEXT,
  starts_at     TIMESTAMPTZ NOT NULL,
  expires_at    TIMESTAMPTZ NOT NULL,
  will_renew    BOOLEAN NOT NULL,
  is_sandbox    BOOLEAN NOT NULL DEFAULT FALSE,
  -- Mağaza durumunun alındığı an: geç gelen eski yanıt yenisini ezmesin.
  observed_at   TIMESTAMPTZ NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.store_subscriptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.store_subscriptions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.store_subscriptions TO authenticated;
GRANT SELECT ON public.store_subscriptions TO service_role;

DROP POLICY IF EXISTS store_subscriptions_select ON public.store_subscriptions;
CREATE POLICY store_subscriptions_select ON public.store_subscriptions
  FOR SELECT TO authenticated
  USING (public.has_workspace_role(workspace_id, ARRAY['owner']) OR public.is_platform_admin());


-- p_store NULL: bu alanın geçerli mağaza aboneliği yok (iade, başka hesaba
-- taşınma). Aynı durum kaç kez uygulanırsa uygulansın sonuç aynıdır.
CREATE OR REPLACE FUNCTION public.apply_store_subscription(
  p_workspace_id  UUID,
  p_observed_at   TIMESTAMPTZ,
  p_store         TEXT DEFAULT NULL,
  p_product_id    TEXT DEFAULT NULL,
  p_student_count INTEGER DEFAULT NULL,
  p_months        INTEGER DEFAULT NULL,
  p_reference     TEXT DEFAULT NULL,
  p_starts_at     TIMESTAMPTZ DEFAULT NULL,
  p_expires_at    TIMESTAMPTZ DEFAULT NULL,
  p_will_renew    BOOLEAN DEFAULT FALSE,
  p_is_sandbox    BOOLEAN DEFAULT FALSE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_ws    public.workspaces%ROWTYPE;
  v_prev  public.store_subscriptions%ROWTYPE;
  v_lic   public.workspace_licenses%ROWTYPE;
  v_end   TIMESTAMPTZ;
  v_limit INTEGER;
BEGIN
  SELECT * INTO v_ws FROM public.workspaces WHERE id = p_workspace_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Çalışma alanı bulunamadı'; END IF;

  SELECT * INTO v_prev FROM public.store_subscriptions WHERE workspace_id = p_workspace_id;
  IF v_prev.workspace_id IS NOT NULL AND v_prev.observed_at > p_observed_at THEN
    RETURN jsonb_build_object('applied', false, 'reason', 'stale');
  END IF;

  IF p_store IS NULL AND v_prev.workspace_id IS NULL THEN
    RETURN jsonb_build_object('applied', false, 'reason', 'none');
  END IF;

  IF p_store IS NULL THEN
    UPDATE public.store_subscriptions
    SET expires_at = LEAST(expires_at, NOW()), will_renew = FALSE, observed_at = p_observed_at, updated_at = NOW()
    WHERE workspace_id = p_workspace_id;
    p_expires_at := LEAST(v_prev.expires_at, NOW());
    p_student_count := v_prev.student_count;
  ELSE
    IF p_student_count IS NULL OR p_starts_at IS NULL OR p_expires_at IS NULL THEN
      RAISE EXCEPTION 'Mağaza aboneliği eksik';
    END IF;
    INSERT INTO public.store_subscriptions (
      workspace_id, store, product_id, student_count, months, reference,
      starts_at, expires_at, will_renew, is_sandbox, observed_at
    ) VALUES (
      p_workspace_id, p_store, p_product_id, p_student_count, p_months, p_reference,
      p_starts_at, p_expires_at, p_will_renew, p_is_sandbox, p_observed_at
    )
    ON CONFLICT (workspace_id) DO UPDATE SET
      store = EXCLUDED.store, product_id = EXCLUDED.product_id,
      student_count = EXCLUDED.student_count, months = EXCLUDED.months,
      reference = EXCLUDED.reference, starts_at = EXCLUDED.starts_at,
      expires_at = EXCLUDED.expires_at, will_renew = EXCLUDED.will_renew,
      is_sandbox = EXCLUDED.is_sandbox, observed_at = EXCLUDED.observed_at,
      updated_at = NOW();
  END IF;

  -- Kurumsal alan zaten sınırsız.
  IF v_ws.plan NOT IN ('trial', 'licensed') THEN
    RETURN jsonb_build_object('applied', false, 'reason', 'unlimited');
  END IF;

  SELECT * INTO v_lic FROM public.workspace_licenses
  WHERE workspace_id = p_workspace_id AND status = 'active' FOR UPDATE;

  IF v_lic.id IS NULL THEN
    IF p_expires_at <= NOW() THEN
      RETURN jsonb_build_object('applied', false, 'reason', 'expired');
    END IF;
    v_end := p_expires_at;
    v_limit := p_student_count;
    INSERT INTO public.workspace_licenses (
      workspace_id, provider, provider_reference, student_count, status, starts_at, ends_at
    ) VALUES (p_workspace_id, p_store, p_reference, v_limit, 'active', p_starts_at, v_end);
  ELSE
    v_end := p_expires_at;
    v_limit := p_student_count;
    -- MAĞAZADAN GELMEYEN HAK KORUNUR: web ödemesi ya da yöneticinin
    -- verdiği süre/sınır, mağaza bildirimiyle kısalmaz.
    IF v_lic.ends_at > NOW() THEN
      IF v_prev.workspace_id IS NULL OR v_lic.ends_at > v_prev.expires_at THEN
        v_end := GREATEST(v_end, v_lic.ends_at);
      END IF;
      IF v_prev.workspace_id IS NULL OR v_lic.student_count > v_prev.student_count THEN
        v_limit := GREATEST(v_limit, v_lic.student_count);
      END IF;
    ELSIF p_expires_at <= NOW() THEN
      -- İkisi de bitmiş: değişecek bir şey yok.
      RETURN jsonb_build_object('applied', false, 'reason', 'expired');
    END IF;
    UPDATE public.workspace_licenses
    SET provider = COALESCE(p_store, provider),
        provider_reference = COALESCE(p_reference, provider_reference),
        starts_at = LEAST(starts_at, v_end - INTERVAL '1 second'),
        student_count = v_limit, ends_at = v_end, updated_at = NOW()
    WHERE id = v_lic.id;
  END IF;

  UPDATE public.workspaces
  SET plan = 'licensed', student_limit = v_limit, trial_ends_at = NULL, updated_at = NOW()
  WHERE id = p_workspace_id;

  PERFORM public.log_audit_event(
    p_workspace_id, 'billing.store_synced', 'store_subscription', p_workspace_id,
    jsonb_build_object('store', COALESCE(p_store, v_prev.store), 'student_count', v_limit,
                       'ends_at', v_end, 'will_renew', p_will_renew, 'sandbox', p_is_sandbox)
  );
  RETURN jsonb_build_object('applied', true, 'student_limit', v_limit, 'ends_at', v_end);
END;
$fn$;
REVOKE ALL ON FUNCTION public.apply_store_subscription(UUID, TIMESTAMPTZ, TEXT, TEXT, INTEGER, INTEGER, TEXT, TIMESTAMPTZ, TIMESTAMPTZ, BOOLEAN, BOOLEAN)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_store_subscription(UUID, TIMESTAMPTZ, TEXT, TEXT, INTEGER, INTEGER, TEXT, TIMESTAMPTZ, TIMESTAMPTZ, BOOLEAN, BOOLEAN)
  TO service_role;

-- ------------------------------------------------------------
-- Web siparişi: 180'deki tanım, serbest seçim yerine paket
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_billing_order(
  p_workspace_id  UUID,
  p_student_count INTEGER,
  p_months        INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_list     BIGINT;
  v_discount BIGINT := 0;
  v_gross    BIGINT;
  v_partner  JSONB;
  v_id       UUID;
BEGIN
  IF p_workspace_id IS NULL OR p_workspace_id NOT IN (SELECT public.my_member_workspace_ids(ARRAY['owner'])) THEN
    RAISE EXCEPTION 'Bu işlemi yalnız çalışma alanı sahibi yapabilir';
  END IF;

  -- YALNIZ PAKET SATILIR; tutar paket tablosundan okunur, istemciden değil.
  v_list := public.package_price_kurus(p_student_count, p_months);
  IF v_list IS NULL THEN
    RAISE EXCEPTION 'Bu paket satışta değil. Sayfayı yenileyip listeden bir paket seçin.';
  END IF;

  IF (SELECT COUNT(*) FROM public.students s WHERE s.workspace_id = p_workspace_id AND s.status = 'active') > p_student_count THEN
    RAISE EXCEPTION 'Aktif öğrenci sayınız bu paketin sınırını aşıyor. Daha büyük bir paket seçin.';
  END IF;

  -- ÇİFT ÖDEME ENGELİ: yenilenen mağaza aboneliği varken web'den satılmaz.
  IF EXISTS (
    SELECT 1 FROM public.store_subscriptions x
    WHERE x.workspace_id = p_workspace_id AND x.will_renew AND x.expires_at > NOW()
  ) THEN
    RAISE EXCEPTION 'Uygulamadan aldığınız plan sürüyor. Değişikliği telefonunuzun abonelik ayarlarından yapın.';
  END IF;

  v_partner := public.workspace_partner_discount(p_workspace_id);
  IF v_partner IS NOT NULL THEN
    v_discount := ROUND(v_list * (v_partner ->> 'rate')::NUMERIC)::BIGINT;
  END IF;
  v_gross := v_list - v_discount;

  INSERT INTO public.billing_orders (workspace_id, student_count, months, gross_kurus, list_kurus, discount_kurus)
  VALUES (p_workspace_id, p_student_count, p_months, v_gross, v_list, v_discount)
  RETURNING id INTO v_id;

  PERFORM public.log_audit_event(
    p_workspace_id, 'billing.order_created', 'billing_order', v_id,
    jsonb_build_object(
      'student_count', p_student_count, 'months', p_months, 'gross_kurus', v_gross,
      'list_kurus', v_list, 'discount_kurus', v_discount, 'partner_code', v_partner ->> 'code'
    )
  );

  RETURN jsonb_build_object(
    'order_id', v_id, 'gross_kurus', v_gross,
    'list_kurus', v_list, 'discount_kurus', v_discount
  );
END;
$fn$;
REVOKE ALL ON FUNCTION public.create_billing_order(UUID, INTEGER, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_billing_order(UUID, INTEGER, INTEGER) TO authenticated;


-- ------------------------------------------------------------
-- SÜRESİ BİTEN SAHİP DE SATIN ALABİLMELİ
--
-- has_workspace_role() erişim kapısını da (workspace_access_ok) sorar:
-- denemesi ya da lisansı biten sahip, tam satın alacağı anda "yalnız
-- sahip yapabilir" hatası alıyordu. Satın alma zinciri artık yalnız
-- ÜYELİĞE bakar (107'deki my_member_workspace_ids: sahip + alan askıda
-- ya da arşivde değil). Diğer satırlar önceki tanımla aynı.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.workspace_partner_discount(p_workspace_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_code TEXT;
  v_rate NUMERIC;
BEGIN
  IF p_workspace_id IS NULL OR p_workspace_id NOT IN (SELECT public.my_member_workspace_ids(ARRAY['owner'])) THEN
    RETURN NULL;
  END IF;

  SELECT p.code, p.customer_discount_rate INTO v_code, v_rate
  FROM public.workspaces w
  JOIN public.partners p ON p.id = w.referred_by_partner_id
  WHERE w.id = p_workspace_id AND p.status = 'active';

  IF v_code IS NULL OR v_rate IS NULL OR v_rate <= 0 THEN
    RETURN NULL;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.billing_orders
    WHERE workspace_id = p_workspace_id AND status = 'paid'
  ) THEN
    RETURN NULL;
  END IF;

  RETURN jsonb_build_object('code', v_code, 'rate', v_rate);
END;
$fn$;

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
  IF v_order.workspace_id IS NULL OR v_order.workspace_id NOT IN (SELECT public.my_member_workspace_ids(ARRAY['owner'])) THEN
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
  IF v_order.workspace_id IS NULL OR v_order.workspace_id NOT IN (SELECT public.my_member_workspace_ids(ARRAY['owner'])) THEN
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


-- Satın alma ekranının tek okuması. Süresi bitmiş alanda da çalışır
-- (öğrenci tablosu orada RLS ile kapalı). Sahip değilse NULL.
CREATE OR REPLACE FUNCTION public.get_purchase_state(p_workspace_id UUID)
RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
  SELECT jsonb_build_object(
    'plan', w.plan,
    'student_limit', w.student_limit,
    'active_students', (SELECT COUNT(*) FROM public.students s WHERE s.workspace_id = w.id AND s.status = 'active'),
    'trial_ends_at', w.trial_ends_at,
    'license_ends_at', (SELECT l.ends_at FROM public.workspace_licenses l WHERE l.workspace_id = w.id AND l.status = 'active'),
    'partner_discount', public.workspace_partner_discount(w.id),
    'store', (
      SELECT jsonb_build_object('store', x.store, 'student_count', x.student_count, 'months', x.months,
                                'expires_at', x.expires_at, 'will_renew', x.will_renew)
      FROM public.store_subscriptions x WHERE x.workspace_id = w.id AND x.expires_at > NOW()
    )
  )
  FROM public.workspaces w
  WHERE w.id = p_workspace_id
    AND w.id IN (SELECT public.my_member_workspace_ids(ARRAY['owner']));
$fn$;
REVOKE ALL ON FUNCTION public.get_purchase_state(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_purchase_state(UUID) TO authenticated;


-- ------------------------------------------------------------
-- Ödeme kapanışı: 059'daki tanım, iki satır farkla (yukarıdaki 3. madde)
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.settle_billing_order(
  p_order_id            UUID,
  p_provider_payment_id TEXT,
  p_provider_reference  TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_order      public.billing_orders%ROWTYPE;
  v_current    TIMESTAMPTZ;
  v_new_end    TIMESTAMPTZ;
  v_limit      INTEGER;
  v_partner_id UUID;
  v_rate       NUMERIC(5,4);
  v_net        BIGINT;
BEGIN
  SELECT * INTO v_order FROM public.billing_orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Sipariş bulunamadı'; END IF;

  IF v_order.status = 'paid' THEN
    RETURN jsonb_build_object('order_id', p_order_id, 'already_settled', true);
  END IF;

  UPDATE public.billing_orders
  SET status = 'paid',
      provider_payment_id = p_provider_payment_id,
      paid_at = NOW(),
      updated_at = NOW()
  WHERE id = p_order_id;

  SELECT ends_at INTO v_current
  FROM public.workspace_licenses
  WHERE workspace_id = v_order.workspace_id AND status = 'active';

  v_new_end := GREATEST(COALESCE(v_current, NOW()), NOW())
               + (v_order.months || ' months')::INTERVAL;

  -- 204: yalnız SÜREN lisansın büyük sınırı korunur; bitmiş lisanstan
  -- sonra alınan küçük paket kendi sınırıyla başlar.
  SELECT CASE WHEN ends_at > NOW() THEN GREATEST(v_order.student_count, COALESCE(student_count, 0)) ELSE v_order.student_count END
  INTO v_limit
  FROM public.workspace_licenses
  WHERE workspace_id = v_order.workspace_id AND status = 'active';

  v_limit := COALESCE(v_limit, v_order.student_count);

  IF v_current IS NULL THEN
    INSERT INTO public.workspace_licenses (
      workspace_id, provider, provider_reference,
      student_count, status, starts_at, ends_at
    )
    VALUES (
      v_order.workspace_id, v_order.provider, p_provider_reference,
      v_limit, 'active', NOW(), v_new_end
    );
  ELSE
    UPDATE public.workspace_licenses
    SET student_count = v_limit,
        status = 'active',
        ends_at = v_new_end,
        provider = v_order.provider,
        provider_reference = COALESCE(p_provider_reference, provider_reference),
        updated_at = NOW()
    WHERE workspace_id = v_order.workspace_id AND status = 'active';
  END IF;

  UPDATE public.workspaces
  SET plan = 'licensed',
      student_limit = v_limit,
      trial_ends_at = NULL,
      status = 'active',
      updated_at = NOW()
  WHERE id = v_order.workspace_id;

  -- ---- PARTNER HAKEDİŞİ ----
  SELECT w.referred_by_partner_id, p.commission_rate
  INTO v_partner_id, v_rate
  FROM public.workspaces w
  JOIN public.partners p ON p.id = w.referred_by_partner_id
  WHERE w.id = v_order.workspace_id AND p.status = 'active';

  IF v_partner_id IS NOT NULL THEN
    -- KDV HARİÇ MATRAH. Fiyatlar KDV dahil yayınlanıyor; KDV devlete
    -- gidiyor ve bizim gelirimiz değil. Brüt üzerinden komisyon
    -- ödemek, olmayan bir gelirin payını dağıtmak olurdu.
    -- Formül lib/billing/pricing.ts'teki splitVat ile aynı.
    v_net := ROUND(v_order.gross_kurus / 1.20);

    INSERT INTO public.partner_commissions (
      partner_id, workspace_id, billing_order_id,
      base_kurus, commission_rate, commission_kurus
    )
    VALUES (
      v_partner_id, v_order.workspace_id, p_order_id,
      v_net, v_rate, ROUND(v_net * v_rate)
    )
    ON CONFLICT (billing_order_id) DO NOTHING;
  END IF;

  PERFORM public.log_audit_event(
    v_order.workspace_id, 'billing.order_paid', 'billing_order', p_order_id,
    jsonb_build_object(
      'student_count', v_order.student_count,
      'months', v_order.months,
      'gross_kurus', v_order.gross_kurus,
      'license_ends_at', v_new_end,
      'partner_id', v_partner_id
    )
  );

  RETURN jsonb_build_object(
    'order_id', p_order_id,
    'student_limit', v_limit,
    'ends_at', v_new_end
  );
END;
$fn$;
REVOKE ALL ON FUNCTION public.settle_billing_order(UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_billing_order(UUID, TEXT, TEXT) TO service_role;


-- ------------------------------------------------------------
-- Yeni denemenin öğrenci sınırı (apps/web/lib/plans.ts TRIAL_STUDENT_LIMIT)
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._trial_student_limit()
RETURNS TRIGGER LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $fn$
BEGIN
  IF NEW.plan = 'trial' AND NEW.type = 'individual' AND NEW.student_limit IS NULL THEN
    NEW.student_limit := 3;
  END IF;
  RETURN NEW;
END;
$fn$;
REVOKE ALL ON FUNCTION public._trial_student_limit() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS workspaces_trial_student_limit ON public.workspaces;
CREATE TRIGGER workspaces_trial_student_limit
  BEFORE INSERT ON public.workspaces
  FOR EACH ROW EXECUTE FUNCTION public._trial_student_limit();


DO $dogrulama$
BEGIN
  IF (SELECT count(*) FROM public.license_packages) < 3
     OR public.package_price_kurus(5, 1) IS NULL OR public.package_price_kurus(20, 12) IS NULL
     OR public.package_price_kurus(7, 1) IS NOT NULL OR public.package_price_kurus(5, 6) IS NOT NULL THEN
    RAISE EXCEPTION '204 DOĞRULAMA: paket fiyatları beklenen gibi değil.';
  END IF;
  IF has_table_privilege('authenticated', 'public.license_packages', 'UPDATE')
     OR has_table_privilege('authenticated', 'public.store_subscriptions', 'INSERT')
     OR has_table_privilege('authenticated', 'public.store_subscriptions', 'UPDATE')
     OR has_table_privilege('anon', 'public.store_subscriptions', 'SELECT') THEN
    RAISE EXCEPTION '204 DOĞRULAMA: tablo istemciden yazılabiliyor ya da ziyaretçiye açık.';
  END IF;
  IF has_function_privilege('authenticated', 'public.apply_store_subscription(uuid, timestamptz, text, text, integer, integer, text, timestamptz, timestamptz, boolean, boolean)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.settle_billing_order(uuid, text, text)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.admin_set_packages(text, jsonb)', 'EXECUTE') THEN
    RAISE EXCEPTION '204 DOĞRULAMA: sunucu işlevi istemciye açık.';
  END IF;
  RAISE NOTICE '204: paketler ve mağaza aboneliği hazır.';
END;
$dogrulama$;

NOTIFY pgrst, 'reload schema';
