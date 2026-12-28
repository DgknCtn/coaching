-- 206_undo_last_action (Revize 4.1, D2 + D8)
--
-- 1) SON İŞLEMİ GERİ AL. Koçun ekranı bir işlemi `x-undo-id: <uuid>` başlığıyla
--    çağırırsa, o istekte değişen satırların ÖNCEKİ ve SONRAKİ hali
--    undo_journal'a yazılır (ifade düzeyinde tetikleyiciler; başlık yoksa
--    hiçbir şey yazılmaz). undo_action(id) yalnız o satırları, yalnız değişen
--    sütunlarını eski haline getirir; başka hiçbir şeye dokunmaz.
--      * Satır o arada başka bir işlemle değiştiyse HİÇBİRİ geri alınmaz.
--      * Yalnız işlemi yapan kişi, koç yetkisiyle, 2 dakika içinde geri alır.
--      * İşlemin henüz gönderilmemiş bildirimleri de silinir; geri alma yeni
--        bildirim üretmez.
--    Günlük istemciye kapalıdır ve bir saatten eski satırlar silinir.
-- 2) "10. Sınıf · 1. Tema: …" başlıklarında içe aktarmanın düşürdüğü "10."
--    geri konur (yalnız "Sınıf · N. Tema:" ile başlayan bölüm adları; sınıf
--    kitabın kendi sınıf alanından gelir).
--
-- Tekrar çalıştırılabilir. Öğrenci kayıtlarına dokunmaz.

BEGIN;

CREATE TABLE IF NOT EXISTS public.undo_journal (
  seq         BIGSERIAL PRIMARY KEY,
  undo_id     UUID NOT NULL,
  profile_id  UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  table_name  TEXT NOT NULL,
  row_id      TEXT NOT NULL,
  before      JSONB,
  after       JSONB,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_undo_journal_undo ON public.undo_journal (undo_id);
CREATE INDEX IF NOT EXISTS idx_undo_journal_created ON public.undo_journal (created_at);
ALTER TABLE public.undo_journal ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.undo_journal FROM PUBLIC, anon, authenticated;
REVOKE ALL ON SEQUENCE public.undo_journal_seq_seq FROM PUBLIC, anon, authenticated;

-- İstekteki işlem kimliği; yoksa ya da biçimi bozuksa NULL.
CREATE OR REPLACE FUNCTION public._undo_request_id()
RETURNS UUID
LANGUAGE plpgsql
STABLE
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_id TEXT;
BEGIN
  v_id := NULLIF(current_setting('request.headers', true), '')::JSON ->> 'x-undo-id';
  IF v_id ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RETURN v_id::UUID;
  END IF;
  RETURN NULL;
END;
$fn$;
REVOKE ALL ON FUNCTION public._undo_request_id() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public._undo_record()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
SET timezone = 'UTC'
AS $fn$
DECLARE
  v_id      UUID := public._undo_request_id();
  v_profile UUID;
BEGIN
  IF v_id IS NULL THEN
    RETURN NULL;
  END IF;
  v_profile := public.current_profile_id();
  IF v_profile IS NULL THEN
    RETURN NULL;
  END IF;

  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.undo_journal (undo_id, profile_id, table_name, row_id, before, after)
    SELECT v_id, v_profile, TG_TABLE_NAME, n.id::TEXT, NULL, to_jsonb(n) FROM new_rows n;
  ELSIF TG_OP = 'UPDATE' THEN
    INSERT INTO public.undo_journal (undo_id, profile_id, table_name, row_id, before, after)
    SELECT v_id, v_profile, TG_TABLE_NAME, n.id::TEXT, to_jsonb(o), to_jsonb(n)
    FROM new_rows n JOIN old_rows o ON o.id = n.id;
  ELSE
    INSERT INTO public.undo_journal (undo_id, profile_id, table_name, row_id, before, after)
    SELECT v_id, v_profile, TG_TABLE_NAME, o.id::TEXT, to_jsonb(o), NULL FROM old_rows o;
  END IF;
  RETURN NULL;
END;
$fn$;
REVOKE ALL ON FUNCTION public._undo_record() FROM PUBLIC, anon, authenticated;

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'student_book_assignments', 'student_book_targets', 'weekly_plan_draft_items',
    'video_watch_marks', 'homework_batches', 'homework_items', 'test_completions'
  ] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS undo_record_insert ON public.%I', t);
    EXECUTE format('DROP TRIGGER IF EXISTS undo_record_update ON public.%I', t);
    EXECUTE format('DROP TRIGGER IF EXISTS undo_record_delete ON public.%I', t);
    EXECUTE format('CREATE TRIGGER undo_record_insert AFTER INSERT ON public.%I REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION public._undo_record()', t);
    EXECUTE format('CREATE TRIGGER undo_record_update AFTER UPDATE ON public.%I REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION public._undo_record()', t);
    EXECUTE format('CREATE TRIGGER undo_record_delete AFTER DELETE ON public.%I REFERENCING OLD TABLE AS old_rows FOR EACH STATEMENT EXECUTE FUNCTION public._undo_record()', t);
  END LOOP;
END
$$;
DROP TRIGGER IF EXISTS undo_record_insert ON public.notification_outbox;
CREATE TRIGGER undo_record_insert AFTER INSERT ON public.notification_outbox
  REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION public._undo_record();

-- İşlemin satır başına NET değişikliği (aynı satır birkaç kez değişmiş olabilir).
CREATE OR REPLACE FUNCTION public._undo_net(p_undo_id UUID)
RETURNS TABLE (table_name TEXT, row_id TEXT, before JSONB, after JSONB, pos INT)
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $fn$
  SELECT j.table_name, j.row_id,
         (array_agg(j.before ORDER BY j.seq))[1],
         (array_agg(j.after ORDER BY j.seq DESC))[1],
         -- Önce ana tablo, sonra ona bağlı olan.
         array_position(ARRAY[
           'student_book_assignments', 'student_book_targets', 'weekly_plan_draft_items',
           'video_watch_marks', 'test_completions', 'homework_batches', 'homework_items'
         ], j.table_name)
  FROM public.undo_journal j
  WHERE j.undo_id = p_undo_id AND j.table_name <> 'notification_outbox'
  GROUP BY j.table_name, j.row_id;
$fn$;
REVOKE ALL ON FUNCTION public._undo_net(UUID) FROM PUBLIC, anon, authenticated;

-- Bu işlemin geri alınacak bir kaydı var mı? (Ekran "Geri al"ı buna göre çizer.)
CREATE OR REPLACE FUNCTION public.undo_ready(p_undo_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
BEGIN
  DELETE FROM public.undo_journal WHERE created_at < NOW() - INTERVAL '1 hour';
  RETURN EXISTS (
    SELECT 1 FROM public.undo_journal
    WHERE undo_id = p_undo_id
      AND profile_id = public.current_profile_id()
      AND table_name <> 'notification_outbox'
  );
END;
$fn$;
REVOKE ALL ON FUNCTION public.undo_ready(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.undo_ready(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.undo_action(p_undo_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
SET timezone = 'UTC'
AS $fn$
DECLARE
  v_profile UUID := public.current_profile_id();
  v_changed CONSTANT TEXT := 'Bu çalışmalar o arada değişti; işlem geri alınamadı.';
  r         RECORD;
  v_now     JSONB;
  v_cols    TEXT;
  v_rows    INT := 0;
BEGIN
  -- Geri almanın kendisi günlüğe yazılmaz.
  PERFORM set_config('request.headers', '{}', true);

  PERFORM 1 FROM public.undo_journal
   WHERE undo_id = p_undo_id AND profile_id = v_profile
   FOR UPDATE;
  IF NOT FOUND OR EXISTS (
    SELECT 1 FROM public.undo_journal
    WHERE undo_id = p_undo_id
      AND (profile_id <> v_profile OR created_at < NOW() - INTERVAL '2 minutes')
  ) THEN
    RAISE EXCEPTION 'Bu işlem artık geri alınamaz.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM (SELECT DISTINCT (COALESCE(j.after, j.before) ->> 'workspace_id')::UUID AS ws
          FROM public.undo_journal j WHERE j.undo_id = p_undo_id) w
    WHERE w.ws IS NOT NULL
      AND NOT public.has_workspace_role(w.ws, ARRAY['owner', 'teacher'])
  ) OR NOT EXISTS (
    SELECT 1 FROM public.undo_journal j
    WHERE j.undo_id = p_undo_id AND COALESCE(j.after, j.before) ? 'workspace_id'
  ) THEN
    RAISE EXCEPTION 'Bu işlem için yetkiniz yok.';
  END IF;

  -- 1) Satırlar işlemin bıraktığı gibi mi?
  FOR r IN SELECT * FROM public._undo_net(p_undo_id) ORDER BY pos, row_id LOOP
    EXECUTE format('SELECT to_jsonb(t) FROM public.%I t WHERE t.id::TEXT = $1 FOR UPDATE', r.table_name)
      INTO v_now USING r.row_id;
    IF r.after IS NULL THEN
      IF v_now IS NOT NULL THEN RAISE EXCEPTION '%', v_changed; END IF;
    ELSIF v_now IS NULL THEN
      RAISE EXCEPTION '%', v_changed;
    ELSIF r.before IS NULL THEN
      IF v_now - 'updated_at' <> r.after - 'updated_at' THEN RAISE EXCEPTION '%', v_changed; END IF;
    ELSIF EXISTS (
      SELECT 1 FROM jsonb_object_keys(r.after) k
      WHERE k <> 'updated_at'
        AND r.before -> k IS DISTINCT FROM r.after -> k
        AND v_now -> k IS DISTINCT FROM r.after -> k
    ) THEN
      RAISE EXCEPTION '%', v_changed;
    END IF;
  END LOOP;

  -- 2) İşlemin eklediği satırlar silinir; önce bağlı olanlar.
  FOR r IN
    SELECT * FROM public._undo_net(p_undo_id)
    WHERE before IS NULL AND after IS NOT NULL
    ORDER BY (table_name = 'test_completions') DESC, pos DESC, row_id
  LOOP
    -- Sonradan bağlanan bir kayıt zincirleme silinmesin.
    IF (r.table_name = 'homework_batches'
        AND EXISTS (SELECT 1 FROM public.homework_items WHERE homework_batch_id = r.row_id::UUID))
       OR (r.table_name = 'student_book_assignments'
        AND (EXISTS (SELECT 1 FROM public.student_book_targets WHERE student_book_assignment_id = r.row_id::UUID)
             OR EXISTS (SELECT 1 FROM public.weekly_plan_draft_items WHERE student_book_assignment_id = r.row_id::UUID)
             OR EXISTS (SELECT 1 FROM public.homework_items WHERE student_book_assignment_id = r.row_id::UUID)
             OR EXISTS (SELECT 1 FROM public.test_completions WHERE student_book_assignment_id = r.row_id::UUID))) THEN
      RAISE EXCEPTION '%', v_changed;
    END IF;
    EXECUTE format('DELETE FROM public.%I WHERE id::TEXT = $1', r.table_name) USING r.row_id;
    v_rows := v_rows + 1;
  END LOOP;

  -- 3) İşlemin sildiği satırlar geri gelir; önce ana tablo.
  FOR r IN
    SELECT * FROM public._undo_net(p_undo_id)
    WHERE after IS NULL AND before IS NOT NULL
    ORDER BY pos, row_id
  LOOP
    EXECUTE format('INSERT INTO public.%I SELECT * FROM jsonb_populate_record(NULL::public.%I, $1)', r.table_name, r.table_name)
      USING r.before;
    v_rows := v_rows + 1;
  END LOOP;

  -- 4) Değişen satırların yalnız değişen sütunları eski haline döner.
  --    Tamamlama kaydı kalemden önce: kalemin tetikleyicisi ona bakar.
  FOR r IN
    SELECT * FROM public._undo_net(p_undo_id)
    WHERE before IS NOT NULL AND after IS NOT NULL
    ORDER BY pos, row_id
  LOOP
    SELECT string_agg(quote_ident(k), ', ') INTO v_cols
    FROM jsonb_object_keys(r.after) k
    WHERE k <> 'updated_at' AND r.before -> k IS DISTINCT FROM r.after -> k;
    CONTINUE WHEN v_cols IS NULL;
    EXECUTE format(
      'UPDATE public.%I SET (%s) = (SELECT %s FROM jsonb_populate_record(NULL::public.%I, $1)) WHERE id::TEXT = $2',
      r.table_name, v_cols, v_cols, r.table_name
    ) USING r.before, r.row_id;
    v_rows := v_rows + 1;
  END LOOP;

  -- 5) Bildirimler: işlemin gönderilmemiş bildirimi ve geri almanın kendi
  --    tetiklediği (bu işlemde yazılan) bildirim silinir.
  DELETE FROM public.notification_outbox o
   WHERE o.sent_at IS NULL
     AND (o.created_at = NOW()
          OR o.id::TEXT IN (SELECT j.row_id FROM public.undo_journal j
                            WHERE j.undo_id = p_undo_id AND j.table_name = 'notification_outbox'));

  DELETE FROM public.undo_journal WHERE undo_id = p_undo_id;
  RETURN jsonb_build_object('rows', v_rows);
END;
$fn$;
REVOKE ALL ON FUNCTION public.undo_action(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.undo_action(UUID) TO authenticated;

-- 2) Tema başlıklarında düşen sınıf numarası ----------------------------------
UPDATE public.book_sections s
   SET title = substring(b.level_exam FROM '^\d+\. ') || s.title
  FROM public.books b
 WHERE b.id = s.book_id
   AND b.level_exam ~ '^\d+\. Sınıf$'
   AND s.title ~ '^Sınıf · \d+\. Tema:';

DO $$
BEGIN
  IF has_table_privilege('anon', 'public.undo_journal', 'SELECT')
     OR has_table_privilege('authenticated', 'public.undo_journal', 'SELECT')
     OR has_table_privilege('authenticated', 'public.undo_journal', 'INSERT') THEN
    RAISE EXCEPTION '206 DOĞRULAMA: undo_journal istemciye açık.';
  END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.undo_journal'::regclass) THEN
    RAISE EXCEPTION '206 DOĞRULAMA: satır güvenliği kapalı.';
  END IF;
  IF has_function_privilege('anon', 'public.undo_action(uuid)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.undo_ready(uuid)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public._undo_net(uuid)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public._undo_record()', 'EXECUTE') THEN
    RAISE EXCEPTION '206 DOĞRULAMA: işlev yetkileri beklenenden geniş.';
  END IF;
  IF (SELECT count(*) FROM pg_trigger WHERE tgname LIKE 'undo\_record\_%') <> 22 THEN
    RAISE EXCEPTION '206 DOĞRULAMA: tetikleyici sayısı beklenen gibi değil.';
  END IF;
END
$$;

COMMIT;

NOTIFY pgrst, 'reload schema';

-- ============================================================
-- ROLLBACK
--   Tetikleyiciler: undo_record_insert / _update / _delete (7 tablo) ve
--   notification_outbox üzerindeki undo_record_insert DROP edilir; ardından
--   DROP FUNCTION undo_action(UUID), undo_ready(UUID), _undo_net(UUID),
--   _undo_record(), _undo_request_id(); DROP TABLE undo_journal.
--   Bölüm adı düzeltmesi geri alınmaz.
-- ============================================================
