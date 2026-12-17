-- ============================================================
-- 197 — Kişiye göre sessiz saat (P6, mobile-app-plan §10: "varsayılan
-- 22:00–08:00, öğrenci için ayarlanabilir")
--
-- Satır yoksa varsayılan 22–08 geçerli. Seçim SINIRLI: başlangıç 20–23,
-- bitiş 06–10. Çocuk hesabında gece bütünüyle açık bırakılamaz; en dar
-- pencere 23:00–06:00. Gönderici (lib/push/dispatch.ts) sessiz saatteki
-- bildirimi atmaz, alıcının sessiz saati bitene ERTELER.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.notification_settings (
  profile_id  UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  quiet_start SMALLINT NOT NULL DEFAULT 22 CHECK (quiet_start BETWEEN 20 AND 23),
  quiet_end   SMALLINT NOT NULL DEFAULT 8  CHECK (quiet_end BETWEEN 6 AND 10),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.notification_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.notification_settings FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.notification_settings TO authenticated;
GRANT SELECT ON public.notification_settings TO service_role;

DROP POLICY IF EXISTS notification_settings_own ON public.notification_settings;
CREATE POLICY notification_settings_own ON public.notification_settings
  FOR ALL
  USING (profile_id = (SELECT public.current_profile_id()))
  WITH CHECK (profile_id = (SELECT public.current_profile_id()));
