-- ============================================================
-- 201 — VELİYE AÇILAN ÖĞRETMEN NUMARASI (web-ux-plan V3, K-W6)
--
-- Veli ekranı "öğretmenle iletişime geçin" diyor ama yol göstermiyordu.
-- Numara YALNIZ öğretmen ayarlardan yazarsa görünür; silince kaybolur.
-- profiles.phone kullanılmıyor: o alan öğretmenin veliye açmayı seçmediği
-- kişisel bilgisidir, "dolu" olması izin sayılmaz.
--
-- Uygulanmazsa: ayar kartı, öğretmen adı ve "WhatsApp'tan yaz" düğmesi görünmez.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.teacher_parent_contacts (
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  profile_id   UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  phone        TEXT NOT NULL CHECK (char_length(btrim(phone)) BETWEEN 10 AND 20),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (workspace_id, profile_id)
);

CREATE INDEX IF NOT EXISTS teacher_parent_contacts_profile_idx ON public.teacher_parent_contacts (profile_id);

ALTER TABLE public.teacher_parent_contacts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.teacher_parent_contacts FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.teacher_parent_contacts TO authenticated;
GRANT ALL ON public.teacher_parent_contacts TO service_role;

-- Öğretmen yalnız KENDİ numarasını, öğretmen olduğu alanda yönetir.
DROP POLICY IF EXISTS teacher_parent_contacts_own ON public.teacher_parent_contacts;
CREATE POLICY teacher_parent_contacts_own ON public.teacher_parent_contacts
  FOR ALL
  USING (
    profile_id = (SELECT public.current_profile_id())
    AND workspace_id IN (SELECT public.my_workspace_ids(ARRAY['owner'::text, 'teacher'::text]))
  )
  WITH CHECK (
    profile_id = (SELECT public.current_profile_id())
    AND workspace_id IN (SELECT public.my_workspace_ids(ARRAY['owner'::text, 'teacher'::text]))
  );

-- Veli tabloyu okumaz; yalnız kendi çocuğunun öğretmeninin adını ve (açtıysa)
-- numarasını alır. Ad profiles'ta, o tablo veliye kapalı: işlev bu yüzden
-- SECURITY DEFINER ve bağlı olmayan herkese NULL döner.
CREATE OR REPLACE FUNCTION public.parent_teacher_contact(p_student_id UUID)
RETURNS JSONB
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT jsonb_build_object('name', p.full_name, 'phone', c.phone)
  FROM public.students s
  JOIN public.profiles p ON p.id = s.primary_teacher_profile_id
  LEFT JOIN public.teacher_parent_contacts c
    ON c.workspace_id = s.workspace_id AND c.profile_id = s.primary_teacher_profile_id
  WHERE s.id = p_student_id AND public.is_parent_of_student(p_student_id);
$$;

REVOKE ALL ON FUNCTION public.parent_teacher_contact(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.parent_teacher_contact(UUID) TO authenticated;

DO $$
BEGIN
  IF has_table_privilege('anon', 'public.teacher_parent_contacts', 'SELECT') THEN
    RAISE EXCEPTION '201 DOĞRULAMA: teacher_parent_contacts anon rolüne açık.';
  END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.teacher_parent_contacts'::regclass) THEN
    RAISE EXCEPTION '201 DOĞRULAMA: teacher_parent_contacts satır güvenliği kapalı.';
  END IF;
  IF (SELECT count(*) FROM pg_policies WHERE schemaname = 'public' AND tablename = 'teacher_parent_contacts') <> 1 THEN
    RAISE EXCEPTION '201 DOĞRULAMA: teacher_parent_contacts politikası eksik.';
  END IF;
  IF has_function_privilege('anon', 'public.parent_teacher_contact(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION '201 DOĞRULAMA: parent_teacher_contact anon rolüne açık.';
  END IF;
  RAISE NOTICE '201: teacher_parent_contacts hazır; öğretmen açar, kendi velisi görür.';
END $$;
