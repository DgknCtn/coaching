-- ============================================================
-- 196 — Haftalık veli özeti push olarak da (P6c, mobile-app-plan §10)
--
-- Özet Vercel cron'unda servis rolüyle hazırlanır (lib/parent-weekly-run.ts).
-- Kullanıcı adı + PIN ile giren velinin e-postası yok; özet ona ancak push
-- ile ulaşır. Servis rolü giden kutusuna YAZABİLİR (170 yalnız okuma,
-- güncelleme, silme vermişti). İstemci rolleri yine yazamaz.
--
-- Tercih: 182'nin 'parent_weekly' olayı iki kanalı da kapatır (tek anahtar).
-- ============================================================

GRANT INSERT ON public.notification_outbox TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.notification_outbox_id_seq TO service_role;
