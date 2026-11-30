-- ============================================================
-- 172 — Öğrenci, veli ve öğretmen üyesi kendi hesabının silinmesini
--        uygulamadan talep eder (Apple 5.1.1(v), Play hesap silme, KVKK;
--        docs/mobile-plan.md §4.1, F7)
--
-- 053'te silme talebini yalnız sahip/öğretmen açabiliyordu. Mağaza kuralı
-- hesabı olan HER kullanıcının uygulama içinden silme başlatabilmesini
-- istiyor. Akış 053 ile aynı: talep açılır, 30 gün bekler, bu sürede
-- iptal edilebilir, sonra yönetici panelinden (/admin/uyum) yürütülür.
--
--   öğrenci          → scope 'student' (kendi öğrenci kaydı ve verisi);
--                      öğretmen 30 gün içinde görür ve iptal edebilir
--   veli / öğretmen  → scope 'member' (yalnız o kişinin hesabı ve bu
--     üyesi            alandaki üyeliği; öğrencinin verisi silinmez)
--   sahip            → kapsam dışı: çalışma alanı silme talebi (053)
--
-- Talebi yalnız KİŞİNİN KENDİSİ açar: kimlik current_profile_id()'den,
-- üyelik workspace_members'tan doğrulanır. Başkasının hesabı için talep
-- açılamaz.
-- ============================================================

ALTER TABLE public.deletion_requests
  ADD COLUMN IF NOT EXISTS member_profile_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE public.deletion_requests DROP CONSTRAINT IF EXISTS deletion_requests_scope_check;
ALTER TABLE public.deletion_requests ADD CONSTRAINT deletion_requests_scope_check
  CHECK (scope IN ('workspace', 'student', 'member'));

ALTER TABLE public.deletion_requests DROP CONSTRAINT IF EXISTS deletion_requests_scope_chk;
ALTER TABLE public.deletion_requests ADD CONSTRAINT deletion_requests_scope_chk CHECK (
  (scope = 'student'   AND student_id IS NOT NULL AND member_profile_id IS NULL) OR
  (scope = 'workspace' AND student_id IS NULL     AND member_profile_id IS NULL) OR
  (scope = 'member'    AND student_id IS NULL     AND member_profile_id IS NOT NULL)
);

CREATE UNIQUE INDEX IF NOT EXISTS uniq_pending_member_deletion
  ON public.deletion_requests (workspace_id, member_profile_id)
  WHERE status = 'pending' AND scope = 'member';

-- Kişi kendi açtığı talebi görür (durumunu ve iptal hakkını görmek için).
DROP POLICY IF EXISTS deletion_requests_select_own ON public.deletion_requests;
CREATE POLICY deletion_requests_select_own ON public.deletion_requests
  FOR SELECT TO authenticated
  USING (requested_by_profile_id = (SELECT public.current_profile_id()));

CREATE OR REPLACE FUNCTION public.request_own_account_deletion(p_workspace_id UUID, p_reason TEXT DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_me      UUID := public.current_profile_id();
  v_name    TEXT;
  v_role    TEXT;
  v_student UUID;
  v_id      UUID;
  v_reason  TEXT := NULLIF(left(trim(COALESCE(p_reason, '')), 1000), '');
BEGIN
  IF v_me IS NULL THEN
    RAISE EXCEPTION 'Oturum bulunamadı.' USING ERRCODE = '42501';
  END IF;

  SELECT role INTO v_role
    FROM public.workspace_members
   WHERE workspace_id = p_workspace_id AND profile_id = v_me AND status = 'active'
   ORDER BY (role = 'owner') DESC
   LIMIT 1;
  IF v_role IS NULL THEN
    RAISE EXCEPTION 'Permission denied' USING ERRCODE = '42501';
  END IF;
  IF v_role = 'owner' THEN
    RAISE EXCEPTION 'Çalışma alanı sahibi, Hesap ve veri ekranından çalışma alanının silinmesini talep eder.';
  END IF;

  SELECT full_name INTO v_name FROM public.profiles WHERE id = v_me;

  IF v_role = 'student' THEN
    SELECT id INTO v_student
      FROM public.students
     WHERE profile_id = v_me AND workspace_id = p_workspace_id
     LIMIT 1;
    IF v_student IS NULL THEN
      RAISE EXCEPTION 'Öğrenci kaydı bulunamadı.';
    END IF;
    SELECT id INTO v_id FROM public.deletion_requests
     WHERE student_id = v_student AND scope = 'student' AND status = 'pending';
    IF v_id IS NULL THEN
      INSERT INTO public.deletion_requests (workspace_id, requested_by_profile_id, requested_by_name, scope, student_id, reason)
      VALUES (p_workspace_id, v_me, v_name, 'student', v_student, v_reason)
      RETURNING id INTO v_id;
    END IF;
  ELSE
    SELECT id INTO v_id FROM public.deletion_requests
     WHERE workspace_id = p_workspace_id AND member_profile_id = v_me AND scope = 'member' AND status = 'pending';
    IF v_id IS NULL THEN
      INSERT INTO public.deletion_requests (workspace_id, requested_by_profile_id, requested_by_name, scope, member_profile_id, reason)
      VALUES (p_workspace_id, v_me, v_name, 'member', v_me, v_reason)
      RETURNING id INTO v_id;
    END IF;
  END IF;

  RETURN jsonb_build_object('request_id', v_id);
END;
$fn$;

CREATE OR REPLACE FUNCTION public.cancel_own_account_deletion(p_request_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
BEGIN
  UPDATE public.deletion_requests
     SET status = 'cancelled'
   WHERE id = p_request_id
     AND status = 'pending'
     AND scope IN ('student', 'member')
     AND requested_by_profile_id = public.current_profile_id();
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Bekleyen silme talebi bulunamadı';
  END IF;
END;
$fn$;

REVOKE ALL ON FUNCTION public.request_own_account_deletion(UUID, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cancel_own_account_deletion(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.request_own_account_deletion(UUID, TEXT) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.cancel_own_account_deletion(UUID) TO authenticated, service_role;

DO $dogrula$
BEGIN
  IF has_function_privilege('anon', 'public.request_own_account_deletion(uuid, text)', 'EXECUTE') THEN
    RAISE EXCEPTION '172 DOĞRULAMA: request_own_account_deletion anon''a açık.';
  END IF;
  IF pg_get_functiondef('public.request_own_account_deletion(uuid, text)'::regprocedure) NOT LIKE '%current_profile_id()%' THEN
    RAISE EXCEPTION '172 DOĞRULAMA: talep sahibi oturumdan alınmıyor.';
  END IF;
END
$dogrula$;
