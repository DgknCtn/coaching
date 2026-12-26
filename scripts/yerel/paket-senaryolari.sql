-- 204'ün davranış denemesi. Yalnız YEREL veritabanında; sonunda geri alınır.
-- psql "$DB_URL" -v ON_ERROR_STOP=1 -f scripts/yerel/paket-senaryolari.sql
\set QUIET on
BEGIN;

CREATE FUNCTION pg_temp.esit(ad TEXT, a ANYELEMENT, b ANYELEMENT) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  IF a IS DISTINCT FROM b THEN RAISE EXCEPTION 'SENARYO "%": beklenen %, gelen %', ad, b, a; END IF;
END $$;
CREATE FUNCTION pg_temp.hata(ad TEXT, sorgu TEXT, parca TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE v TEXT;
BEGIN
  BEGIN EXECUTE sorgu; EXCEPTION WHEN OTHERS THEN v := SQLERRM; END;
  IF v IS NULL OR position(parca IN v) = 0 THEN RAISE EXCEPTION 'SENARYO "%": "%" hatası bekleniyordu, gelen: %', ad, parca, COALESCE(v, '(hata yok)'); END IF;
END $$;

INSERT INTO auth.users (id, email, aud, role) VALUES
  ('00000000-0000-4000-8000-0000000000a1', 'paket-koc@example.test', 'authenticated', 'authenticated');
SELECT set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}', TRUE);

INSERT INTO public.profiles (id, auth_user_id, full_name, email)
VALUES ('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-0000000000a1', 'Paket Koç', 'paket-koc@example.test')
ON CONFLICT DO NOTHING;
CREATE TEMP TABLE koc AS SELECT id FROM public.profiles WHERE auth_user_id = '00000000-0000-4000-8000-0000000000a1';

CREATE FUNCTION pg_temp.alan(p UUID) RETURNS VOID LANGUAGE sql AS $$
  INSERT INTO public.workspaces (id, name, type, plan, status, trial_ends_at, owner_profile_id)
  VALUES (p, 'Paket alanı', 'institution', 'trial', 'active', NOW() + INTERVAL '3 days', (SELECT id FROM koc));
  INSERT INTO public.workspace_members (workspace_id, profile_id, role, status)
  VALUES (p, (SELECT id FROM koc), 'owner', 'active') ON CONFLICT DO NOTHING;
$$;
\set w1 '\'00000000-0000-4000-8000-0000000000c1\''
\set w2 '\'00000000-0000-4000-8000-0000000000c2\''
\set w3 '\'00000000-0000-4000-8000-0000000000c3\''
SELECT pg_temp.alan(:w1), pg_temp.alan(:w2), pg_temp.alan(:w3);

-- 1) Web: yalnız paket, tutar tablodan
SELECT pg_temp.esit('5 öğrenci aylık', (public.create_billing_order(:w1, 5, 1)->>'gross_kurus')::BIGINT, 475000::BIGINT);
SELECT pg_temp.esit('10 öğrenci yıllık', (public.create_billing_order(:w1, 10, 12)->>'gross_kurus')::BIGINT, 7020000::BIGINT);
SELECT pg_temp.hata('7 öğrenci satılmaz', format('SELECT public.create_billing_order(%L, 7, 1)', :w1), 'satışta değil');
SELECT pg_temp.hata('6 ay satılmaz', format('SELECT public.create_billing_order(%L, 5, 6)', :w1), 'satışta değil');

-- 2) Mağaza aboneliği denemeyi lisansa çevirir; tekrar aynı sonucu verir
SELECT public.apply_store_subscription(:w2, NOW(), 'app_store', 'iz_5_aylik', 5, 1, 'r1', NOW(), NOW() + INTERVAL '30 days', TRUE);
SELECT public.apply_store_subscription(:w2, NOW(), 'app_store', 'iz_5_aylik', 5, 1, 'r1', NOW(), NOW() + INTERVAL '30 days', TRUE);
SELECT pg_temp.esit('sınır 5', (SELECT student_limit FROM public.workspaces WHERE id = :w2), 5);
SELECT pg_temp.esit('erişim açık', public.workspace_access_ok(:w2), TRUE);
SELECT pg_temp.esit('tek lisans', (SELECT count(*) FROM public.workspace_licenses WHERE workspace_id = :w2), 1::BIGINT);
SELECT pg_temp.hata('mağaza sürerken web satmaz', format('SELECT public.create_billing_order(%L, 10, 1)', :w2), 'Uygulamadan aldığınız plan');

-- 3) Geç gelen eski bildirim yok sayılır
SELECT pg_temp.esit('eski bildirim', public.apply_store_subscription(:w2, NOW() - INTERVAL '1 hour')->>'reason', 'stale'::TEXT);

-- 4) Büyütme ve küçültme mağazadaki paketi izler
SELECT public.apply_store_subscription(:w2, NOW(), 'app_store', 'iz_20_aylik', 20, 1, 'r1', NOW(), NOW() + INTERVAL '30 days', TRUE);
SELECT pg_temp.esit('büyütme', (SELECT student_limit FROM public.workspaces WHERE id = :w2), 20);
SELECT public.apply_store_subscription(:w2, NOW(), 'app_store', 'iz_5_aylik', 5, 1, 'r1', NOW(), NOW() + INTERVAL '30 days', TRUE);
SELECT pg_temp.esit('küçültme', (SELECT student_limit FROM public.workspaces WHERE id = :w2), 5);

-- 5) İade: erişim hemen kapanır, veri durur
SELECT public.apply_store_subscription(:w2, NOW());
SELECT pg_temp.esit('iade sonrası erişim', public.workspace_access_ok(:w2), FALSE);
SELECT pg_temp.esit('süresi biten sahip durumu okur', public.get_purchase_state(:w2)->>'active_students', '0'::TEXT);
SELECT pg_temp.esit('iade sonrası web satar', (public.create_billing_order(:w2, 5, 1)->>'gross_kurus')::BIGINT, 475000::BIGINT);

-- 6) Web lisansı mağaza bildirimiyle kısalmaz
INSERT INTO public.workspace_licenses (workspace_id, provider, student_count, status, starts_at, ends_at)
VALUES (:w3, 'iyzico', 10, 'active', NOW(), NOW() + INTERVAL '200 days');
UPDATE public.workspaces SET plan = 'licensed', student_limit = 10 WHERE id = :w3;
SELECT public.apply_store_subscription(:w3, NOW(), 'play_store', 'iz_5_aylik', 5, 1, 'r2', NOW(), NOW() + INTERVAL '30 days', TRUE);
SELECT pg_temp.esit('web sınırı korunur', (SELECT student_limit FROM public.workspaces WHERE id = :w3), 10);
SELECT public.apply_store_subscription(:w3, NOW());
SELECT pg_temp.esit('iadeden sonra web lisansı sürer', (SELECT ends_at > NOW() + INTERVAL '199 days' FROM public.workspace_licenses WHERE workspace_id = :w3), TRUE);
SELECT pg_temp.esit('iadeden sonra web sınırı', (SELECT student_limit FROM public.workspaces WHERE id = :w3), 10);

-- 7) Bitmiş büyük lisanstan sonra küçük paket kendi sınırıyla başlar
UPDATE public.workspace_licenses SET starts_at = NOW() - INTERVAL '40 days', ends_at = NOW() - INTERVAL '1 day', student_count = 20 WHERE workspace_id = :w2;
CREATE TEMP TABLE s7 AS SELECT (public.create_billing_order(:w2, 5, 1)->>'order_id')::UUID AS id;
SELECT public.attach_checkout_token((SELECT id FROM s7), 't7');
SELECT public.settle_billing_order((SELECT id FROM s7), 'p7');
SELECT pg_temp.esit('küçük paket sınırı', (SELECT student_limit FROM public.workspaces WHERE id = :w2), 5);

-- 8) Yetki: istemci mağaza durumunu yazamaz, yönetici olmayan fiyat değiştiremez
SELECT pg_temp.hata('yönetici değil', $q$SELECT public.admin_set_packages('Deneme gerekçesi', '[]'::jsonb)$q$, 'Permission denied');

ROLLBACK;
\echo 'paket senaryolari: tamam'
