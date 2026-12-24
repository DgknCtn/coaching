# Deneme ortamı

Canlıya hiç bağlanmadan bütün uygulamayı gerçek veritabanıyla dener. Veri uydurmadır; ortam kapanınca silinir.

## Kendiliğinden (GitHub)

`.github/workflows/deneme-ortami.yml`, `master`'a giden web, paylaşılan kod ya da migration değişikliğinde koşar: boş Supabase, bütün migration'lar, üretim derlemesi, sonra `apps/web/e2e-yerel/akislar.spec.ts`. Ekran görüntüleri koşunun `deneme-ekranlari` ekinde 7 gün durur. Sır kullanmaz.

Denenen akışlar:

1. Koç tanıtım sayfasını yayınlar, ziyaretçi ön görüşme ister (iki kez; tek kayıt), koç görür ve kapatır, sayfa yayından kalkar.
2. Öğrenci ödevine süre tutar, geri alır, yeniden tutar; koç dakikayı ve işi görür.
3. Öğrenci işi bitirir, koç onaylar.
4. Koç WhatsApp numarasını açar, veli girer, numarayı görür, çalışma süresini görmez.

## Bilgisayarda

Docker (ör. `brew install colima docker libpq && colima start --cpu 4 --memory 5`) ve Node gerekir. Depo dışında boş bir klasörde:

```bash
npx supabase@3.5.0 init
npx supabase@3.5.0 start -x studio,imgproxy,edge-runtime,logflare,vector,supavisor,realtime,postgres-meta
npx supabase@3.5.0 status -o env     # ANON_KEY ve SERVICE_ROLE_KEY buradan
```

Sonra depoda, `deneme-ortami.yml`'deki ortam değişkenleri **kabuğa** verilerek (`apps/web/.env.local` OLMAMALI; canlıyı gösterir):

```bash
DB_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres bash scripts/yerel/migrationlari-uygula.sh
npm run build
cd apps/web && npx playwright test -c playwright.yerel.config.ts
```

Yeniden koşmadan önce veritabanı sıfırlanır (`supabase stop --no-backup`, `start`, migration'lar): deneme verisi bir kez açılır, hız sınırları da sayar.
