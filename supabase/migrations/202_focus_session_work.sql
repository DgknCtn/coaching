-- ============================================================
-- 202 — ÇALIŞMA SAYACI BİR İŞE BAĞLANIR (23.12.2026)
--
-- 183 yalnız toplam süreyi tutuyordu; koç "2 saat çalışmış" görüyor ama
-- neye çalıştığını göremiyordu. Sayaç artık ödev kartından da başlar ve
-- işin adı kayda yazılır.
--
-- Ad METİN olarak yazılır, yabancı anahtar değildir: ödev silinse ya da
-- kitap değişse de o günün kaydı okunur kalır. Beyandır; teslim, onay ve
-- ilerleme hesabına girmez.
--
-- ERİŞİM 183'teki gibi: öğrenci kendi satırını ekler, okur, siler; sahip ve
-- öğretmen okur; veli göremez; güncelleme yok. Yeni yetki verilmez.
--
-- Uygulanmazsa: sayaç çalışır, süre kaydedilir, yalnız işin adı yazılmaz.
-- GERİ ALMA: ALTER TABLE public.student_focus_sessions
--              DROP COLUMN work_title, DROP COLUMN work_detail;
-- ============================================================

ALTER TABLE public.student_focus_sessions ADD COLUMN IF NOT EXISTS work_title TEXT;
ALTER TABLE public.student_focus_sessions ADD COLUMN IF NOT EXISTS work_detail TEXT;

ALTER TABLE public.student_focus_sessions DROP CONSTRAINT IF EXISTS student_focus_sessions_work_check;
ALTER TABLE public.student_focus_sessions ADD CONSTRAINT student_focus_sessions_work_check CHECK (
  (work_title IS NULL OR char_length(btrim(work_title)) BETWEEN 1 AND 120)
  AND (work_detail IS NULL OR (work_title IS NOT NULL AND char_length(work_detail) <= 160))
);

DO $dogrulama$
BEGIN
  IF has_table_privilege('anon', 'public.student_focus_sessions', 'SELECT') THEN
    RAISE EXCEPTION '202 DOĞRULAMA: odak oturumları anon rolüne açık.';
  END IF;
  IF has_table_privilege('authenticated', 'public.student_focus_sessions', 'UPDATE') THEN
    RAISE EXCEPTION '202 DOĞRULAMA: odak oturumu güncellenebilir olmamalı.';
  END IF;
  RAISE NOTICE '202: sayaç kaydı işin adını tutuyor.';
END;
$dogrulama$;

NOTIFY pgrst, 'reload schema';
