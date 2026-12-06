-- ============================================================
-- 180 — Partner indirimi ve 14 günlük hakediş (İnceleme raporu §4.4,
--       ürün kararı 06.12.2026)
--
-- 1) PARTNER İNDİRİMİ. Partner koduyla gelen koç, alanının İLK ödemesinde
--    partnerin indirim oranı kadar (varsayılan %10) daha az öder. Oran
--    partner başına yönetimden ayarlanır (0–%50).
--
--    Uygunluk kuralı TEK YERDE: workspace_partner_discount(). Hem sipariş
--    oluşturma hem ödeme ekranı onu çağırır; ekranda gösterilen indirim
--    ile tahsil edilen tutar ayrışamaz. Tutar yine yalnız SQL'de
--    hesaplanır, istemci fiyat gönderemez.
--
--    Komisyon indirimli brüt üzerinden hesaplanır: settle_billing_order
--    zaten gross_kurus kullanıyor, değişmedi.
--
-- 2) 14 GÜNLÜK HAKEDİŞ. Komisyon sipariş ödenince 'pending' doğar; 14
--    günlük iade süresi dolunca cron approve_matured_commissions() ile
--    'approved' (ödenebilir) olur. Yönetim artık yalnız 'approved'
--    komisyonu ödendi işaretleyebilir. İptal elle kalır (kodda iade akışı
--    yok).
--
-- GERİ ALMA: 058 create_billing_order, 129 admin_mark_commissions_paid ve
-- 060 admin_list_partners gövdeleri; yeni fonksiyonlar DROP; kolonlar DROP.
-- ============================================================

-- ------------------------------------------------------------
-- Kolonlar
-- ------------------------------------------------------------
ALTER TABLE public.partners
  ADD COLUMN IF NOT EXISTS customer_discount_rate NUMERIC(5,4) NOT NULL DEFAULT 0.10;
ALTER TABLE public.partners DROP CONSTRAINT IF EXISTS partners_customer_discount_rate_check;
ALTER TABLE public.partners ADD CONSTRAINT partners_customer_discount_rate_check
  CHECK (customer_discount_rate >= 0 AND customer_discount_rate <= 0.5);

-- list_kurus: süre/adet indirimleri uygulanmış, partner indirimi ÖNCESİ tutar.
-- Eski siparişlerde NULL (o zaman partner indirimi yoktu).
ALTER TABLE public.billing_orders ADD COLUMN IF NOT EXISTS list_kurus BIGINT;
ALTER TABLE public.billing_orders ADD COLUMN IF NOT EXISTS discount_kurus BIGINT NOT NULL DEFAULT 0;
ALTER TABLE public.billing_orders DROP CONSTRAINT IF EXISTS billing_orders_discount_check;
ALTER TABLE public.billing_orders ADD CONSTRAINT billing_orders_discount_check
  CHECK (discount_kurus >= 0 AND (list_kurus IS NULL OR discount_kurus <= list_kurus));


-- ------------------------------------------------------------
-- Uygunluk: { code, rate } ya da NULL
--
-- Yalnız alan SAHİBİ sorabilir (ödeme ekranı ve sipariş oluşturma zaten
-- sahibe özel). Koşullar: alan bir partnerle gelmiş, partner aktif, oran
-- sıfırdan büyük, alanın daha önce ÖDENMİŞ siparişi yok.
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
  IF NOT public.has_workspace_role(p_workspace_id, ARRAY['owner']) THEN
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
REVOKE ALL ON FUNCTION public.workspace_partner_discount(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.workspace_partner_discount(UUID) TO authenticated;


-- ------------------------------------------------------------
-- create_billing_order (058 gövdesi + partner indirimi)
--
-- İndirim, süre/adet indirimli tutara uygulanır ve bir kez yuvarlanır:
-- gross = list − ROUND(list × oran). TS karşılığı
-- lib/billing/pricing.ts applyPartnerDiscount (eşitlik testi var).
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
  IF NOT public.has_workspace_role(p_workspace_id, ARRAY['owner']) THEN
    RAISE EXCEPTION 'Bu işlemi yalnız çalışma alanı sahibi yapabilir';
  END IF;

  IF p_student_count IS NULL OR p_student_count < 1 THEN
    RAISE EXCEPTION 'Geçerli bir öğrenci sayısı girin';
  END IF;

  IF p_student_count > 500 THEN
    RAISE EXCEPTION '500 üzeri öğrenci için bizimle iletişime geçin';
  END IF;

  IF p_months IS NULL OR p_months < 1 OR p_months > 12 THEN
    RAISE EXCEPTION 'Süre 1 ile 12 ay arasında olmalı';
  END IF;

  v_list := public.license_price_kurus(p_student_count, p_months);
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
-- Yönetim: partner indirim oranı (gerekçeli, yönetim kaydına yazılır)
--
-- admin_update_partner'ın imzası değiştirilmedi (129 bekçisi ve istemci
-- şemaları ona bağlı); oran ayrı işlem.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_set_partner_discount(
  p_partner_id UUID,
  p_reason     TEXT,
  p_rate       NUMERIC
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_old public.partners%ROWTYPE;
BEGIN
  IF NOT public.is_platform_admin() THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;
  PERFORM public.require_admin_reason(p_reason);

  IF p_rate IS NULL OR p_rate < 0 OR p_rate > 0.5 THEN
    RAISE EXCEPTION 'İndirim oranı 0 ile 0,5 arasında olmalı';
  END IF;

  SELECT * INTO v_old FROM public.partners WHERE id = p_partner_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Partner bulunamadı';
  END IF;

  UPDATE public.partners
  SET customer_discount_rate = p_rate, updated_at = NOW()
  WHERE id = p_partner_id;

  PERFORM public.record_admin_action(
    'partner.discount', NULL, p_partner_id, p_reason,
    jsonb_build_object('partner', v_old.name, 'customer_discount_rate', v_old.customer_discount_rate),
    jsonb_build_object('partner', v_old.name, 'customer_discount_rate', p_rate)
  );

  RETURN jsonb_build_object('partner_id', p_partner_id, 'customer_discount_rate', p_rate);
END;
$fn$;
REVOKE ALL ON FUNCTION public.admin_set_partner_discount(UUID, TEXT, NUMERIC) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_partner_discount(UUID, TEXT, NUMERIC) TO authenticated;


-- ------------------------------------------------------------
-- 14 günlük hakediş — yalnız sunucu (cron) çağırır
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.approve_matured_commissions()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_count INTEGER;
BEGIN
  UPDATE public.partner_commissions c
  SET status = 'approved', updated_at = NOW()
  FROM public.billing_orders o
  WHERE o.id = c.billing_order_id
    AND c.status = 'pending'
    AND o.status = 'paid'
    AND COALESCE(o.paid_at, o.updated_at) < NOW() - INTERVAL '14 days';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$fn$;
REVOKE ALL ON FUNCTION public.approve_matured_commissions() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.approve_matured_commissions() TO service_role;


-- ------------------------------------------------------------
-- Ödendi işareti yalnız ödenebilir ('approved') hakedişte (129 gövdesi)
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_mark_commissions_paid(p_partner_id UUID, p_reason TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_count INTEGER;
  v_kurus BIGINT;
  v_name  TEXT;
BEGIN
  IF NOT public.is_platform_admin() THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;
  PERFORM public.require_admin_reason(p_reason);

  SELECT name INTO v_name FROM public.partners WHERE id = p_partner_id;
  IF v_name IS NULL THEN
    RAISE EXCEPTION 'Partner bulunamadı';
  END IF;

  WITH marked AS (
    UPDATE public.partner_commissions
    SET status = 'paid', paid_at = NOW(), updated_at = NOW()
    WHERE partner_id = p_partner_id AND status = 'approved'
    RETURNING commission_kurus
  )
  SELECT COUNT(*), COALESCE(SUM(commission_kurus), 0) INTO v_count, v_kurus FROM marked;

  IF v_count = 0 THEN
    RAISE EXCEPTION 'Ödenebilir hakediş yok (14 günlük iade süresi dolmamış olabilir).';
  END IF;

  PERFORM public.record_admin_action(
    'partner.commissions_paid', NULL, p_partner_id, p_reason,
    jsonb_build_object('partner', v_name, 'status', 'approved'),
    jsonb_build_object('partner', v_name, 'status', 'paid', 'marked', v_count, 'commission_kurus', v_kurus)
  );

  RETURN jsonb_build_object('marked', v_count, 'commission_kurus', v_kurus);
END;
$fn$;
REVOKE ALL ON FUNCTION public.admin_mark_commissions_paid(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_mark_commissions_paid(UUID, TEXT) TO authenticated;


-- ------------------------------------------------------------
-- admin_list_partners: indirim oranı ve ödenebilir tutar eklendi.
-- Dönüş tipi değiştiği için DROP + CREATE.
-- ------------------------------------------------------------
DROP FUNCTION IF EXISTS public.admin_list_partners();
CREATE OR REPLACE FUNCTION public.admin_list_partners()
RETURNS TABLE (
  partner_id             UUID,
  code                   TEXT,
  name                   TEXT,
  email                  TEXT,
  commission_rate        NUMERIC,
  customer_discount_rate NUMERIC,
  status                 TEXT,
  referral_count         INTEGER,
  paying_count           INTEGER,
  total_kurus            BIGINT,
  unpaid_kurus           BIGINT,
  payable_kurus          BIGINT
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
BEGIN
  IF NOT public.is_platform_admin() THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;

  RETURN QUERY
  SELECT
    pt.id, pt.code, pt.name, pt.email, pt.commission_rate, pt.customer_discount_rate, pt.status,
    (SELECT COUNT(*)::INTEGER FROM public.workspaces w
      WHERE w.referred_by_partner_id = pt.id),
    (SELECT COUNT(DISTINCT c.workspace_id)::INTEGER FROM public.partner_commissions c
      WHERE c.partner_id = pt.id),
    COALESCE((SELECT SUM(c.commission_kurus) FROM public.partner_commissions c
      WHERE c.partner_id = pt.id AND c.status <> 'cancelled'), 0)::BIGINT,
    COALESCE((SELECT SUM(c.commission_kurus) FROM public.partner_commissions c
      WHERE c.partner_id = pt.id AND c.status IN ('pending', 'approved')), 0)::BIGINT,
    COALESCE((SELECT SUM(c.commission_kurus) FROM public.partner_commissions c
      WHERE c.partner_id = pt.id AND c.status = 'approved'), 0)::BIGINT
  FROM public.partners pt
  ORDER BY pt.created_at DESC;
END;
$fn$;
REVOKE ALL ON FUNCTION public.admin_list_partners() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_partners() TO authenticated;


-- ------------------------------------------------------------
-- Doğrulama
-- ------------------------------------------------------------
DO $dogrulama$
BEGIN
  IF has_function_privilege('authenticated', 'public.approve_matured_commissions()', 'EXECUTE') THEN
    RAISE EXCEPTION '180 DOĞRULAMA: approve_matured_commissions istemci rollerine açık.';
  END IF;
  IF has_function_privilege('anon', 'public.workspace_partner_discount(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION '180 DOĞRULAMA: workspace_partner_discount anon''a açık.';
  END IF;
  IF pg_get_functiondef('public.create_billing_order(uuid,integer,integer)'::regprocedure)
     NOT LIKE '%workspace_partner_discount%' THEN
    RAISE EXCEPTION '180 DOĞRULAMA: create_billing_order indirimi uygulamıyor.';
  END IF;
  IF pg_get_functiondef('public.admin_set_partner_discount(uuid,text,numeric)'::regprocedure)
     NOT LIKE '%record_admin_action%' THEN
    RAISE EXCEPTION '180 DOĞRULAMA: indirim değişikliği yönetim kaydına yazmıyor.';
  END IF;
  RAISE NOTICE '180: partner indirimi ve 14 günlük hakediş hazır.';
END;
$dogrulama$;
