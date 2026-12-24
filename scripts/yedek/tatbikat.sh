#!/usr/bin/env bash
# YEDEKTEN GERİ YÜKLEME TATBİKATI. Şifreli dökümü boş, YEREL bir Supabase'e
# yükler ve gerçekten kullanılabilir olduğunu sınar.
#
# GÜNLÜKLER HERKESE AÇIK: dökümde reşit olmayanların verisi var. Buradan
# yalnız sayı, nesne adı ve geçti/kaldı çıkar; hata metinlerindeki tırnaklı
# değerler ve DETAIL/CONTEXT satırları basılmaz. `set -x` KULLANMA.
set -euo pipefail
kal() { echo "TATBİKAT KALDI: $*" >&2; exit 1; }
: "${YEDEK_GPG_PAROLA:?}" "${SIFRELI:?şifreli döküm yolu}" "${CALISMA:?geçici dizin}"
case "${DB_URL:?}" in *@127.0.0.1:*|*@localhost:*) ;; *) kal 'yalnız yerel veritabanı' ;; esac
trap 'rm -f "$CALISMA"/yedek.dump "$CALISMA"/hata.txt "$CALISMA"/beklenen.txt "$CALISMA"/gelen.txt' EXIT
BASLA=$(date +%s)
sql() { psql "$DB_URL" -v ON_ERROR_STOP=1 -tAc "$1" 2>/dev/null; }

echo '1/5 Şifre çözülüyor'
printf '%s' "$YEDEK_GPG_PAROLA" | gpg --batch --yes --quiet --decrypt --passphrase-fd 0 --output "$CALISMA/yedek.dump" "$SIFRELI" 2>/dev/null || kal 'şifre çözülemedi'

echo '2/5 Yükleniyor'
pg_restore --dbname="$DB_URL" --no-owner --clean --if-exists "$CALISMA/yedek.dump" > /dev/null 2> "$CALISMA/hata.txt" || true
echo "    pg_restore hata sayısı: $(grep -c '^pg_restore: error: could not execute' "$CALISMA/hata.txt" || true)"
grep -E '^pg_restore: error: could not execute' "$CALISMA/hata.txt" | sed -E 's/"[^"]*"/"…"/g; s/.*ERROR: +//' | sort | uniq -c | sort -rn | head -12 || true
grep -E '^pg_restore: from TOC entry' "$CALISMA/hata.txt" | sed -E 's/^.*TOC entry [0-9]+; [0-9]+ [0-9]+ //' | awk '{print $1,$2,$3}' | sort | uniq -c | sort -rn | head -15 || true

echo '3/5 Satır sayıları karşılaştırılıyor'
pg_restore --data-only --schema=public --schema=auth -f - "$CALISMA/yedek.dump" \
  | awk '/^COPY /{t=$2; n=0; k=1; next} k&&/^\\\.$/{print t, n; k=0; next} k{n++}' | sort > "$CALISMA/beklenen.txt"
: > "$CALISMA/gelen.txt"
while read -r tablo _; do echo "$tablo $(sql "SELECT count(*) FROM $tablo" || echo YOK)" >> "$CALISMA/gelen.txt"; done < "$CALISMA/beklenen.txt"
FARK=$(diff "$CALISMA/beklenen.txt" "$CALISMA/gelen.txt" | awk '/^</{print $2}' || true)
echo "    tablo: $(wc -l < "$CALISMA/beklenen.txt"), farklı: $(printf '%s' "$FARK" | grep -c . || true)"
[ -z "$FARK" ] || { echo "$FARK" | sed 's/^/    eksik: /'; EKSIK=1; }

echo '4/5 Güvenlik ve yetkiler'
[ "$(sql "SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' AND NOT c.relrowsecurity")" = 0 ] || kal 'satır güvenliği kapalı tablo var'
[ "$(sql "SELECT count(*) FROM pg_policies WHERE schemaname='public'")" -ge 90 ] || kal 'politikalar eksik'
[ "$(sql "SELECT has_function_privilege('anon','public.my_workspace_ids(text[])','EXECUTE')")" = t ] || kal 'anon yardımcı işlevi çalıştıramıyor (108)'
[ "$(sql "SELECT has_table_privilege('anon','public.students','INSERT')")" = f ] || kal 'anon öğrenci tablosuna yazabiliyor'
[ "$(sql 'SELECT count(*) > 0 FROM auth.users')" = t ] || kal 'hesaplar yok'
[ "$(sql "SELECT count(*) FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('public','auth') AND NOT t.tgisinternal")" -ge 10 ] || kal 'tetikleyiciler eksik'
[ -z "${EKSIK:-}" ] || kal 'bazı tabloların satırları eksik'

echo '5/5 Giriş ve okuma'
psql "$DB_URL" -qc "NOTIFY pgrst, 'reload schema'" > /dev/null; sleep 3
SIFRE="Tatbikat-$(openssl rand -hex 12)"; EPOSTA="tatbikat-$(openssl rand -hex 4)@example.com"
H=(-s -H "Content-Type: application/json")
curl "${H[@]}" -o /dev/null -f -X POST "$API_URL/auth/v1/admin/users" -H "apikey: $SERVICE_ROLE_KEY" -H "Authorization: Bearer $SERVICE_ROLE_KEY" -d "{\"email\":\"$EPOSTA\",\"password\":\"$SIFRE\",\"email_confirm\":true}" || kal 'hesap açılamadı'
JWT=$(curl "${H[@]}" -X POST "$API_URL/auth/v1/token?grant_type=password" -H "apikey: $ANON_KEY" -d "{\"email\":\"$EPOSTA\",\"password\":\"$SIFRE\"}" | jq -r '.access_token // empty')
[ -n "$JWT" ] || kal 'giriş yapılamadı'
[ "$(curl "${H[@]}" "$API_URL/rest/v1/students?select=id" -H "apikey: $ANON_KEY" -H "Authorization: Bearer $JWT")" = '[]' ] || kal 'yabancı hesap öğrenci okuyabildi ya da okuma hata verdi'
echo "TATBİKAT GEÇTİ — süre (RTO, indirme hariç): $(( $(date +%s) - BASLA )) sn"
