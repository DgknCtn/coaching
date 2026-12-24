# Yedekten geri yükleme — runbook

**Bu belge olay anında okunur.** O yüzden kısa, sıralı ve kopyala-çalıştır biçiminde. Gerekçeler en sonda.

**Yedek nerede:** `DgknCtn/coaching-yedek` deposunun **Releases** bölümü. Her gece 03:00'te (TRT) bir release: `yedek-YYYY-MM-DD`, içinde tek dosya `yedek-YYYY-MM-DD.dump.gpg`.
**Parola:** `YEDEK_GPG_PAROLA` (GitHub secret + parola yöneticisi). **Bu parola olmadan yedek açılamaz.**
**Saklama:** 30 gün. 31 gün önceki bir veri kaybı geri alınamaz.

---

## 1. Yedeği indir

```bash
gh release list --repo DgknCtn/coaching-yedek --limit 5
gh release download yedek-YYYY-MM-DD --repo DgknCtn/coaching-yedek
```

## 2. AYRI ve BOŞ bir projeye yükle — üretimin üzerine ASLA

Yeni bir Supabase projesi açın (PostgreSQL 17), bağlantı dizesini alın (pooler, port 5432). Bilgisayarda PostgreSQL 17 istemcisi ve `gpg` gerekir.

```bash
read -rs YEDEK_GPG_PAROLA && export YEDEK_GPG_PAROLA     # parola yöneticisinden
SIFRELI=yedek-YYYY-MM-DD.dump.gpg \
HEDEF_DB_URL='postgresql://postgres.<yeni-ref>:<sifre>@…pooler.supabase.com:5432/postgres' \
  bash scripts/yedek/geri-yukle.sh
```

Betik şifreyi çözer, yükler ve kaynakla karşılaştırır (her tablonun satır sayısı; bütün yetki, kural, dizin ve tetikleyiciler). Bir şey eksikse durur ve adını yazar. İçinde tablo olan bir hedefe yüklemeyi reddeder.

**Elle `pg_restore --clean` kullanmayın.** Bu belgenin eski hâli onu öneriyordu; 24 Aralık 2026 tatbikatında 950 hata verdi ve hesapların giriş kimlikleri (`auth.identities`) gelmedi.

## 3. Yedekte OLMAYANLAR — elle tamamlanır

| Eksik | Ne yapılır |
|---|---|
| **Yüklenen dosyalar** (hata fotoğrafları, deneme dosyaları) | **Yedeklenmiyor.** Döküm yalnız veritabanını alır. Eski projeye hâlâ erişiliyorsa Storage'dan kopyalanır; erişilemiyorsa bu dosyalar kaybolur |
| Bildirim sırları (Vault) | `171_push_dispatch_cron.sql` başındaki iki `vault.create_secret` satırı; ikinci değer Vercel'de `PUSH_DISPATCH_SECRET` olur |
| Zamanlanmış işler (pg_cron) | `171` ve `194`'teki `cron.schedule` satırları (`push-dispatch`, `session-reminders`, `review-due`) SQL Editor'de yeniden çalıştırılır |
| Supabase Auth ayarları | Site adresi, yönlendirme adresleri, e-posta gönderimi ve şablonları panelden girilir |
| Vercel değişkenleri | Yeni adres ve anahtarlar (§5). **`STUDENT_LOGIN_SECRET`, `STUDENT_LOGIN_EMAIL_DOMAIN` ve `CALENDAR_TOKEN_KEY` DEĞİŞTİRİLMEZ**: değişirse öğrenci PIN'leri ve takvim bağlantıları çalışmaz |
| `iz_readonly` rolü | Girişe kapalı açılır; gerekiyorsa parola verilir |

Anahtarlar yeni olduğu için herkes bir kez yeniden giriş yapar; şifreler ve PIN'ler aynı kalır.

Ardından üç test yeni projeye karşı koşulur:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://<yeni-ref>.supabase.co \
NEXT_PUBLIC_SUPABASE_ANON_KEY=<yeni-anon-key> \
ALLOW_LIVE_RLS_TESTS=1 \
  npx vitest run tests/anon-endpoint-probe.test.ts tests/tenant-isolation.test.ts tests/cross-tenant.test.ts
```

| Test | Neyi kanıtlar |
|---|---|
| `anon-endpoint-probe` | 38 tablo + 11 RLS yardımcısı çalışıyor — **yetkiler geldi** |
| `tenant-isolation` | Kapalı olması gereken 16 view ve 16 tablo kapalı |
| `cross-tenant` | İki kiracı birbirinin verisini göremiyor (iki test hesabı gerekir) |

## 4. Ölç ve yaz

| Ölçü | Anlamı | 24 Aralık 2026 tatbikatı |
|---|---|---|
| **RTO** (yalnız veritabanı) | Şifre çözme, yükleme, karşılaştırma, giriş denemesi | **8 saniye** (geçici GitHub makinesinde, yerel Supabase'e) |
| **RTO** (site ayağa kalkana kadar) | Yeni proje, §3 ve §5'teki elle adımlar dahil | **Ölçülmedi.** Süreyi bu elle adımlar belirler |
| **RPO** | Olay anı ile kullanılan yedek arasındaki fark | En kötü durumda **24 saat** |

Gün içi bir noktaya dönmek mümkün değil; o PITR gerektirir ve PITR Pro planın ek özelliği.

## 5. Üretime dönüş

Geri yükleme doğrulandıktan sonra iki yol var ve seçim **veri kaybının boyutuna** bağlıdır:

- **Yeni projeyi üretim yapmak:** Vercel'deki `NEXT_PUBLIC_SUPABASE_URL` ve `NEXT_PUBLIC_SUPABASE_ANON_KEY` yeni projeye çevrilir, `SUPABASE_SERVICE_ROLE_KEY` ve `YEDEK_DB_URL` de güncellenir. Eski projedeki yedek işi yeni projeyi yedeklemeye başlar — **bu adım atlanırsa yeni üretim yedeksiz kalır.**
- **Eski projeye seçmeli geri alma:** yalnız kaybedilen tablo(lar) taşınır (`pg_restore --table=...`). Daha az kesinti, ama ilişkisel tutarlılık elle kontrol edilmeli.

---

## Tatbikat — her ay kendiliğinden

**Denenmemiş yedek, yedek değildir.** `.github/workflows/yedek-tatbikat.yml` her ayın 1'inde son yedeği geçici bir makinede boş bir Supabase'e yükler; satırları ve yetkileri karşılaştırır, giriş ve okuma dener, oturumsuz yazmanın reddedildiğini sınar. Canlıya bağlanmaz, dökümü dışarı bırakmaz. Başarısız olursa GitHub depo sahibine e-posta atar. Elle: `gh workflow run yedek-tatbikat.yml`.

Bu tatbikat §3 ve §5'teki elle adımları **denemez**.

## KVKK notu

30 gün saklama, **silinmesi gereken kişisel verinin yedeklerde 30 gün daha yaşadığı** anlamına gelir. Bir kullanıcı silme talebi geldiğinde:

- Canlı veritabanından silinir (`deletion_requests` akışı).
- Yedeklerden **silinmez** — şifreli dökümü açıp düzenlemek yedeğin bütünlüğünü bozar.
- Talep tarihinden 30 gün sonra o kişiye ait veri hiçbir yedekte kalmaz, çünkü o günün yedeği artık silinmiştir.

Gizlilik metninde giriş kayıtları için 90 günlük temizlik yazıyor (`093`); yedek penceresi 30 gün olduğu için onunla çelişmiyor.

## Neden bu tasarım

| Karar | Gerekçe |
|---|---|
| Yedek **private** ayrı depoda | Kod deposu public; public depoda Actions çıktılarını herkes indirebilir. Öğrenci, veli ve finans verisi açık internete konamaz |
| **Şifreli** (AES-256) | Private depo da yeterli güvence değil: sızan bir token ya da yanlış bir izin ayarı, açık dökümü doğrudan okunabilir kılar |
| **Release varlığı**, commit değil | Günlük 5 MB'lık dosyayı commit etmek geçmişi yılda ~1,8 GB şişirir ve silmek geçmişi küçültmez |
| Dökümde **yetkiler var** (`--no-owner` yok) | Yetkisi eksik bir yedek, geri yüklendiğinde "veri yerinde" diye onaylanıp izinleri bozuk kalır |
| `auth` şeması dahil | Hesapsız bir yedekle geri yüklenen sisteme kimse giriş yapamaz |
| Betikte **altı denetim** | Sessizce başarısız olan yedek, olmayan yedekten kötüdür — çünkü var sanılır. Denetimlerin kendisi `scripts/yedek/denetim-testi.sh` ile kasten bozulmuş girdilerle sınanıyor |
| Başarısızlık = e-posta | GitHub başarısız zamanlanmış koşuyu depo sahibine bildirir; alarmın sahibi kendiliğinden belli (`operations.md` §2) |
