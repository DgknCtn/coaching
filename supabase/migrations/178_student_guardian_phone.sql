-- ============================================================
-- 178 — Öğrencide veli telefonu (Revize R4, ürün kararı 05.12.2026)
--
-- İstek "öğrenci eklerken e-posta ve telefon zorunlu olsun" idi; SSS ise
-- e-postasız giriş (kullanıcı adı + PIN) vaat ediyor. Karar: VELİ
-- telefonu yeni öğrencide zorunlu, öğrencinin kendi e-postası ve telefonu
-- isteğe bağlı kalır.
--
-- Mevcut tek 'phone' alanı kimin telefonu olduğunu söylemiyordu; anlamı
-- değiştirilmedi (eski kayıtlar yanlış etiketlenmesin), ayrı sütun
-- eklendi. Zorunluluk uygulamada (yeni kayıt); eski öğrenciler NULL kalır
-- ve düzenlenirken girmeye zorlanmaz. RLS mevcut students politikalarıyla.
--
-- GERİ ALMA: ALTER TABLE public.students DROP COLUMN guardian_phone;
-- ============================================================

ALTER TABLE public.students ADD COLUMN IF NOT EXISTS guardian_phone TEXT;

ALTER TABLE public.students DROP CONSTRAINT IF EXISTS students_guardian_phone_len;
ALTER TABLE public.students ADD CONSTRAINT students_guardian_phone_len
  CHECK (guardian_phone IS NULL OR char_length(guardian_phone) BETWEEN 7 AND 30);

COMMENT ON COLUMN public.students.guardian_phone IS
  'Veli telefonu (R4). Yeni öğrencide uygulama zorunlu tutar; eski kayıtlarda NULL olabilir.';
