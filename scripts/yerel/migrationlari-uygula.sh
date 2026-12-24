#!/usr/bin/env bash
# Boş bir YEREL Supabase'e bütün migration'ları sırayla uygular.
# Kullanan: migration-smoke.yml, deneme-ortami.yml. DB_URL gerekir.
set -euo pipefail
case "${DB_URL:?DB_URL gerekli}" in
  *@127.0.0.1:*|*@localhost:*) ;;
  *) echo "Yalnız yerel veritabanında çalışır." >&2; exit 1 ;;
esac
GECICI="$(mktemp -d)"
for f in supabase/migrations/*.sql; do
  name=$(basename "$f")
  if [[ "$name" == 171_* ]]; then
    # 171 Vault'ta iki sır bekler (canlıda elle eklenir).
    psql "$DB_URL" -v ON_ERROR_STOP=1 -q -c \
      "SELECT vault.create_secret('http://127.0.0.1:9/api/push/dispatch', 'push_dispatch_url');
       SELECT vault.create_secret('smoke', 'push_dispatch_secret');" >/dev/null
  fi
  # VERİYE DAYALI KONTROLLER: 112–115 eski ve yeni tanımı canlı
  # veri üzerinde karşılaştırır ve boş veritabanında BİLEREK
  # durur ("karşılaştırma anlamsız"). Burada yalnız o boşluk
  # koşulu kapatılır; eşdeğerlik kontrolü yerinde kalır. Desen
  # tutmazsa iş kırılır: yama sessizce eskimesin.
  cp "$f" "$GECICI/run.sql"
  case "$name" in
    112_*) pat='IF v_eski_toplam = 0 THEN' ;;
    113_*) pat='IF v_toplam = 0 THEN' ;;
    114_*) pat='IF v_top1 = 0 AND v_top2 = 0 THEN' ;;
    115_*) pat='IF v_bos_olmayan = 0 THEN' ;;
    *) pat='' ;;
  esac
  if [[ -n "$pat" ]]; then
    grep -qF "$pat" "$GECICI/run.sql" || { echo "::error file=$f::smoke yaması tutmadı: $pat"; exit 1; }
    sed "s/$pat/IF FALSE THEN/" "$f" > "$GECICI/run.sql"
  fi
  echo "::group::$name"
  if ! psql "$DB_URL" -v ON_ERROR_STOP=1 -q -f "$GECICI/run.sql" 2> "$GECICI/err.txt"; then
    cat "$GECICI/err.txt"
    echo "::endgroup::"
    # Hata metni annotation'da: koşu günlüğü açılmadan okunabilsin.
    echo "::error file=$f::$name uygulanamadı: $(tr '\n' ' ' < "$GECICI/err.txt" | cut -c1-900)"
    exit 1
  fi
  cat "$GECICI/err.txt"
  echo "::endgroup::"
done
echo "$(ls supabase/migrations/*.sql | wc -l) migration uygulandı."
