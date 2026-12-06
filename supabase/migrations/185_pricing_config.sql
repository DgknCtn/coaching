-- ============================================================
-- 185 — Fiyatlar yönetim panelinden düzenlenir (06.12.2026)
--
-- Taban fiyat, süre indirimi tablosu ve adet indirimi kademeleri artık
-- 065'te sabit değil, TEK SATIRLIK pricing_config tablosunda. Ödenecek
-- tutarın otoritesi yine SQL: license_price_kurus bu tablodan okur;
-- vitrin ve ödeme ekranı aynı satırı okuyup canlı hesap yapar.
--
-- DEĞİŞMEYENLER: 12 ay üst sınırı ve 500 öğrenci self-servis sınırı
-- (create_billing_order, 180). GEÇMİŞ SİPARİŞLER etkilenmez:
-- billing_orders.gross_kurus sipariş anında dondurulmuştur.
--
-- YAZMA yalnız admin_set_pricing ile: platform yöneticisi, gerekçe
-- zorunlu, değişiklik admin_actions'a önce/sonra değerleriyle yazılır.
-- OKUMA herkese açık (fiyat zaten vitrinde yayımlanıyor).
--
-- Tohum değerleri 065 ile birebir aynı: uygulandığı an hiçbir fiyat
-- değişmez. TS varsayılanıyla eşitliği tests/pricing-sql-parity.test.ts.
--
-- GERİ ALMA: 065'teki üç fonksiyonu yeniden çalıştır; DROP FUNCTION
--            admin_set_pricing; DROP TABLE pricing_config.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.pricing_config (
  id                            SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  base_per_student_month_kurus  BIGINT NOT NULL CHECK (base_per_student_month_kurus BETWEEN 100 AND 100000000),
  -- [1] = 1 ay ... [12] = 12 ay, yüzde.
  duration_discounts            INTEGER[] NOT NULL CHECK (array_length(duration_discounts, 1) = 12),
  -- [{"min": 1, "percent": 0}, ...] min artan sırada; ilki 1.
  volume_tiers                  JSONB NOT NULL CHECK (jsonb_typeof(volume_tiers) = 'array'),
  updated_at                    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by_profile_id         UUID REFERENCES public.profiles(id) ON DELETE SET NULL
);

-- PARITY-BEGIN base
-- 100000
-- PARITY-END base
-- PARITY-BEGIN duration
-- 1:0 2:10 3:15 4:18 5:21 6:25 7:27 8:28 9:30 10:32 11:33 12:35
-- PARITY-END duration
-- PARITY-BEGIN volume
-- 1:0 5:5 10:10 20:15 50:20 100:25
-- PARITY-END volume
INSERT INTO public.pricing_config (id, base_per_student_month_kurus, duration_discounts, volume_tiers)
VALUES (
  1,
  100000,
  ARRAY[0, 10, 15, 18, 21, 25, 27, 28, 30, 32, 33, 35],
  '[{"min":1,"percent":0},{"min":5,"percent":5},{"min":10,"percent":10},{"min":20,"percent":15},{"min":50,"percent":20},{"min":100,"percent":25}]'::JSONB
)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.pricing_config ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pricing_config FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.pricing_config TO anon, authenticated, service_role;

DROP POLICY IF EXISTS pricing_config_read ON public.pricing_config;
CREATE POLICY pricing_config_read ON public.pricing_config
  FOR SELECT TO anon, authenticated USING (TRUE);


-- ------------------------------------------------------------
-- Fiyat fonksiyonları tablodan okur (065'in yerine). IMMUTABLE değil
-- STABLE: sonuç artık tabloya bağlı.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.license_duration_discount(p_months INTEGER)
RETURNS INTEGER LANGUAGE sql STABLE
SET search_path = public, pg_temp
AS $fn$
  SELECT COALESCE((SELECT duration_discounts[p_months] FROM public.pricing_config WHERE id = 1), 0);
$fn$;

CREATE OR REPLACE FUNCTION public.license_volume_discount(p_students INTEGER)
RETURNS INTEGER LANGUAGE sql STABLE
SET search_path = public, pg_temp
AS $fn$
  -- Eşleşen EN BÜYÜK eşik geçerli (TS volumeDiscountPercent ile aynı).
  SELECT COALESCE((
    SELECT (t->>'percent')::INTEGER
    FROM public.pricing_config c, jsonb_array_elements(c.volume_tiers) t
    WHERE c.id = 1 AND (t->>'min')::INTEGER <= p_students
    ORDER BY (t->>'min')::INTEGER DESC
    LIMIT 1
  ), 0);
$fn$;

CREATE OR REPLACE FUNCTION public.license_price_kurus(
  p_students INTEGER,
  p_months   INTEGER
)
RETURNS BIGINT LANGUAGE sql STABLE
SET search_path = public, pg_temp
AS $fn$
  -- Yuvarlama TEK YERDE, indirim çarpımından sonra (quote() ile aynı sıra).
  SELECT ROUND(
    ((SELECT base_per_student_month_kurus FROM public.pricing_config WHERE id = 1)::NUMERIC * p_students * p_months)
    * ((100 - public.license_duration_discount(p_months))::NUMERIC / 100)
    * ((100 - public.license_volume_discount(p_students))::NUMERIC / 100)
  )::BIGINT;
$fn$;


-- ------------------------------------------------------------
-- Yönetici: fiyatı değiştir
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_set_pricing(
  p_reason     TEXT,
  p_base_kurus BIGINT,
  p_durations  INTEGER[],
  p_volume     JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_old   public.pricing_config%ROWTYPE;
  v_prev  INTEGER;
  v_min   INTEGER;
  v_pct   INTEGER;
  v_tier  JSONB;
  i       INTEGER;
BEGIN
  IF NOT public.is_platform_admin() THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;
  PERFORM public.require_admin_reason(p_reason);

  IF p_base_kurus IS NULL OR p_base_kurus < 100 OR p_base_kurus > 100000000 THEN
    RAISE EXCEPTION 'Taban fiyat 1 ₺ ile 1.000.000 ₺ arasında olmalı';
  END IF;

  -- Süre indirimi: 12 değer, 0–90, uzun süre kısa süreden pahalı olamaz.
  IF p_durations IS NULL OR array_length(p_durations, 1) <> 12 THEN
    RAISE EXCEPTION 'Süre indirimi 12 ayın her biri için girilmeli';
  END IF;
  v_prev := -1;
  FOR i IN 1..12 LOOP
    IF p_durations[i] IS NULL OR p_durations[i] < 0 OR p_durations[i] > 90 THEN
      RAISE EXCEPTION 'Süre indirimi % ay için 0 ile 90 arasında olmalı', i;
    END IF;
    IF p_durations[i] < v_prev THEN
      RAISE EXCEPTION 'Süre indirimi azalamaz: % ay, % aydan düşük', i, i - 1;
    END IF;
    v_prev := p_durations[i];
  END LOOP;

  -- Adet kademeleri: ilki 1 öğrenci, eşikler artan, yüzdeler azalmayan.
  IF p_volume IS NULL OR jsonb_typeof(p_volume) <> 'array' OR jsonb_array_length(p_volume) < 1
     OR jsonb_array_length(p_volume) > 12 THEN
    RAISE EXCEPTION 'Adet indirimi 1 ile 12 kademe arasında olmalı';
  END IF;
  v_prev := -1;
  v_min := 0;
  FOR v_tier IN SELECT * FROM jsonb_array_elements(p_volume) LOOP
    IF jsonb_typeof(v_tier->'min') <> 'number' OR jsonb_typeof(v_tier->'percent') <> 'number' THEN
      RAISE EXCEPTION 'Her kademe {min, percent} sayılarından oluşmalı';
    END IF;
    IF (v_tier->>'min')::INTEGER <= v_min THEN
      RAISE EXCEPTION 'Kademe eşikleri artan sırada olmalı';
    END IF;
    v_min := (v_tier->>'min')::INTEGER;
    v_pct := (v_tier->>'percent')::INTEGER;
    IF v_pct < 0 OR v_pct > 90 OR v_pct < v_prev THEN
      RAISE EXCEPTION 'Kademe yüzdeleri 0–90 arasında ve azalmayan olmalı';
    END IF;
    v_prev := v_pct;
  END LOOP;
  IF (p_volume->0->>'min')::INTEGER <> 1 THEN
    RAISE EXCEPTION 'İlk kademe 1 öğrenciden başlamalı';
  END IF;

  SELECT * INTO v_old FROM public.pricing_config WHERE id = 1 FOR UPDATE;

  UPDATE public.pricing_config
  SET base_per_student_month_kurus = p_base_kurus,
      duration_discounts = p_durations,
      volume_tiers = p_volume,
      updated_at = NOW(),
      updated_by_profile_id = public.current_profile_id()
  WHERE id = 1;

  PERFORM public.record_admin_action(
    'pricing.update', NULL, NULL, p_reason,
    jsonb_build_object('base_kurus', v_old.base_per_student_month_kurus,
                       'durations', to_jsonb(v_old.duration_discounts), 'volume', v_old.volume_tiers),
    jsonb_build_object('base_kurus', p_base_kurus, 'durations', to_jsonb(p_durations), 'volume', p_volume)
  );

  RETURN jsonb_build_object('base_kurus', p_base_kurus);
END;
$fn$;
REVOKE ALL ON FUNCTION public.admin_set_pricing(TEXT, BIGINT, INTEGER[], JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_pricing(TEXT, BIGINT, INTEGER[], JSONB) TO authenticated;


DO $dogrulama$
BEGIN
  -- Tohum değerleriyle fiyat 065 ile aynı kalmalı.
  IF public.license_price_kurus(1, 1) <> 100000
     OR public.license_price_kurus(10, 12) <> ROUND(100000::NUMERIC * 10 * 12 * 0.65 * 0.90) THEN
    RAISE EXCEPTION '185 DOĞRULAMA: tohum fiyatı 065 ile aynı değil (1×1=%, 10×12=%).',
      public.license_price_kurus(1, 1), public.license_price_kurus(10, 12);
  END IF;
  IF has_table_privilege('anon', 'public.pricing_config', 'UPDATE')
     OR has_table_privilege('authenticated', 'public.pricing_config', 'UPDATE') THEN
    RAISE EXCEPTION '185 DOĞRULAMA: fiyat tablosu doğrudan yazılabiliyor.';
  END IF;
  RAISE NOTICE '185: fiyatlar pricing_config''ten okunuyor.';
END;
$dogrulama$;
