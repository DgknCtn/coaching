-- ============================================================
-- 194 — Bildirim merkezi + ders hatırlatma + tekrar günü (P6,
-- mobile-app-plan §10)
--
-- 1) BİLDİRİM MERKEZİ: giden kutusu (170) zaten alıcı başına satır
--    tutuyor ve gönderilenler 30 gün saklanıyor. Alıcı KENDİ satırlarını
--    okur ve yalnız `read_at`'i işaretler. Sütun yetkisiyle sınırlı:
--    dedupe_key / last_error / attempts istemciye açılmaz. Push kapalı
--    olsa da merkez çalışır (gönderici cihazı yoksa da satır durur).
-- 2) SON GEÇERLİLİK: `expires_at`. Sessiz saatte (22:00–08:00) gönderici
--    bekler; 23:00 dersinin hatırlatması sabah 08:00'de gitmemeli.
--    Süresi geçen satır gönderilmez (lib/push/dispatch.ts).
-- 3) DERS HATIRLATMA: her 15 dakikada, 45–75 dakika sonra başlayacak
--    planlı ders → öğrenci ve öğretmen. Grup dersinde öğretmene TEK
--    bildirim. Tekilleştirme oturum + alıcı.
-- 4) TEKRAR GÜNÜ: her sabah 08:00 (İstanbul), tekrarı gelmiş hatası olan
--    öğrenciye günde TEK bildirim.
--
-- ÖN KOŞUL: pg_cron (171 ile kurulu).
-- ============================================================

-- ------------------------------------------------------------
-- 1) Merkez
-- ------------------------------------------------------------
ALTER TABLE public.notification_outbox ADD COLUMN IF NOT EXISTS read_at TIMESTAMPTZ;
ALTER TABLE public.notification_outbox ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_notification_outbox_recipient
  ON public.notification_outbox (recipient_profile_id, created_at DESC);

-- Yalnız gösterilecek sütunlar okunur, yalnız read_at yazılır.
GRANT SELECT (id, event, title, body, route, created_at, sent_at, read_at) ON public.notification_outbox TO authenticated;
GRANT UPDATE (read_at) ON public.notification_outbox TO authenticated;

DROP POLICY IF EXISTS notification_outbox_own_read ON public.notification_outbox;
CREATE POLICY notification_outbox_own_read ON public.notification_outbox
  FOR SELECT
  USING (recipient_profile_id = (SELECT public.current_profile_id()));

DROP POLICY IF EXISTS notification_outbox_own_mark ON public.notification_outbox;
CREATE POLICY notification_outbox_own_mark ON public.notification_outbox
  FOR UPDATE
  USING (recipient_profile_id = (SELECT public.current_profile_id()))
  WITH CHECK (recipient_profile_id = (SELECT public.current_profile_id()));

-- _notify'a son geçerlilik (eski imza korunur; tetikleyiciler değişmez).
CREATE OR REPLACE FUNCTION public._notify_until(
  p_event TEXT, p_recipient UUID, p_title TEXT, p_body TEXT, p_route TEXT, p_dedupe TEXT, p_expires TIMESTAMPTZ
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
BEGIN
  IF p_recipient IS NULL THEN
    RETURN;
  END IF;
  INSERT INTO public.notification_outbox (event, recipient_profile_id, title, body, route, dedupe_key, expires_at)
  VALUES (p_event, p_recipient, p_title, p_body, p_route, p_dedupe, p_expires)
  ON CONFLICT (dedupe_key) DO NOTHING;
END;
$fn$;
REVOKE ALL ON FUNCTION public._notify_until(TEXT, UUID, TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;

-- Tercih listesi yeni olayları kabul eder (satır yoksa olay AÇIK, 169).
-- 182'nin 'parent_weekly'si KORUNUR: düşürülürse ADD CONSTRAINT, e-postadan
-- çıkmış velilerin satırlarında hata verir ve çıkış bir daha yazılamaz.
-- Liste yalnız BÜYÜR (tests/push-dispatch.test.ts denetler).
ALTER TABLE public.notification_preferences DROP CONSTRAINT IF EXISTS notification_preferences_event_check;
ALTER TABLE public.notification_preferences ADD CONSTRAINT notification_preferences_event_check
  CHECK (event IN ('homework_published', 'homework_reviewed', 'homework_submitted', 'support_reply', 'payment_notice',
                   'parent_weekly', 'session_reminder', 'review_due'));

-- ------------------------------------------------------------
-- 2) Ders hatırlatma
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._enqueue_session_reminders()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  r       RECORD;
  v_n     INTEGER := 0;
  v_clock TEXT;
BEGIN
  FOR r IN
    SELECT ss.id, ss.group_session_id, ss.current_planned_at, st.profile_id AS student_profile,
           st.primary_teacher_profile_id AS teacher_profile,
           -- Kilit ekranında soyadı yok: yalnız ilk ad (170 kuralı).
           split_part(trim(st.full_name), ' ', 1) AS first_name, sv.kind
    FROM public.service_sessions ss
    JOIN public.students st ON st.id = ss.student_id AND st.status = 'active'
    JOIN public.student_services sv ON sv.id = ss.service_id AND sv.status = 'active'
    WHERE ss.status = 'planlandi'
      AND ss.current_planned_at >= NOW() + INTERVAL '45 minutes'
      AND ss.current_planned_at <  NOW() + INTERVAL '75 minutes'
  LOOP
    v_clock := to_char(r.current_planned_at AT TIME ZONE 'Europe/Istanbul', 'HH24:MI');
    PERFORM public._notify_until(
      'session_reminder', r.student_profile,
      CASE WHEN r.kind = 'kocluk' THEN 'Koçluk görüşmen yaklaşıyor' ELSE 'Dersin yaklaşıyor' END,
      'Saat ' || v_clock || '''da başlıyor.', '/haftam',
      'sess_rem:' || r.id || ':s', r.current_planned_at
    );
    -- Grup dersinde öğretmene tek bildirim (grup oturumu başına).
    PERFORM public._notify_until(
      'session_reminder', r.teacher_profile,
      'Görüşme yaklaşıyor',
      CASE WHEN r.group_session_id IS NOT NULL THEN 'Grup dersi saat ' || v_clock || '''da.'
           ELSE r.first_name || ' · saat ' || v_clock || '''da.' END,
      '/takvim',
      'sess_rem:' || COALESCE(r.group_session_id, r.id) || ':t:' || COALESCE(r.teacher_profile::text, ''),
      r.current_planned_at
    );
    v_n := v_n + 1;
  END LOOP;
  RETURN v_n;
END;
$fn$;
REVOKE ALL ON FUNCTION public._enqueue_session_reminders() FROM PUBLIC, anon, authenticated;

-- ------------------------------------------------------------
-- 3) Tekrar günü
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._enqueue_review_due()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_today DATE := (NOW() AT TIME ZONE 'Europe/Istanbul')::DATE;
  r       RECORD;
  v_n     INTEGER := 0;
BEGIN
  FOR r IN
    SELECT st.id, st.profile_id, COUNT(*)::INTEGER AS due
    FROM public.mistakes m
    JOIN public.students st ON st.id = m.student_id AND st.status = 'active' AND st.profile_id IS NOT NULL
    WHERE m.status = 'review' AND m.next_review_on <= v_today
    GROUP BY st.id, st.profile_id
  LOOP
    PERFORM public._notify_until(
      'review_due', r.profile_id,
      'Tekrar günü',
      CASE WHEN r.due = 1 THEN 'Bugün tekrar edilecek 1 sorun var.' ELSE 'Bugün tekrar edilecek ' || r.due || ' sorun var.' END,
      '/hata-tekrar',
      'review:' || r.id || ':' || v_today,
      -- Gün bitince eskir (İstanbul gece yarısı).
      ((v_today + 1)::TIMESTAMP AT TIME ZONE 'Europe/Istanbul')
    );
    v_n := v_n + 1;
  END LOOP;
  RETURN v_n;
END;
$fn$;
REVOKE ALL ON FUNCTION public._enqueue_review_due() FROM PUBLIC, anon, authenticated;

-- ------------------------------------------------------------
-- 4) Zamanlama (tekrar çalıştırmak güvenli: önce kaldırılır)
-- ------------------------------------------------------------
SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname IN ('session-reminders', 'review-due');
SELECT cron.schedule('session-reminders', '*/15 * * * *', $cron$ SELECT public._enqueue_session_reminders(); $cron$);
-- 05:00 UTC = 08:00 İstanbul (sessiz saatin bittiği an).
SELECT cron.schedule('review-due', '0 5 * * *', $cron$ SELECT public._enqueue_review_due(); $cron$);
