-- ============================================================
-- 170 — Bildirim kuyruğu ve olay tetikleyicileri (docs/mobile-plan.md §6)
--
-- Olay olduğu anda yalnız KİME ve NE gideceği kuyruğa yazılır; gönderimi
-- /api/push/dispatch yapar (171'deki zamanlayıcı her dakika tetikler).
-- Tetikleyiciler olayın hangi yoldan (web, mobil, toplu işlem) geldiğine
-- bakmaz.
--
-- YETKİ: kuyruk YALNIZ servis rolüne açık (166 deseni). İstemci kuyruğa
-- yazamaz, okuyamaz: sahte bildirim gönderilemez, başkasına gidenler
-- görülemez.
--
-- İÇERİK (§6.2): kilit ekranında öğrencinin yalnız ADI; soyadı, not,
-- tutar yok. `route` uygulamada açılacak ekran; ayrıntı uygulama
-- açılınca RLS altında okunur.
--
-- TEKİLLEŞTİRME: dedupe_key UNIQUE. Aynı öğrencinin 15 dakika içindeki
-- teslimleri öğretmene tek bildirim; aynı saatteki onaylar öğrenciye tek
-- bildirim.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.notification_outbox (
  id                    BIGSERIAL PRIMARY KEY,
  event                 TEXT NOT NULL,
  recipient_profile_id  UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title                 TEXT NOT NULL,
  body                  TEXT NOT NULL,
  route                 TEXT,
  dedupe_key            TEXT NOT NULL,
  send_after            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  sent_at               TIMESTAMPTZ,
  attempts              INTEGER NOT NULL DEFAULT 0,
  last_error            TEXT,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.notification_outbox DROP CONSTRAINT IF EXISTS notification_outbox_dedupe_key_key;
ALTER TABLE public.notification_outbox ADD CONSTRAINT notification_outbox_dedupe_key_key UNIQUE (dedupe_key);

CREATE INDEX IF NOT EXISTS idx_notification_outbox_pending
  ON public.notification_outbox (send_after)
  WHERE sent_at IS NULL;

ALTER TABLE public.notification_outbox ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.notification_outbox FROM PUBLIC, anon, authenticated;
REVOKE ALL ON SEQUENCE public.notification_outbox_id_seq FROM PUBLIC, anon, authenticated;
-- DELETE: gönderilmiş satırlar 30 gün sonra silinir (lib/push/dispatch.ts).
GRANT SELECT, UPDATE, DELETE ON public.notification_outbox TO service_role;

CREATE OR REPLACE FUNCTION public._notify(
  p_event TEXT, p_recipient UUID, p_title TEXT, p_body TEXT, p_route TEXT, p_dedupe TEXT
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
  INSERT INTO public.notification_outbox (event, recipient_profile_id, title, body, route, dedupe_key)
  VALUES (p_event, p_recipient, p_title, p_body, p_route, p_dedupe)
  ON CONFLICT (dedupe_key) DO NOTHING;
END;
$fn$;

-- Zaman kovaları Europe/Istanbul'a göre (saat başı / 15 dakika).
CREATE OR REPLACE FUNCTION public._notify_bucket(p_minutes INTEGER)
RETURNS TEXT
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $fn$
  SELECT floor(extract(epoch FROM NOW()) / (p_minutes * 60))::BIGINT::TEXT;
$fn$;

-- Yeni ödev → öğrenci.
CREATE OR REPLACE FUNCTION public._notify_homework_published()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_student UUID;
BEGIN
  IF NEW.status <> 'active' THEN
    RETURN NEW;
  END IF;
  SELECT profile_id INTO v_student FROM public.students WHERE id = NEW.student_id;
  PERFORM public._notify(
    'homework_published', v_student,
    'Yeni ödev', 'Öğretmenin sana yeni ödev verdi.', '/odevler',
    'hw_pub:' || NEW.student_id || ':' || public._notify_bucket(60)
  );
  RETURN NEW;
END;
$fn$;

-- Teslim → öğretmen; onay / geri gönderme → öğrenci.
CREATE OR REPLACE FUNCTION public._notify_homework_item_status()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_student_id UUID;
  v_student UUID;
  v_teacher UUID;
  v_first TEXT;
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  SELECT s.id, s.profile_id, COALESCE(hb.assigned_by_profile_id, s.primary_teacher_profile_id),
         split_part(trim(s.full_name), ' ', 1)
    INTO v_student_id, v_student, v_teacher, v_first
    FROM public.homework_batches hb
    JOIN public.students s ON s.id = hb.student_id
   WHERE hb.id = NEW.homework_batch_id;

  IF OLD.status = 'pending' AND NEW.status = 'pending_approval' THEN
    PERFORM public._notify(
      'homework_submitted', v_teacher,
      'Onay bekleyen teslim', v_first || ' ödevini teslim etti.', '/onaylar',
      'hw_sub:' || v_teacher || ':' || v_student_id || ':' || public._notify_bucket(15)
    );
  ELSIF OLD.status = 'pending_approval' AND NEW.status = 'completed' THEN
    PERFORM public._notify(
      'homework_reviewed', v_student,
      'Ödevin onaylandı', 'Öğretmenin teslim ettiğin ödevi onayladı.', '/odevler',
      'hw_ok:' || v_student_id || ':' || public._notify_bucket(60)
    );
  ELSIF OLD.status = 'pending_approval' AND NEW.status = 'pending' AND NEW.rejected_at IS NOT NULL THEN
    PERFORM public._notify(
      'homework_reviewed', v_student,
      'Ödevin geri gönderildi', 'Öğretmenin bir ödevi tekrar gözden geçirmeni istedi.', '/odevler',
      'hw_back:' || v_student_id || ':' || public._notify_bucket(60)
    );
  END IF;
  RETURN NEW;
END;
$fn$;

-- Destek yanıtı → talebi açan.
CREATE OR REPLACE FUNCTION public._notify_support_reply()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_owner UUID;
BEGIN
  IF NOT NEW.is_staff THEN
    RETURN NEW;
  END IF;
  SELECT opened_by_profile_id INTO v_owner FROM public.support_tickets WHERE id = NEW.ticket_id;
  PERFORM public._notify(
    'support_reply', v_owner,
    'Destek yanıtı', 'Destek talebinize yanıt geldi.', '/destek-talep?id=' || NEW.ticket_id,
    'support:' || NEW.id
  );
  RETURN NEW;
END;
$fn$;

-- Veli ödeme bildirimi → çalışma alanı sahibi (finans yalnız sahibin, 066).
CREATE OR REPLACE FUNCTION public._notify_payment_notice()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_first TEXT;
  v_owner UUID;
BEGIN
  SELECT split_part(trim(full_name), ' ', 1) INTO v_first FROM public.students WHERE id = NEW.student_id;
  FOR v_owner IN
    SELECT profile_id FROM public.workspace_members
     WHERE workspace_id = NEW.workspace_id AND role = 'owner' AND status = 'active'
  LOOP
    PERFORM public._notify(
      'payment_notice', v_owner,
      'Ödeme bildirimi', v_first || ' için veli ödeme yaptığını bildirdi.', '/finans-ogrenci?id=' || NEW.student_id,
      'pay:' || NEW.id || ':' || v_owner
    );
  END LOOP;
  RETURN NEW;
END;
$fn$;

REVOKE ALL ON FUNCTION public._notify(TEXT, UUID, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._notify_bucket(INTEGER) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._notify_homework_published() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._notify_homework_item_status() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._notify_support_reply() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._notify_payment_notice() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS homework_batches_notify ON public.homework_batches;
CREATE TRIGGER homework_batches_notify
  AFTER INSERT ON public.homework_batches
  FOR EACH ROW EXECUTE FUNCTION public._notify_homework_published();

DROP TRIGGER IF EXISTS homework_items_notify ON public.homework_items;
CREATE TRIGGER homework_items_notify
  AFTER UPDATE OF status ON public.homework_items
  FOR EACH ROW EXECUTE FUNCTION public._notify_homework_item_status();

DROP TRIGGER IF EXISTS support_messages_notify ON public.support_messages;
CREATE TRIGGER support_messages_notify
  AFTER INSERT ON public.support_messages
  FOR EACH ROW EXECUTE FUNCTION public._notify_support_reply();

DROP TRIGGER IF EXISTS parent_payment_notices_notify ON public.parent_payment_notices;
CREATE TRIGGER parent_payment_notices_notify
  AFTER INSERT ON public.parent_payment_notices
  FOR EACH ROW EXECUTE FUNCTION public._notify_payment_notice();

DO $dogrula$
BEGIN
  IF has_table_privilege('authenticated', 'public.notification_outbox', 'SELECT')
     OR has_table_privilege('authenticated', 'public.notification_outbox', 'INSERT')
     OR has_table_privilege('anon', 'public.notification_outbox', 'SELECT') THEN
    RAISE EXCEPTION '170 DOĞRULAMA: bildirim kuyruğu istemci rollerine açık.';
  END IF;
  IF has_function_privilege('authenticated', 'public._notify(text, uuid, text, text, text, text)', 'EXECUTE') THEN
    RAISE EXCEPTION '170 DOĞRULAMA: _notify istemciye açık.';
  END IF;
  IF (SELECT count(*) FROM pg_trigger
       WHERE tgname IN ('homework_batches_notify', 'homework_items_notify', 'support_messages_notify', 'parent_payment_notices_notify')) <> 4 THEN
    RAISE EXCEPTION '170 DOĞRULAMA: bildirim tetikleyicileri kurulamadı.';
  END IF;
END
$dogrula$;
