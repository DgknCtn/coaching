#!/usr/bin/env bash
# YEDEKTEN GERİ YÜKLEME TATBİKATI (yedek-tatbikat.yml). `geri-yukle.sh`yi boş,
# YEREL bir Supabase'de koşar; sonra gerçekten kullanılabildiğini sınar.
# Günlükler herkese açık: yalnız sayı ve geçti/kaldı yazılır.
set -euo pipefail
kal() { echo "TATBİKAT KALDI: $*" >&2; exit 1; }
case "${DB_URL:?}" in *@127.0.0.1:*|*@localhost:*) ;; *) kal 'yalnız yerel veritabanı' ;; esac
BASLA=$(date +%s)
sql() { psql "$DB_URL" -v ON_ERROR_STOP=1 -tAc "$1" 2>/dev/null; }

HEDEF_DB_URL="$DB_URL" bash "$(dirname "$0")/geri-yukle.sh"

echo 'Güvenlik ve yetkiler'
[ "$(sql "SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' AND NOT c.relrowsecurity")" = 0 ] || kal 'satır güvenliği kapalı tablo var'
[ "$(sql "SELECT count(*) FROM pg_policies WHERE schemaname='public'")" -ge 90 ] || kal 'politikalar eksik'
[ "$(sql "SELECT has_function_privilege('anon','public.my_workspace_ids(text[])','EXECUTE')")" = t ] || kal 'anon yardımcı işlevi çalıştıramıyor (108)'
[ "$(sql 'SELECT count(*) > 0 FROM auth.users')" = t ] || kal 'hesaplar yok'

echo 'Giriş ve okuma'
psql "$DB_URL" -qc "NOTIFY pgrst, 'reload schema'" > /dev/null; sleep 3
SIFRE="Tatbikat-$(openssl rand -hex 12)"; EPOSTA="tatbikat-$(openssl rand -hex 4)@example.com"
H=(-s -H "Content-Type: application/json")
curl "${H[@]}" -o /dev/null -f -X POST "$API_URL/auth/v1/admin/users" -H "apikey: $SERVICE_ROLE_KEY" -H "Authorization: Bearer $SERVICE_ROLE_KEY" -d "{\"email\":\"$EPOSTA\",\"password\":\"$SIFRE\",\"email_confirm\":true}" || kal 'hesap açılamadı'
JWT=$(curl "${H[@]}" -X POST "$API_URL/auth/v1/token?grant_type=password" -H "apikey: $ANON_KEY" -d "{\"email\":\"$EPOSTA\",\"password\":\"$SIFRE\"}" | jq -r '.access_token // empty')
[ -n "$JWT" ] || kal 'giriş yapılamadı'
[ "$(curl "${H[@]}" "$API_URL/rest/v1/students?select=id" -H "apikey: $ANON_KEY" -H "Authorization: Bearer $JWT")" = '[]' ] || kal 'yabancı hesap öğrenci okuyabildi ya da okuma hata verdi'
# Tablo izni Supabase'de varsayılan olarak açıktır; asıl engel satır kuralları.
ALAN="$(sql 'SELECT id FROM public.workspaces LIMIT 1')"
KOD="$(curl "${H[@]}" -o /dev/null -w '%{http_code}' -X POST "$API_URL/rest/v1/students" -H "apikey: $ANON_KEY" -d "{\"workspace_id\":\"$ALAN\",\"full_name\":\"Tatbikat\"}")"
case "$KOD" in 401|403) ;; *) kal "oturumsuz öğrenci yazma denemesi $KOD döndü" ;; esac
[ "$(curl "${H[@]}" "$API_URL/rest/v1/students?select=id" -H "apikey: $ANON_KEY")" = '[]' ] || kal 'oturumsuz okuma beklenen boş yanıtı vermedi'
echo "TATBİKAT GEÇTİ — süre (RTO, indirme hariç): $(( $(date +%s) - BASLA )) sn"
