-- ============================================================
-- 169 — Bildirim tercihleri (docs/mobile-plan.md §6.5, F6)
--
-- Satır yoksa olay AÇIK sayılır; kullanıcı kapattığında enabled=false
-- satırı yazılır. Herkes yalnız KENDİ tercihlerini okur ve yazar (RLS);
-- gönderici servis rolüyle okur.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.notification_preferences (
  profile_id  UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  event       TEXT NOT NULL,
  enabled     BOOLEAN NOT NULL,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (profile_id, event)
);

ALTER TABLE public.notification_preferences DROP CONSTRAINT IF EXISTS notification_preferences_event_check;
ALTER TABLE public.notification_preferences ADD CONSTRAINT notification_preferences_event_check
  CHECK (event IN ('homework_published', 'homework_reviewed', 'homework_submitted', 'support_reply', 'payment_notice'));

ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.notification_preferences FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notification_preferences TO authenticated;
GRANT SELECT ON public.notification_preferences TO service_role;

DROP POLICY IF EXISTS notification_preferences_own ON public.notification_preferences;
CREATE POLICY notification_preferences_own ON public.notification_preferences
  FOR ALL TO authenticated
  USING (profile_id = public.current_profile_id())
  WITH CHECK (profile_id = public.current_profile_id());

DO $dogrula$
BEGIN
  IF has_table_privilege('anon', 'public.notification_preferences', 'SELECT') THEN
    RAISE EXCEPTION '169 DOĞRULAMA: tercihler anon''a açık.';
  END IF;
END
$dogrula$;
