-- ============================================================
-- 193 — Öğretmenin özel notları veliye/öğrenciye KAPALI (P5 gizlilik)
--
-- SORUN
--   students_select (092) satırı veliye (is_parent_of_student) ve
--   öğrencinin kendisine (is_student_self) açar. RLS satır bazlıdır:
--   aynı satırdaki öğretmen notu `students.notes` da açık kalıyordu.
--   Uygulama bu sütunu veliye hiç göstermiyordu, ama veli kendi
--   oturumuyla PostgREST'e `select=notes` diye sorarsa okuyabiliyordu.
--   Sütun yetkisi çözüm değil: öğretmen de aynı `authenticated` rolüyle
--   okuyor.
--
--   Aynısı ders kaydında: service_sessions_read_self (074) satırı
--   veli/öğrenciye açıyor; öğretmenin plan notu (`note`) ve iptal nedeni
--   (`cancel_reason`) aynı satırdaydı.
--
-- ÇÖZÜM
--   Metin öğretmene özel YAN TABLOYA taşınır; tetikleyici her yazımda
--   metni yan tabloya aktarıp ana satırda NULL'a çeker. Böylece:
--     * mevcut RPC'ler ve eski uygulama kodu DEĞİŞMEDEN çalışır
--       (hâlâ ana sütuna yazar, tetikleyici taşır);
--     * migration uygulandığı an sızıntı kapanır — kod dağıtımıyla
--       sıra önemli değildir;
--     * öğretmen okumaları yan tablodan (yeni kod) gelir.
--   Yan tabloların okuma/yazma politikası YALNIZ owner/teacher.
-- ============================================================

-- ------------------------------------------------------------
-- 1) Öğrenci notu
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.student_teacher_notes (
  -- DEFERRABLE: yeni öğrenci eklenirken not, satır yazılmadan önce
  -- (BEFORE INSERT) taşınır; yabancı anahtar işlem sonunda denetlenir.
  student_id   UUID PRIMARY KEY REFERENCES public.students(id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  notes        TEXT NOT NULL CHECK (char_length(notes) <= 2000),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.student_teacher_notes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.student_teacher_notes FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_teacher_notes TO authenticated;
GRANT ALL ON public.student_teacher_notes TO service_role;

DROP POLICY IF EXISTS student_teacher_notes_teacher ON public.student_teacher_notes;
CREATE POLICY student_teacher_notes_teacher ON public.student_teacher_notes
  FOR ALL
  USING (workspace_id IN (SELECT public.my_workspace_ids(ARRAY['owner'::text, 'teacher'::text])))
  WITH CHECK (
    workspace_id IN (SELECT public.my_workspace_ids(ARRAY['owner'::text, 'teacher'::text]))
    -- Not başka çalışma alanının öğrencisine bağlanamaz.
    AND EXISTS (SELECT 1 FROM public.students s WHERE s.id = student_id AND s.workspace_id = student_teacher_notes.workspace_id)
  );

-- Tetikleyici: `students.notes`'a yazılan metni yan tabloya taşır.
-- SECURITY DEFINER: yeni öğrencide satır henüz yokken RLS'in EXISTS
-- denetimi takılmasın. Tetikleyici çalışırken EXECUTE yetkisi aranmaz;
-- doğrudan çağrı kapalıdır (REVOKE).
CREATE OR REPLACE FUNCTION public._students_move_teacher_note()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
BEGIN
  -- INSERT'te NULL = not yok. UPDATE OF notes yalnız sütun SET'te AÇIKÇA
  -- yazılınca çalışır: orada NULL/boş = notu SİL (updateStudent boş notu
  -- NULL yazar).
  IF NULLIF(btrim(COALESCE(NEW.notes, '')), '') IS NULL THEN
    IF TG_OP = 'UPDATE' THEN
      DELETE FROM public.student_teacher_notes WHERE student_id = NEW.id;
    END IF;
    NEW.notes := NULL;
    RETURN NEW;
  ELSE
    INSERT INTO public.student_teacher_notes (student_id, workspace_id, notes, updated_at)
    VALUES (NEW.id, NEW.workspace_id, left(NEW.notes, 2000), NOW())
    ON CONFLICT (student_id) DO UPDATE
      SET notes = EXCLUDED.notes, workspace_id = EXCLUDED.workspace_id, updated_at = NOW();
  END IF;
  NEW.notes := NULL;
  RETURN NEW;
END;
$fn$;
REVOKE ALL ON FUNCTION public._students_move_teacher_note() FROM PUBLIC, anon, authenticated;


-- SIRA ÖNEMLİ: önce tetikleyici KALDIRILIR, veri taşınır, ana sütun
-- boşaltılır, SONRA tetikleyici kurulur. Tersi olsaydı boşaltma (`SET
-- notes = NULL`) tetikleyicide "notu sil" sayılır ve taşınan notlar
-- silinirdi (PGlite ile doğrulandı). Tekrar çalıştırmak güvenli:
-- ON CONFLICT DO NOTHING ve boşaltma 0 satıra dokunur.
DROP TRIGGER IF EXISTS students_move_teacher_note ON public.students;

INSERT INTO public.student_teacher_notes (student_id, workspace_id, notes)
SELECT id, workspace_id, left(notes, 2000)
FROM public.students
WHERE notes IS NOT NULL AND btrim(notes) <> ''
ON CONFLICT (student_id) DO NOTHING;

UPDATE public.students SET notes = NULL WHERE notes IS NOT NULL;

CREATE TRIGGER students_move_teacher_note
  BEFORE INSERT OR UPDATE OF notes ON public.students
  FOR EACH ROW EXECUTE FUNCTION public._students_move_teacher_note();

-- ------------------------------------------------------------
-- 2) Ders kaydı: plan notu ve iptal nedeni
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.service_session_notes (
  session_id    UUID PRIMARY KEY REFERENCES public.service_sessions(id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
  workspace_id  UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  note          TEXT,
  cancel_reason TEXT,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.service_session_notes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.service_session_notes FROM PUBLIC, anon, authenticated;
-- Yazma yalnız tetikleyiciden (RPC'ler ana tabloya yazar); istemci okur.
GRANT SELECT ON public.service_session_notes TO authenticated;
GRANT ALL ON public.service_session_notes TO service_role;

DROP POLICY IF EXISTS service_session_notes_teacher_read ON public.service_session_notes;
CREATE POLICY service_session_notes_teacher_read ON public.service_session_notes
  FOR SELECT
  USING (workspace_id IN (SELECT public.my_workspace_ids(ARRAY['owner'::text, 'teacher'::text, 'assistant'::text])));

-- Sütun başına ayrı tetikleyici (TG_ARGV): `UPDATE OF <sütun>` yalnız o
-- sütun SET listesinde AÇIKÇA yazıldığında çalışır. Bu, RPC'lerin
-- anlamını birebir korur:
--   * note: bütün yazma yolları `note = COALESCE(yeni, note)` — NULL
--     "dokunma" demektir, mevcut not korunur.
--   * cancel_reason: set_session_outcome_v2 (140) iptal dışı durumda
--     BİLEREK NULL yazar — NULL "temizle" demektir.
-- Sütunu hiç yazmayan güncellemelerde tetikleyici çalışmaz (eskisi gibi
-- değer korunur).
CREATE OR REPLACE FUNCTION public._service_sessions_move_notes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_col TEXT := TG_ARGV[0];
  v_val TEXT;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NULLIF(btrim(NEW.note), '') IS NOT NULL OR NULLIF(btrim(NEW.cancel_reason), '') IS NOT NULL THEN
      INSERT INTO public.service_session_notes (session_id, workspace_id, note, cancel_reason, updated_at)
      VALUES (NEW.id, NEW.workspace_id, NULLIF(btrim(NEW.note), ''), NULLIF(btrim(NEW.cancel_reason), ''), NOW())
      ON CONFLICT (session_id) DO UPDATE
        SET note = EXCLUDED.note, cancel_reason = EXCLUDED.cancel_reason, updated_at = NOW();
    END IF;
    NEW.note := NULL;
    NEW.cancel_reason := NULL;
    RETURN NEW;
  END IF;

  IF v_col = 'note' THEN
    IF NEW.note IS NOT NULL THEN
      v_val := NULLIF(btrim(NEW.note), '');
      INSERT INTO public.service_session_notes (session_id, workspace_id, note, updated_at)
      VALUES (NEW.id, NEW.workspace_id, v_val, NOW())
      ON CONFLICT (session_id) DO UPDATE SET note = EXCLUDED.note, updated_at = NOW();
    END IF;
    NEW.note := NULL;
  ELSIF v_col = 'cancel_reason' THEN
    v_val := NULLIF(btrim(COALESCE(NEW.cancel_reason, '')), '');
    IF v_val IS NOT NULL THEN
      INSERT INTO public.service_session_notes (session_id, workspace_id, cancel_reason, updated_at)
      VALUES (NEW.id, NEW.workspace_id, v_val, NOW())
      ON CONFLICT (session_id) DO UPDATE SET cancel_reason = EXCLUDED.cancel_reason, updated_at = NOW();
    ELSE
      UPDATE public.service_session_notes SET cancel_reason = NULL, updated_at = NOW() WHERE session_id = NEW.id;
    END IF;
    NEW.cancel_reason := NULL;
  END IF;

  DELETE FROM public.service_session_notes
  WHERE session_id = NEW.id AND note IS NULL AND cancel_reason IS NULL;
  RETURN NEW;
END;
$fn$;
REVOKE ALL ON FUNCTION public._service_sessions_move_notes() FROM PUBLIC, anon, authenticated;

-- Aynı sıra: tetikleyiciler kaldırılır → taşınır → boşaltılır → kurulur.
DROP TRIGGER IF EXISTS service_sessions_move_notes ON public.service_sessions;
DROP TRIGGER IF EXISTS service_sessions_move_notes_insert ON public.service_sessions;
DROP TRIGGER IF EXISTS service_sessions_move_note ON public.service_sessions;
DROP TRIGGER IF EXISTS service_sessions_move_cancel_reason ON public.service_sessions;

INSERT INTO public.service_session_notes (session_id, workspace_id, note, cancel_reason)
SELECT id, workspace_id, NULLIF(btrim(note), ''), NULLIF(btrim(cancel_reason), '')
FROM public.service_sessions
WHERE NULLIF(btrim(note), '') IS NOT NULL OR NULLIF(btrim(cancel_reason), '') IS NOT NULL
ON CONFLICT (session_id) DO NOTHING;

UPDATE public.service_sessions SET note = NULL, cancel_reason = NULL
WHERE note IS NOT NULL OR cancel_reason IS NOT NULL;

CREATE TRIGGER service_sessions_move_notes_insert
  BEFORE INSERT ON public.service_sessions
  FOR EACH ROW EXECUTE FUNCTION public._service_sessions_move_notes('insert');
CREATE TRIGGER service_sessions_move_note
  BEFORE UPDATE OF note ON public.service_sessions
  FOR EACH ROW EXECUTE FUNCTION public._service_sessions_move_notes('note');
CREATE TRIGGER service_sessions_move_cancel_reason
  BEFORE UPDATE OF cancel_reason ON public.service_sessions
  FOR EACH ROW EXECUTE FUNCTION public._service_sessions_move_notes('cancel_reason');

-- Görünüm: not ve iptal nedeni yan tablodan. security_invoker olduğu için
-- veli/öğrenci yan tabloyu göremez → bu iki sütun onlara NULL döner;
-- öğretmen eskisi gibi görür. Sütun adı, sırası ve türü 140 ile AYNI
-- (CREATE OR REPLACE VIEW bunu şart koşar).
CREATE OR REPLACE VIEW public.student_service_session_view
WITH (security_invoker = true) AS
SELECT
  ss.id,
  ss.workspace_id,
  ss.student_id,
  ss.service_id,
  ss.group_session_id,
  ss.planned_at,
  ss.actual_at,
  ss.duration_minutes,
  ss.status,
  ss.attended,
  sn.note,
  ss.makeup_of_session_id,
  ss.makeup_decision,
  asil.planned_at AS origin_planned_at,
  -- PARITY-BEGIN attributed_month
  date_trunc(
    'month',
    COALESCE(asil.planned_at, ss.planned_at) AT TIME ZONE 'Europe/Istanbul'
  )::DATE AS attributed_month,
  -- PARITY-END attributed_month
  ss.current_planned_at,
  ss.unit_count,
  ss.is_extra,
  ss.makeup_status,
  sn.cancel_reason,
  ss.source
FROM public.service_sessions ss
LEFT JOIN public.service_sessions asil
  ON asil.id = ss.makeup_of_session_id
LEFT JOIN public.service_session_notes sn
  ON sn.session_id = ss.id;

REVOKE ALL ON public.student_service_session_view FROM anon;
GRANT SELECT ON public.student_service_session_view TO authenticated;
