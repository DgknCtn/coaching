-- ============================================================
-- 203 — KOÇ TANITIM SAYFASI VE ÖN GÖRÜŞME İSTEĞİ
--
-- Koç, adını ve çalışma biçimini anlatan herkese açık bir sayfa
-- (/koc/<adres>) yayınlayabilir. Varsayılan KAPALI: yayın koçun kararıdır.
-- Ziyaretçi (anon) iki tabloya da erişemez:
--   * sayfayı coach_page_public verir; yalnız yayında olan ve hesabı
--     kullanılabilir (workspace_access_ok) koçunkini, kimlik alanları olmadan.
--   * isteği yalnız SUNUCU yazar (submit_coach_lead → service_role):
--     hız sınırı istemciden atlanamaz. Sayfa başına günde en çok 20 istek.
-- İstekler 180 gün sonra silinir (purge_coach_leads, gecelik iş).
--
-- Uygulanmazsa: "Tanıtım sayfam" ekranı "henüz açılmadı" der, /koc/* 404 verir.
-- GERİ ALMA: DROP TABLE public.coach_leads, public.coach_pages CASCADE;
--   DROP FUNCTION coach_page_public, submit_coach_lead, purge_coach_leads;
--   check_rate_limit için 199'u yeniden çalıştırın.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.coach_pages (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  profile_id   UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  slug         TEXT NOT NULL UNIQUE
    CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND char_length(slug) BETWEEN 3 AND 60
           AND slug NOT IN ('admin', 'destek', 'iz', 'yonetim', 'resmi', 'koc')),
  display_name TEXT NOT NULL CHECK (char_length(btrim(display_name)) BETWEEN 2 AND 80),
  headline     TEXT CHECK (char_length(headline) <= 120),
  about        TEXT CHECK (char_length(about) <= 1500),
  tags         TEXT[] NOT NULL DEFAULT '{}' CHECK (cardinality(tags) <= 8 AND char_length(array_to_string(tags, '')) <= 240),
  city         TEXT CHECK (char_length(city) <= 60),
  online       BOOLEAN NOT NULL DEFAULT TRUE,
  published    BOOLEAN NOT NULL DEFAULT FALSE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (workspace_id, profile_id)
);
CREATE INDEX IF NOT EXISTS coach_pages_profile_idx ON public.coach_pages (profile_id);

CREATE TABLE IF NOT EXISTS public.coach_leads (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  page_id    UUID NOT NULL REFERENCES public.coach_pages(id) ON DELETE CASCADE,
  name       TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 80),
  phone      TEXT NOT NULL CHECK (char_length(btrim(phone)) BETWEEN 10 AND 20),
  applicant  TEXT NOT NULL CHECK (applicant IN ('parent', 'student')),
  grade      TEXT CHECK (char_length(grade) <= 40),
  note       TEXT CHECK (char_length(note) <= 500),
  status     TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'closed')),
  consent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS coach_leads_page_idx ON public.coach_leads (page_id, created_at DESC);
CREATE INDEX IF NOT EXISTS coach_leads_created_idx ON public.coach_leads (created_at);

ALTER TABLE public.coach_pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coach_leads ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.coach_pages, public.coach_leads FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.coach_pages TO authenticated;
-- İsteğin içeriği değiştirilemez; koç yalnız durumunu yazar ya da siler.
GRANT SELECT, DELETE ON public.coach_leads TO authenticated;
GRANT UPDATE (status) ON public.coach_leads TO authenticated;
GRANT ALL ON public.coach_pages, public.coach_leads TO service_role;

DROP POLICY IF EXISTS coach_pages_own ON public.coach_pages;
CREATE POLICY coach_pages_own ON public.coach_pages
  FOR ALL
  USING (
    profile_id = (SELECT public.current_profile_id())
    AND workspace_id IN (SELECT public.my_workspace_ids(ARRAY['owner'::text, 'teacher'::text]))
  )
  WITH CHECK (
    profile_id = (SELECT public.current_profile_id())
    AND workspace_id IN (SELECT public.my_workspace_ids(ARRAY['owner'::text, 'teacher'::text]))
  );

-- Alt sorgu coach_pages'in kendi politikasından geçer: yalnız kendi sayfası.
DROP POLICY IF EXISTS coach_leads_own ON public.coach_leads;
CREATE POLICY coach_leads_own ON public.coach_leads
  FOR ALL
  USING (page_id IN (SELECT id FROM public.coach_pages WHERE profile_id = (SELECT public.current_profile_id())))
  WITH CHECK (page_id IN (SELECT id FROM public.coach_pages WHERE profile_id = (SELECT public.current_profile_id())));

-- Yayında mı: sayfa açık, hesap kullanılabilir, koç hâlâ alanın üyesi.
CREATE OR REPLACE FUNCTION public._live_coach_page(p_slug TEXT)
RETURNS SETOF public.coach_pages
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
  SELECT c.* FROM public.coach_pages c
  WHERE c.slug = p_slug
    AND c.published
    AND public.workspace_access_ok(c.workspace_id)
    AND EXISTS (
      SELECT 1 FROM public.workspace_members m
      WHERE m.workspace_id = c.workspace_id AND m.profile_id = c.profile_id
        AND m.status = 'active' AND m.role IN ('owner', 'teacher')
    );
$fn$;
REVOKE ALL ON FUNCTION public._live_coach_page(TEXT) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.coach_page_public(p_slug TEXT)
RETURNS JSONB
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
  SELECT jsonb_build_object(
    'slug', slug, 'display_name', display_name, 'headline', headline,
    'about', about, 'tags', tags, 'city', city, 'online', online
  )
  FROM public._live_coach_page(p_slug);
$fn$;
REVOKE ALL ON FUNCTION public.coach_page_public(TEXT) FROM PUBLIC, anon, authenticated;
-- Sayfa her zaman oturumsuz istemciyle okunur; oturumlu role gerek yok.
GRANT EXECUTE ON FUNCTION public.coach_page_public(TEXT) TO anon, service_role;

-- Liste yalnız BÜYÜR (195'teki olaylar korunur).
ALTER TABLE public.notification_preferences DROP CONSTRAINT IF EXISTS notification_preferences_event_check;
ALTER TABLE public.notification_preferences ADD CONSTRAINT notification_preferences_event_check
  CHECK (event IN ('homework_published', 'homework_reviewed', 'homework_submitted', 'support_reply', 'payment_notice',
                   'parent_weekly', 'session_reminder', 'review_due', 'payment_received', 'lead_received'));

-- Dönen değer: 'ok' | 'not_found' | 'full'.
CREATE OR REPLACE FUNCTION public.submit_coach_lead(
  p_slug TEXT, p_name TEXT, p_phone TEXT, p_applicant TEXT, p_grade TEXT, p_note TEXT
)
RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_page public.coach_pages;
  v_id   UUID;
BEGIN
  SELECT * INTO v_page FROM public._live_coach_page(p_slug);
  IF v_page.id IS NULL THEN
    RETURN 'not_found';
  END IF;
  -- Aynı sayfaya eşzamanlı istekler sırayla sayılsın.
  PERFORM pg_advisory_xact_lock(hashtext('coach_lead:' || v_page.id));
  -- Aynı numara bir gün içinde yeniden yazarsa ikinci kayıt açılmaz.
  IF EXISTS (
    SELECT 1 FROM public.coach_leads
    WHERE page_id = v_page.id AND created_at > NOW() - INTERVAL '1 day'
      AND right(regexp_replace(phone, '\D', '', 'g'), 10) = right(regexp_replace(p_phone, '\D', '', 'g'), 10)
  ) THEN
    RETURN 'ok';
  END IF;
  IF (SELECT count(*) FROM public.coach_leads
       WHERE page_id = v_page.id AND created_at > NOW() - INTERVAL '1 day') >= 20 THEN
    RETURN 'full';
  END IF;

  INSERT INTO public.coach_leads (page_id, name, phone, applicant, grade, note)
  VALUES (v_page.id, btrim(p_name), btrim(p_phone), p_applicant, NULLIF(btrim(p_grade), ''), NULLIF(btrim(p_note), ''))
  RETURNING id INTO v_id;

  -- Kilit ekranında ad ve numara YOK.
  PERFORM public._notify(
    'lead_received', v_page.profile_id,
    'Yeni ön görüşme isteği', 'Tanıtım sayfanızdan bir istek geldi. Web panelinde Tanıtım sayfam bölümünden görebilirsiniz.',
    NULL, 'lead:' || v_id
  );
  RETURN 'ok';
END;
$fn$;
REVOKE ALL ON FUNCTION public.submit_coach_lead(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_coach_lead(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO service_role;

CREATE OR REPLACE FUNCTION public.purge_coach_leads()
RETURNS INTEGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE v_count INTEGER;
BEGIN
  DELETE FROM public.coach_leads WHERE created_at < NOW() - INTERVAL '180 days';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$fn$;
REVOKE ALL ON FUNCTION public.purge_coach_leads() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_coach_leads() TO service_role;

-- HIZ SINIRI: 199'daki işlev + 'coachLead' (saatte 5).
DROP FUNCTION IF EXISTS public.check_rate_limit(TEXT, INTEGER, INTEGER);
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
    WHEN 'coachLead'     THEN v_max := 5;  v_window := 60 * 60;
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
REVOKE ALL ON FUNCTION public.check_rate_limit(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_rate_limit(TEXT, TEXT) TO service_role;

DO $$
BEGIN
  IF has_table_privilege('anon', 'public.coach_pages', 'SELECT') OR has_table_privilege('anon', 'public.coach_leads', 'SELECT') THEN
    RAISE EXCEPTION '203 DOĞRULAMA: tablolar anon rolüne açık.';
  END IF;
  IF has_table_privilege('authenticated', 'public.coach_leads', 'INSERT') OR has_column_privilege('authenticated', 'public.coach_leads', 'phone', 'UPDATE') THEN
    RAISE EXCEPTION '203 DOĞRULAMA: ön görüşme isteği istemciden yazılabiliyor.';
  END IF;
  IF (SELECT count(*) FROM pg_class WHERE oid IN ('public.coach_pages'::regclass, 'public.coach_leads'::regclass) AND relrowsecurity) <> 2 THEN
    RAISE EXCEPTION '203 DOĞRULAMA: satır güvenliği kapalı.';
  END IF;
  IF has_function_privilege('anon', 'public.submit_coach_lead(text, text, text, text, text, text)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.submit_coach_lead(text, text, text, text, text, text)', 'EXECUTE')
     OR has_function_privilege('anon', 'public._live_coach_page(text)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.check_rate_limit(text, text)', 'EXECUTE') THEN
    RAISE EXCEPTION '203 DOĞRULAMA: sunucu işlevi istemciye açık.';
  END IF;
  IF NOT has_function_privilege('anon', 'public.coach_page_public(text)', 'EXECUTE') THEN
    RAISE EXCEPTION '203 DOĞRULAMA: coach_page_public ziyaretçiye kapalı.';
  END IF;
END
$$;

NOTIFY pgrst, 'reload schema';
