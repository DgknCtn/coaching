-- ============================================================
-- 183 — Odak zamanlayıcısı (İnceleme raporu §5.1-5; 06.12.2026)
--
-- Öğrenci Haftam'daki zamanlayıcıyla çalıştığı süreyi kaydeder; koç
-- öğrencinin "gerçek çalışma süresini" görür. Süre beyandır (öğrenci
-- başlatıp durdurur); teslim ve onay yerine geçmez, durum motoruna
-- (student-status) girmez.
--
-- ERİŞİM: öğrenci KENDİ satırını ekler, okur ve siler; sahip/öğretmen
-- çalışma alanındakileri okur; veli göremez. Güncelleme yok.
--
-- GERİ ALMA: DROP TABLE public.student_focus_sessions;
-- ============================================================

CREATE TABLE IF NOT EXISTS public.student_focus_sessions (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id  UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  student_id    UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  started_at    TIMESTAMPTZ NOT NULL,
  minutes       SMALLINT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.student_focus_sessions DROP CONSTRAINT IF EXISTS student_focus_sessions_minutes_check;
ALTER TABLE public.student_focus_sessions ADD CONSTRAINT student_focus_sessions_minutes_check
  CHECK (minutes BETWEEN 1 AND 180);
-- Gelecekte başlamış ya da çok eski bir oturum beyanı kabul edilmez.
ALTER TABLE public.student_focus_sessions DROP CONSTRAINT IF EXISTS student_focus_sessions_started_check;
ALTER TABLE public.student_focus_sessions ADD CONSTRAINT student_focus_sessions_started_check
  CHECK (started_at <= created_at + INTERVAL '5 minutes' AND started_at >= created_at - INTERVAL '1 day');

CREATE INDEX IF NOT EXISTS idx_focus_sessions_student_started
  ON public.student_focus_sessions (student_id, started_at DESC);

ALTER TABLE public.student_focus_sessions ENABLE ROW LEVEL SECURITY;
-- authenticated DA geri alınır: Supabase'in varsayılan yetkileri yeni
-- tabloda ona UPDATE de verir (migration smoke yakaladı).
REVOKE ALL ON public.student_focus_sessions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.student_focus_sessions TO authenticated;

DROP POLICY IF EXISTS focus_sessions_select ON public.student_focus_sessions;
CREATE POLICY focus_sessions_select ON public.student_focus_sessions
  FOR SELECT TO authenticated USING (
    (SELECT public.has_workspace_role(workspace_id, ARRAY['owner', 'teacher']))
    OR (SELECT public.is_student_self(student_id))
  );

DROP POLICY IF EXISTS focus_sessions_insert ON public.student_focus_sessions;
CREATE POLICY focus_sessions_insert ON public.student_focus_sessions
  FOR INSERT TO authenticated WITH CHECK (
    (SELECT public.is_student_self(student_id))
    AND (SELECT public._student_in_workspace(student_id, workspace_id))
  );

DROP POLICY IF EXISTS focus_sessions_delete ON public.student_focus_sessions;
CREATE POLICY focus_sessions_delete ON public.student_focus_sessions
  FOR DELETE TO authenticated USING ((SELECT public.is_student_self(student_id)));

DO $dogrulama$
BEGIN
  IF has_table_privilege('anon', 'public.student_focus_sessions', 'SELECT') THEN
    RAISE EXCEPTION '183 DOĞRULAMA: odak oturumları anon''a açık.';
  END IF;
  IF has_table_privilege('authenticated', 'public.student_focus_sessions', 'UPDATE') THEN
    RAISE EXCEPTION '183 DOĞRULAMA: odak oturumu güncellenebilir olmamalı.';
  END IF;
  RAISE NOTICE '183: odak oturumları hazır.';
END;
$dogrulama$;
