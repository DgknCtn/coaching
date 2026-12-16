-- ============================================================
-- 195 — "Ödeme alındı" bildirimi veliye (P6, mobile-app-plan §10)
--
-- Öğretmen tahsilat kaydedince (add_finance_payment → finance_payments)
-- öğrencinin AKTİF velilerine bildirim. Kilit ekranında tutar ve soyadı
-- YOK: yalnız öğrencinin ilk adı; ayrıntı uygulamada (RLS altında).
--
-- Yalnız SON 7 GÜNÜN ödemesi bildirilir: geçmiş ödemeleri toplu girmek
-- ya da içe aktarmak velilere bildirim yağdırmaz.
-- ============================================================

-- Liste yalnız BÜYÜR (182 parent_weekly ve 194 olayları korunur).
ALTER TABLE public.notification_preferences DROP CONSTRAINT IF EXISTS notification_preferences_event_check;
ALTER TABLE public.notification_preferences ADD CONSTRAINT notification_preferences_event_check
  CHECK (event IN ('homework_published', 'homework_reviewed', 'homework_submitted', 'support_reply', 'payment_notice',
                   'parent_weekly', 'session_reminder', 'review_due', 'payment_received'));

CREATE OR REPLACE FUNCTION public._notify_payment_received()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_first  TEXT;
  v_parent UUID;
BEGIN
  IF NEW.paid_on < (NOW() AT TIME ZONE 'Europe/Istanbul')::DATE - 7 THEN
    RETURN NEW;
  END IF;
  SELECT split_part(trim(full_name), ' ', 1) INTO v_first
    FROM public.students WHERE id = NEW.student_id AND status = 'active';
  IF v_first IS NULL THEN
    RETURN NEW;
  END IF;
  FOR v_parent IN
    SELECT parent_profile_id FROM public.parent_student_links
     WHERE student_id = NEW.student_id AND status = 'active'
  LOOP
    PERFORM public._notify(
      'payment_received', v_parent,
      'Ödeme kaydedildi', v_first || ' için yaptığınız ödeme öğretmen tarafından kaydedildi.', '/odemeler',
      'pay_rcv:' || NEW.id || ':' || v_parent
    );
  END LOOP;
  RETURN NEW;
END;
$fn$;
REVOKE ALL ON FUNCTION public._notify_payment_received() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS finance_payments_notify ON public.finance_payments;
CREATE TRIGGER finance_payments_notify
  AFTER INSERT ON public.finance_payments
  FOR EACH ROW EXECUTE FUNCTION public._notify_payment_received();
