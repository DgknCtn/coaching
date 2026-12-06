-- ============================================================
-- 184 — Yapay zekâ çalışma planı taslağı kotası (İnceleme raporu
--       §5.1-4, PRD 10.15; 06.12.2026)
--
-- consume_ai_quota (146) yeni türü tanır: 'plan_draft'. Kota aynı
-- havuzdan (alan başına ayda 100) düşer; tanım 146'nın birebir kopyası,
-- yalnız tür listesi genişledi.
--
-- GERİ ALMA: 146'daki tanımı yeniden çalıştır.
-- ============================================================

-- Tablonun satır içi CHECK'i (146) Postgres'in verdiği adla duruyor.
ALTER TABLE public.ai_usage DROP CONSTRAINT IF EXISTS ai_usage_kind_check;
ALTER TABLE public.ai_usage ADD CONSTRAINT ai_usage_kind_check
  CHECK (kind IN ('coach_summary', 'parent_draft', 'plan_draft'));

CREATE OR REPLACE FUNCTION public.consume_ai_quota(p_workspace_id UUID, p_kind TEXT)
RETURNS INTEGER
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  c_limit CONSTANT INTEGER := 100;
  v_month_start TIMESTAMPTZ;
  v_used INTEGER;
BEGIN
  IF NOT public.has_workspace_role(p_workspace_id, ARRAY['owner', 'teacher']) THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;
  IF p_kind NOT IN ('coach_summary', 'parent_draft', 'plan_draft') THEN
    RAISE EXCEPTION 'Invalid kind';
  END IF;

  -- Aynı alan için eşzamanlı çağrılar sırayla sayılsın.
  PERFORM pg_advisory_xact_lock(hashtext('ai_quota:' || p_workspace_id::TEXT));

  v_month_start := date_trunc('month', NOW() AT TIME ZONE 'Europe/Istanbul') AT TIME ZONE 'Europe/Istanbul';
  SELECT COUNT(*) INTO v_used FROM public.ai_usage
  WHERE workspace_id = p_workspace_id AND created_at >= v_month_start;

  IF v_used >= c_limit THEN
    RETURN -1;
  END IF;

  INSERT INTO public.ai_usage (workspace_id, kind) VALUES (p_workspace_id, p_kind);
  RETURN c_limit - v_used - 1;
END;
$fn$;
REVOKE ALL ON FUNCTION public.consume_ai_quota(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.consume_ai_quota(UUID, TEXT) TO authenticated;

DO $dogrulama$
BEGIN
  IF pg_get_functiondef('public.consume_ai_quota(uuid, text)'::regprocedure) NOT LIKE '%plan_draft%' THEN
    RAISE EXCEPTION '184 DOĞRULAMA: plan_draft türü eklenmedi.';
  END IF;
  IF has_function_privilege('anon', 'public.consume_ai_quota(uuid, text)', 'EXECUTE') THEN
    RAISE EXCEPTION '184 DOĞRULAMA: kota fonksiyonu anon''a açık.';
  END IF;
  RAISE NOTICE '184: plan taslağı kotası hazır.';
END;
$dogrulama$;
