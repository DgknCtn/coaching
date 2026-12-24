#!/usr/bin/env bash
# Şifreli yedeği BOŞ bir Supabase projesine yükler. Gerçek olayda da aylık
# tatbikatta da bu betik koşar; elle `pg_restore --clean` KULLANILMAZ:
# auth/storage tabloları Supabase'indir (silinemez), sıra da yanlış olunca
# hesapların kimlikleri yüklenmez (24 Aralık 2026 tatbikatında ölçüldü).
#
#   SIFRELI=yedek-….dump.gpg HEDEF_DB_URL='postgresql://…:5432/postgres' \
#     bash scripts/yedek/geri-yukle.sh        # YEDEK_GPG_PAROLA ortamdan
#
# GÜNLÜKLER HERKESE AÇIK OLABİLİR: satır içeriği basılmaz. `set -x` KULLANMA.
set -euo pipefail
kal() { echo "GERİ YÜKLEME KALDI: $*" >&2; exit 1; }
: "${YEDEK_GPG_PAROLA:?}" "${SIFRELI:?şifreli döküm yolu}" "${HEDEF_DB_URL:?}"
command -v pg_restore > /dev/null || kal 'pg_restore yok (PostgreSQL 17 istemcisi gerekir)'
[ "$(pg_restore --version | grep -oE '[0-9]+' | head -1)" -ge 17 ] || kal 'pg_restore 17+ olmalı'

GECICI="$(mktemp -d)"
trap 'rm -rf "$GECICI"' EXIT
DOKUM="$GECICI/yedek.dump"

# Hata metni: yalnız nesne adı taşıyan türler olduğu gibi, gerisi değersiz.
hatalar() {
  grep -E 'ERROR:|error:|FATAL:' "$GECICI/hata.txt" | sed -E 's/^.*(ERROR|error|FATAL): +//' \
    | awk '/does not exist|already exists|permission denied|must be owner|violates/ {print; next} {gsub(/"[^"]*"/, "\"…\""); print}' \
    | cut -c1-200 | sort | uniq -c | sort -rn | head -25
}
calistir() { psql "$HEDEF_DB_URL" -v ON_ERROR_STOP=1 -q --single-transaction > /dev/null 2> "$GECICI/hata.txt" || { hatalar; kal "$1"; }; }
dokumden() { pg_restore --no-owner -L "$1" -f - "$DOKUM" 2> /dev/null; }

DOLU="$(psql "$HEDEF_DB_URL" -tAc "SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r'" 2>/dev/null)" || kal 'hedefe bağlanılamadı'
[ "$DOLU" = 0 ] || kal "hedef boş değil ($DOLU tablo). Yeni bir proje açın; üretimin üzerine yüklenmez."

echo '1/6 Şifre çözülüyor'
printf '%s' "$YEDEK_GPG_PAROLA" | gpg --batch --yes --quiet --decrypt --passphrase-fd 0 --output "$DOKUM" "$SIFRELI" 2>/dev/null || kal 'şifre çözülemedi'
pg_restore -l "$DOKUM" | grep -E '^[0-9]+;' > "$GECICI/toc"

echo '2/6 Eklentiler ve varsayılan yetkiler'
# Supabase yeni nesnelere anon/authenticated yetkisini KENDİLİĞİNDEN verir;
# döküm yalnız kaynakta verilenleri söyler. Önce kapatılmazsa anon'a kapalı
# işlevler geri yüklenen projede açık kalırdı.
calistir 'hazırlık' <<'SQL'
-- İnceleme için canlıda elle açılmış salt okunur rol; dökümde yetkileri var,
-- rolün kendisi yok. Girişe KAPALI açılır (gerekirse parola sonra verilir).
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'iz_readonly') THEN CREATE ROLE iz_readonly NOLOGIN; END IF;
END $$;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM anon, authenticated, service_role;
SQL

# TOC satırı: "no; oid oid TÜR şema ad sahip". Şemanın kendisi hedefte var;
# supabase_admin'in varsayılan yetkileri Supabase'e ait.
grep -E '^[0-9]+; [0-9]+ [0-9]+ [A-Z ]+ public ' "$GECICI/toc" | grep -vE 'DEFAULT ACL .* supabase_admin$' > "$GECICI/public"
pg_restore -l --section=pre-data "$DOKUM" | grep -E '^[0-9]+;' | grep -Fxf "$GECICI/public" > "$GECICI/on" || true
pg_restore -l --section=post-data "$DOKUM" | grep -E '^[0-9]+;' | grep -Fxf "$GECICI/public" > "$GECICI/son" || true
grep -E ' (TABLE DATA|SEQUENCE SET) (public|auth) | TABLE DATA storage buckets ' "$GECICI/toc" | grep -v ' auth schema_migrations ' > "$GECICI/veri"
grep -E ' POLICY storage ' "$GECICI/toc" > "$GECICI/depo" || true

echo "3/6 Tablolar ve işlevler ($(wc -l < "$GECICI/on" | tr -d ' ') nesne)"
dokumden "$GECICI/on" | calistir 'tablo ve işlevler'

echo "4/6 Veri ($(wc -l < "$GECICI/veri" | tr -d ' ') girdi)"
# replica: hesap tablolarındaki yabancı anahtarlar yükleme sırasına takılmasın.
{ echo 'SET session_replication_role = replica;'; dokumden "$GECICI/veri"; } | calistir 'veri'

echo "5/6 Dizinler, ilişkiler, tetikleyiciler, erişim kuralları ($(wc -l < "$GECICI/son" | tr -d ' ') nesne)"
dokumden "$GECICI/son" | calistir 'dizin ve kurallar'
[ ! -s "$GECICI/depo" ] || dokumden "$GECICI/depo" | calistir 'dosya deposu kuralları'

echo '6/6 Kaynakla karşılaştırma'
pg_restore --data-only -L "$GECICI/veri" -f - "$DOKUM" \
  | awk '/^COPY /{t=$2; n=0; k=1; next} k&&/^\\\.$/{print t, n; k=0; next} k{n++}' | sort > "$GECICI/beklenen"
while read -r tablo _; do echo "$tablo $(psql "$HEDEF_DB_URL" -tAc "SELECT count(*) FROM $tablo" < /dev/null 2>/dev/null || echo YOK)"; done < "$GECICI/beklenen" > "$GECICI/gelen"
FARK="$(diff "$GECICI/beklenen" "$GECICI/gelen" | awk '/^</{print $2}' || true)"
[ -z "$FARK" ] || { echo "$FARK" | sed 's/^/    satır sayısı farklı: /'; kal 'eksik satır var'; }
echo "    $(wc -l < "$GECICI/beklenen" | tr -d ' ') tablonun satır sayısı aynı"
sade() { grep -E '^(GRANT|REVOKE|CREATE POLICY|CREATE TRIGGER|CREATE (UNIQUE )?INDEX|ALTER TABLE .*ROW LEVEL)' | grep -vE 'supabase_admin| ON SCHEMA public ' | sort; } # şema kullanım izni Supabase'in
pg_restore --no-owner --schema-only --schema=public -f - "$DOKUM" | sade > "$GECICI/k1"
pg_dump "$HEDEF_DB_URL" --no-owner --schema-only --schema=public 2>/dev/null | sade > "$GECICI/k2"
if ! diff "$GECICI/k1" "$GECICI/k2" > "$GECICI/yetki"; then
  echo "    kaynakta olup gelmeyen: $(grep -c '^<' "$GECICI/yetki" || true), fazladan gelen: $(grep -c '^>' "$GECICI/yetki" || true)"
  grep '^[<>]' "$GECICI/yetki" | cut -c1-160 | head -20
  kal 'yetkiler ya da kurallar kaynakla aynı değil'
fi
echo "    $(wc -l < "$GECICI/k1" | tr -d ' ') yetki, kural, dizin ve tetikleyici aynı"
echo 'GERİ YÜKLEME TAMAM. Elle yapılacaklar: docs/production-readiness/yedek-geri-yukleme.md §3'
