-- ============================================================
-- 200 — Öğretmenin veliye açık notu (mobil-ux-plan K-U5)
--
-- NEDEN AYRI TABLO
--   academic_notes öğretmene özeldir ve öyle kalır (193, P5). "Bu notu
--   veliye göster" kutusu, tek yanlış dokunuşla özel notu açardı. Veliye
--   yazılan metin baştan ayrı yazılır ve ayrı tabloda durur.
--
-- KİM NE YAPAR
--   owner/teacher: okur, yazar, siler. Veli: yalnız kendi çocuğununkini
--   okur. Öğrenci: göremez (not veliye yazılmıştır).
--
-- Uygulanmadan önce ilgili bölümler hiç çizilmez; sıra önemli değildir.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.parent_notes (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id      UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  student_id        UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  author_profile_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  note_text         TEXT NOT NULL CHECK (char_length(btrim(note_text)) BETWEEN 1 AND 1000),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS parent_notes_student_idx ON public.parent_notes (student_id, created_at DESC);
CREATE INDEX IF NOT EXISTS parent_notes_workspace_idx ON public.parent_notes (workspace_id);
CREATE INDEX IF NOT EXISTS parent_notes_author_idx ON public.parent_notes (author_profile_id);

ALTER TABLE public.parent_notes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.parent_notes FROM PUBLIC, anon, authenticated;
-- UPDATE yok: velinin okuduğu not sessizce değişmez; silinir, yenisi yazılır.
GRANT SELECT, INSERT, DELETE ON public.parent_notes TO authenticated;
GRANT ALL ON public.parent_notes TO service_role;

DROP POLICY IF EXISTS parent_notes_select ON public.parent_notes;
CREATE POLICY parent_notes_select ON public.parent_notes
  FOR SELECT
  USING (
    workspace_id IN (SELECT public.my_workspace_ids(ARRAY['owner'::text, 'teacher'::text]))
    OR public.is_parent_of_student(student_id)
  );

DROP POLICY IF EXISTS parent_notes_insert ON public.parent_notes;
CREATE POLICY parent_notes_insert ON public.parent_notes
  FOR INSERT
  WITH CHECK (
    workspace_id IN (SELECT public.my_workspace_ids(ARRAY['owner'::text, 'teacher'::text]))
    AND author_profile_id = (SELECT public.current_profile_id())
    -- Not başka çalışma alanının öğrencisine bağlanamaz.
    AND EXISTS (SELECT 1 FROM public.students s WHERE s.id = student_id AND s.workspace_id = parent_notes.workspace_id)
  );

DROP POLICY IF EXISTS parent_notes_delete ON public.parent_notes;
CREATE POLICY parent_notes_delete ON public.parent_notes
  FOR DELETE
  USING (workspace_id IN (SELECT public.my_workspace_ids(ARRAY['owner'::text, 'teacher'::text])));

DO $$
BEGIN
  IF has_table_privilege('anon', 'public.parent_notes', 'SELECT') THEN
    RAISE EXCEPTION '200 DOĞRULAMA: parent_notes anon rolüne açık.';
  END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.parent_notes'::regclass) THEN
    RAISE EXCEPTION '200 DOĞRULAMA: parent_notes satır güvenliği kapalı.';
  END IF;
  IF (SELECT count(*) FROM pg_policies WHERE schemaname = 'public' AND tablename = 'parent_notes') <> 3 THEN
    RAISE EXCEPTION '200 DOĞRULAMA: parent_notes politikaları eksik.';
  END IF;
  RAISE NOTICE '200: parent_notes hazır; öğretmen yazar, veli okur.';
END $$;
