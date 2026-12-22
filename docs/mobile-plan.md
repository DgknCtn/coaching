# İZ Mobil (iOS + Android) — Uçtan Uca Plan

> Durum: 30.11.2026 · repo `6e5d513` + `fix/kvkk-2026-11` · Kaynaklar: repo taraması, canlı DB kataloğu (salt okunur), docs.expo.dev, Apple App Review Guidelines, Google Play Console Yardım.

## 0. Bağlam ve yöntem

**Neden:** Koç, öğrenci ve veli günlük akışın büyük kısmını telefondan yapıyor. Bunlar: Haftam, ödev teslimi, Hata Defteri fotoğrafı, onaylar ve veli özeti. Hedef, admin hariç web ile tam özellik eşliği olan yerel bir Expo uygulaması. Son denetimin güvenlik kazanımları geri alınmayacak ve iki mağazanın incelemesinden ilk denemede geçilecek.

**Araç durumu (dürüstlük notu):**
- **Kullanılamayanlar:**
  - Expo eklentisi kuruldu ama bu oturumda yüklenmedi (yeniden başlatma gerekiyor); Expo MCP ve Context7 bu oturumda yoktu.
  - Supabase MCP yok. Yerine salt okunur Postgres bağlantısı kullanıldı: katalog okunabiliyor, `storage` şeması okunamıyor.
- **Dokümandan doğrulananlar:**
  - Güncel SDK: **Expo SDK 58** (React Native 0.88, React 19.3, iOS 16.4+, Android targetSdk 36 / compileSdk 37). Kaynak: docs.expo.dev/versions/latest.
  - Apple 3.1.1, 3.1.1(a), 3.1.3(b)(c)(f), 4.8, 5.1.1(v), 5.1.2(i). Kaynak: developer.apple.com/app-store/review/guidelines.
  - Play kapalı test kuralı: 12 test kullanıcısı, kesintisiz 14 gün. Kaynak: support.google.com/googleplay/android-developer/answer/14151465.
- **Uygulama başlamadan Expo/Context7 dokümanından doğrulanacak varsayımlar** (§10, **V-xx** etiketiyle):
  - SecureStore boyut sınırı
  - Privacy manifest alanları
  - EAS ücretsiz derleme kotası
  - expo-notifications Android kanal API'si
  - expo-screen-capture davranışı

**Etiketler:**
- **[K]** Karar gerekli
- **[V]** Doğrulanacak varsayım
- **D** Doğrudan Supabase (RLS altında, ortak servis katmanıyla)
- **A** Kimlik doğrulamalı yeni API ucu (`/api/mobile/*`)
- **Y** Yalnız cihaz (yerel)
- **—** Mobilde yok

---

## 1. Yönetici özeti ve sürüm stratejisi

**Öneri: v1'de tam eşlik var, ama iç sürümler fazlı (F0–F8).** Mağazaya **tek bir v1.0** gönderilir. Tercihiniz tam eşlik; bu, mağaza açısından da en güvenli yol, çünkü yarım bir uygulama 4.2 (minimum işlevsellik) riski taşır. Her faz sonunda TestFlight ve Play dahili test kanalında çalışan, test edilebilir bir sürüm olur. Ağır editörler (kitap yapısı, toplu konu eşleme, müfredat şablonu, finans v2) mobilde de bulunur, ama telefon için yeniden düzenlenmiş akışlarla. Bu yüzden en son fazdalar.

**Mimari özü:**
- Web'deki ~230 server action'ın **çoğu yalnız RLS'li RPC ve tablo çağrısı yapıyor**. Güvenlik zaten veritabanında.
- Bu mantık `packages/shared/services`'e taşınır: istemciyi parametre olarak alan saf fonksiyonlar.
  - Web, server action içinden çağırır; davranış değişmez.
  - Mobil, kullanıcının JWT'siyle cihazda çağırır.
- **Sır gerektiren 9 işlem grubu** yeni `/api/mobile/*` uçlarına gider (§3.4). Mobil pakete hiçbir sır girmez; bunu CI testi zorlar.

> **22.12.2026 (K-U1):** "Uygulamada satış ve kayıt yok" kararı geçersiz; ikisi de açılıyor. Güncel karar: `docs/mobil-ux-plan.md` §9 ve §14.

**En büyük risk: Apple 3.1.1 / 3.1.3 [K-01].** Talimat "uygulamada hiç satış yok, ödeme yalnız webde" idi. Doğrulanan kural metnine göre:
- **3.1.3(c)** web'den satın alınmış erişime yalnız "kuruluşlara, çalışanları ya da öğrencileri için" satılan uygulamalarda izin veriyor. Kuralda verilen örnek "classroom management tools".
- Aynı maddede **"Consumer, single user, or family sales must use in-app purchase."** yazıyor.
- **3.1.3(b)** web'den alınan aboneliğe erişimi, ancak aynı öğe IAP olarak da sunuluyorsa kabul ediyor.

İZ'in bireysel koça satılan lisansı "single user" sayılabilir. Seçenekler ve öneri §4.1'de.

---

## 2. Özellik envanteri (web → mobil)

Taranan kaynaklar:
- 41 öğretmen, 9 öğrenci ve 2 veli rotası, 12 auth ve açık sayfa
- 7 API rotası
- 47 server action dosyası (admin hariç ~230 fonksiyon)
- 182 farklı RPC
- 2 Vercel cron

Sır ya da sunucu gerektiren dosyalar `grep` ile etiketlendi: `createServiceClient`, `checkRateLimit`, `logAuthEvent`, AI, Google, iyzico, çerez, `process.env.*SECRET|KEY`, Storage.

### 2.1 Kimlik ve açık sayfalar

| Web | Mobil ekran | Veri kaynağı | Mobilde çağrı | Not |
|---|---|---|---|---|
| `/giris`, `/login`: `unifiedLoginAction` / `loginAction` | Giriş (rol sekmeli) | Supabase Auth + `check_rate_limit` + `log_auth_event` | **A** `POST /api/mobile/auth/login` | Hız sınırı ve giriş kaydı 165'ten beri yalnız sunucuda. Doğrudan `signInWithPassword` bunları atlardı, bu yüzden uç şart. Uç oturum (access+refresh) döner. |
| `/giris/ogrenci`: `memberCodeLogin` | PIN girişi | `verify_member_pin` (service) + HMAC türetilmiş şifre (`STUDENT_LOGIN_SECRET`) | **A** `POST /api/mobile/auth/pin` | Sır cihazda olamaz. Kilit ve hız sınırı mesajları `rateLimitMessage` ile aynı. |
| PIN sıfırlama talebi: `requestPinResetAction` (`request_pin_reset`) | "PIN'imi unuttum" | RPC | **A** `/api/mobile/auth/pin-reset` | Web'de hız sınırlı, aynı kalır. |
| `/forgot-password`: `requestPasswordResetAction` | Şifremi unuttum | Auth | **A** `/api/mobile/auth/password-reset` | E-postadaki bağlantı uygulamaya döner (§3.6). |
| `/update-password`: `updatePasswordAction` | Yeni şifre | Auth | **D** `auth.updateUser` + **A** kayıt | Web'deki giriş kaydı korunur. |
| `logoutAction` | Çıkış | Auth | **A** `/api/mobile/auth/logout` sonra yerel `signOut` | Push token silme ve giriş kaydı da bu uçta. |
| `/register`, `/kurulum/ogretmen`: `registerAction`, `setupTeacherWorkspaceAction` | **Yok (v1)** | — | — | §4.1 [K-02]. Uygulamada kayıt yok, nötr yönlendirme de yok. **22.12.2026: K-U1 ile değişti, kayıt U5'te açılıyor.** |
| `/kurulum/odeme`, `/ayarlar/abonelik`: `purchaseLicenseAction`, iyzico | **Yok** | — | — | 3.1.1. Fiyat, plan ve süre sayacı gösterilmez. |
| `/partner` | **Yok** | — | — | Hakediş, 3.1.1 açısından riskli. |
| `/invite/[token]`, `/hosgeldin`: `acceptInviteAction`, `acceptInvitationByIdAction` | Davet kabul | `accept_*` RPC + hız sınırı | **A** `/api/mobile/invite/accept` | Universal Link ile açılır; uygulama yoksa web'e düşer. |
| `signInWithGoogleAction` | **Yok** | — | — | Sosyal giriş eklenmez. Eklenirse 4.8 gereği Apple ile Giriş de şart olur (not). |
| `/gizlilik`, `/kosullar`, `/iade`, `/mesafeli-satis`, `/on-bilgilendirme` | Ayarlar > Hukuki | Web sayfası | **Y** `WebBrowser.openBrowserAsync` | Yalnız `/gizlilik` ve `/kosullar` gösterilir. `/iade` ile `/mesafeli-satis` satışla ilgili, bu yüzden mobilde bağlanmaz. |
| `/`, `/ozellikler`, `/blog`, `/demo`, `/erisim` | **Yok** | — | — | Pazarlama sayfaları. Uygulama girişli. |
| `workspace-actions.switchWorkspaceAction` (çerez) | Çalışma alanı seçici | `my_workspace_ids` | **D** + yerel seçim | Çerez yerine yerel tercih. Sunucuya `X-Workspace-Id` başlığı gider ve üyelikle doğrulanır. |

### 2.2 Öğretmen

| Web rotası | Mobil ekran | Server action'lar | Çağrı | Not |
|---|---|---|---|---|
| `/teacher` (dashboard), `markDayNoteSeenAction` | **Bugün** sekmesi | student-overview, attention, day notes | **D** | İskelet yükleme ve çekip yenileme var. |
| `/students`, `/students/new`, tag-actions, `students/actions` (create/update/assign/archive/restore/purge) | **Öğrenciler** | 7 + 3 | **D** | Kalıcı silmede ad yazarak onay (134) aynen var. Fotoğraflar 166 kuyruğuyla silinir. |
| `/students/[id]` (genel bakış), note-actions, intervention-actions | Öğrenci detayı | 3 + 3 | **D** | §5.6 ekran tarifi. |
| `/students/[id]/edit`, archive card, check-in-actions | Öğrenci düzenle | 1 + 7 | **D** | |
| `/students/[id]` giriş bilgileri: `student-login-actions` (issue/renew/convert/disable) | Giriş bilgileri | service + HMAC sır | **A** `/api/mobile/member-logins/*` | PIN ekranında ekran görüntüsü engellenir (§7.6). |
| `invite-actions` (create/revoke) | Davet oluştur, paylaş | RPC | **D** + **Y** paylaşım sayfası | Davet bağlantısı Universal Link. |
| `/students/[id]/homework/new` (+draft, template) | **Ödev ata** | 4 + 2 + 3 | **D** | §5.6. Taslak cihazda tutulmaz, sunucuda tutulur (mevcut davranış). |
| homework-actions (approve/reject/release/carry/close…) | Ödev planı, onaylar | 12 | **D** | İyimser güncelleme (§7.1). |
| `/tasks` (onay kuyruğu) | **Onaylar** sekmesi | 4 | **D** | Bildirim eylemi: "Onayla" (§6). |
| `/students/[id]/haftalik-akis` | Haftalık akış | 3 | **D** | |
| `/students/[id]/books/[bookId]`: map/target-actions | Öğrenci kitap haritası | 3 + 6 | **D** | |
| `/students/[id]/curriculum`, `/curriculum` (şablonlar) | Müfredat | 4 + 3 | **D** | Şablon editörü sadeleştirilmiş düzende (F5). |
| `/students/[id]/dersler`, `/dersler/[scopeId]` | Dersler ve akademik görevler | 10 | **D** | |
| `/students/[id]/gorusmeler`, `/gorusmeler` | **Takvim** sekmesi | 21 | **D** | Hizmet yapısı editörü F5'te. |
| takvim-actions (sync/list/set/disconnect/match/unlink), `/api/google/calendar/*` | Google Takvim bağlantısı | Google API + şifreli token (`lib/calendar/crypto.ts`) | **A** `/api/mobile/calendar/*` | OAuth yalnız sistem tarayıcısında (§3.7). |
| `/students/[id]/hata-defteri`: teacher mistake actions | Öğrencinin Hata Defteri | 4 + Storage | **D** + Storage | Kamera ve galeri. Yükleme yolu web ile aynı (§3.8). |
| `/hata-defteri` (tüm öğrencilerin hata özeti) | Daha › Hata Defteri | okuma | **D** | Öğrenciye dokununca öğrencinin defterine gider. |
| `/students/[id]/report`, `ai-actions` | Rapor ve AI özet | AI Gateway anahtarı | **A** `/api/mobile/ai/summary` | 5.1.2(i): açık bilgilendirme ve onay (§4.1). |
| `/students/[id]/protection` | Koruma havuzu | 2 | **D** | |
| `/students/[id]/goals` | Hedefler ve kaynak arşivi | target-actions | **D** | |
| `/students/[id]/zaman-tuneli` | Zaman tüneli | okuma | **D** | |
| `/books`, `/books/new`, `/books/library…`, `books/actions` | Kitaplar | 6 | **D** | |
| `/books/[id]`, `/edit`, `/subsections`, `/eslestir` (24 action) | Kitap yapısı ve konu eşleme | 24 | **D** | Telefon için adım adım editör; iPad'de iki sütun (F5). |
| `/books/export` (route, CSV/JSON) | Dışa aktar | `lib/book-backup.ts` | **D** okuma + **Y** dosya ve paylaşım | `expo-file-system` + `expo-sharing`. |
| `/finans`, `/finans/[id]` (15 action) | Finans | 15 | **D** | Para kuruş tamsayı. Bu öğretmenin gerçek ders ücreti takibi, uygulama içi satış değil (3.1.3(e) kapsamında fiziksel/gerçek hizmet). |
| `/terms` | Dönemler | 4 | **D** | |
| `/destek`, `/destek/[id]` | Destek | 3 | **D** | Yanıt gelince push bildirimi. |
| `/ayarlar`: account, e-posta bildirimleri, şifre | Ayarlar | 3 | **D** (+**A** şifre kaydı) | Bildirim tercihleri ekranı eklenir (§6). |
| `/ayarlar/guvenlik` | Güvenlik (giriş geçmişi) | okuma | **D** | Biyometrik kilit anahtarı burada. |
| `/ayarlar/veri`: request/cancel deletion; close-workspace | Hesap ve veri, **Hesabı sil** | `request_data_deletion` | **D** | 5.1.1(v), §4.1. |
| `/ayarlar/abonelik` | **Yok** | — | — | Yerine nötr "erişim durumu" satırı (§4.1). |

### 2.3 Öğrenci

| Web | Mobil | Action'lar | Çağrı | Not |
|---|---|---|---|---|
| `/student` (ödev listesi, check-in, geçmiş borç bloğu) | **Ödevler** sekmesi | `student/actions` (5) | **D** | Borç bloğu öğretmene ödenecek ders ücreti; satış değil. |
| `/student/haftam` | **Haftam** sekmesi | 16 | **D** | Çevrimdışı okuma, iyimser işaretleme. |
| `/student/hata-defteri`, `/yeni`, `/tekrar` | **Hata Defteri** sekmesi | 7 + Storage | **D** + Storage | Kamera izni ilk fotoğrafta istenir. |
| `/student/soru` | Soru sayacı | `logQuestionsAction` | **D** | Hızlı ekleme widget'ı v1.x'te [K-09]. |
| `/student/review` | Tekrar | okuma ve yazma | **D** | |
| `/student/books/[id]`, `/student/curriculum` | **Kitaplarım** | okuma | **D** | |
| — | Profil: çıkış, biyometrik kilit, bildirimler, **hesabımı sil** | yeni RPC | **D** | §3.5 M-170. |

### 2.4 Veli

| Web | Mobil | Çağrı | Not |
|---|---|---|---|
| `/parent` (özet, ödeme durumu), `createPaymentNoticeAction` | **Özet** ve **Ödemeler** | **D** | "Ödeme bildirdim", öğretmene yapılan ders ödemesinin kaydı. Uygulama içi satın alma değil. |
| `/parent/students/[id]/books/[bookId]` | Kitap ilerlemesi | **D** | |
| — | Profil ve hesabımı sil | **D** | M-170 |

### 2.5 Sunucu tetikleyicileri

| Mevcut | Mobil etkisi |
|---|---|
| Cron `hatirlatmalar` (günlük): deneme bitiş e-postası, e-posta günlüğü temizliği, Calendar eşitleme, 166 depo temizliği | Değişmez. Push gönderimi buraya **eklenmez**: Vercel Hobby'de cron günde birle sınırlı. Push için ayrı yol var (§6.3). |
| Cron `purge-auth-events` | Değişmez. |
| `/api/billing/callback` | Değişmez. Mobilde ödeme yok. |
| `/api/m` (anonim pazarlama olayı) | Mobilde kullanılmaz (§4.1 ATT). |

---

## 3. Mimari, monorepo ve backend değişiklikleri

### 3.1 Monorepo (npm workspaces)

```
apps/web/            ← bugünkü kök (git mv; geçmiş korunur)
apps/mobile/         ← Expo SDK 58, expo-router
packages/shared/     ← zod şemaları, tipler, servisler, saf yardımcılar, i18n metinleri
packages/config/     ← eslint, tsconfig tabanları
```

**Ön koşul [K-03]: web'i React 19'a yükseltmek.** Web React 18.3, Expo SDK 58 ise React 19.3 istiyor. Tek depoda iki React sürümü, paylaşılan pakette kopya React ve hook hatası üretir. Next 15.5 React 19'u destekliyor. Bu ayrı bir PR'dır, monorepo taşımasından önce yapılır.

**Geçiş adımları (her biri ayrı PR; web hiç bozulmadan):**
1. React 19 yükseltmesi. 3123 birim testi, e2e ve a11y yeşil olmalı.
2. `git mv` ile kökü `apps/web`'e taşıma.
   - Vercel'de Root Directory → `apps/web`.
   - `vercel.json` cron yolları aynı kalır.
   - CI'da `working-directory` güncellenir.
   - `process.cwd()` ile dosya okuyan testler (audit-grants, function-grants, service-client-usage…) web kökünden koşar.
   - `supabase/` kökte kalır.
   - `.github/workflows/yedek.yml` değişmez.
3. `packages/shared` iskeleti. Önce saf modüller taşınır:
   - `iso-week`, `format`, `finance` (kuruş), `validation` (zod), `auth-errors`
   - `rate-limit` mesajları, `share-text`, `plan-message`, `homework-status`, `weekly-plan`
   - `mistakes/schema`, `unit-labels`
   - Web, bu modülleri eski yoldan yeniden dışa aktarır; import'lar kademeli değişir.
4. `apps/mobile` iskeleti.

**Sınır kuralları (CI'da):**
- `packages/shared` içinde `server-only`, `next/*`, `@/lib/supabase/server|service` ve `process.env.*(SECRET|KEY)` import'u yasak (eslint `no-restricted-imports` + test).
- Mobil kaynağında yalnız `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_API_URL` ve `EXPO_PUBLIC_SENTRY_DSN` geçebilir.
  - Yasak liste: `SERVICE_ROLE`, `STUDENT_LOGIN_SECRET`, `AI_GATEWAY_API_KEY`, `CRON_SECRET`, `IYZICO_*`, `GOOGLE_CLIENT_SECRET`, `CALENDAR_TOKEN_KEY`…
  - Bunları bulan test `tests/mobile-no-secrets.test.ts` olur. Ayrıca derlenmiş JS paketi (`expo export`) de taranır.

### 3.2 Ortak servis katmanı (server action'ların mobilden çağrılamaması)

**Desen:**
- Her action dosyasındaki iş mantığı `packages/shared/services/<alan>.ts` içine taşınır. İmza: `(db: SupabaseClient, ctx: {workspaceId, profileId, role}, input) => Promise<Result>`. zod doğrulaması, RPC çağrıları ve `dbErrorToTr` buradadır.
- Server action ince sarmalayıcı olur: `getTeacherContext()` → servis → `revalidatePath`.
- Mobil, aynı servisi kendi istemcisiyle (kullanıcı JWT'si) cihazda çağırır. Güvenlik RLS ve definer RPC denetimlerinde olduğu için bu güvenlidir. Cihazda koşan kod hiçbir sır görmez.
- `getTeacherContext` ikiye ayrılır:
  - `resolveTeacherContext(db, workspaceHint)`: paylaşılan, üyeliği doğrular.
  - Web'in çerez okuyan sarmalayıcısı.
- **Taşıma sırası mobil fazlarını izler:** öğrenci servisleri F2'de, öğretmen çekirdeği F4'te… Her taşıma PR'ı web testleri yeşilken birleşir. Davranış değişmez; mevcut testler bekçidir. Her servis için ayrıca `packages/shared` altında birim testi eklenir.
- `logAudit` (`log_audit_event` RPC) authenticated'a açık; servisten çağrılabilir. Kayıt [V-01] kapsamında doğrulanır.

### 3.3 Mobil istemci ve oturum
- `@supabase/supabase-js`: `auth.storage` için SecureStore adaptörü. Sınır aşılırsa AES anahtarı SecureStore'da, şifreli oturum AsyncStorage'da tutulur (Supabase'in RN örneği) [V-02].
- Ayarlar: `autoRefreshToken: true`, `detectSessionInUrl: false`, `flowType: 'pkce'`. AppState ile `startAutoRefresh` / `stopAutoRefresh`.
- `/api/mobile/*` çağrıları `Authorization: Bearer <access_token>` ile yapılır. Sunucu `auth.getUser(token)` ile doğrular ve bu token'la RLS'li istemci kurar. Service client yalnız sırrın gerektiği adımda kullanılır.
- **Çıkış:** varsayılan `signOut({ scope: 'local' })`. Güvenlik ekranında "Tüm cihazlardan çık" = `scope: 'global'`. Çıkıştan önce `/api/mobile/auth/logout` push token'ı siler ve `logout` olayını yazar.
- **Çoklu cihaz:** izinli. Her cihaz ayrı oturum ve ayrı push token. Giriş geçmişinde cihaz görünür (`user_agent` = "İZ iOS 1.0 (iPhone)").
- **Oturum süresi:** Supabase varsayılanları (JWT 1 saat, refresh). [K-04]: öğrenci ve veli için 30 gün hareketsizlikte yeniden PIN.
- **Biyometrik kilit (isteğe bağlı):** `expo-local-authentication`. Oturumun yerine geçmez, uygulamayı arka plandan dönüşte kilitler. 3 başarısız denemede PIN veya şifreyle giriş. Kurulum Ayarlar > Güvenlik'ten.

### 3.4 Yeni API uçları (`apps/web/app/api/mobile/*`)

Hepsi `Bearer` ister. Tarayıcı çağrısı reddedilir: `Origin` başlığı varsa 403, CORS yok. Hız sınırı `checkRateLimit` ile. Gövde zod ile doğrulanır. Yanıt `{ data } | { error: tr }`.

| Uç | Neden sunucu | Güvenlik gerekçesi |
|---|---|---|
| `POST auth/login` | `check_rate_limit`, `log_auth_event` yalnız service_role (165) | Kova anahtarı sunucuda IP'den kurulur, O-02 korunur. |
| `POST auth/pin` | `verify_member_pin` service + `STUDENT_LOGIN_SECRET` | O-03 korunur. Sır sunucuda kalır, cihaza yalnız oturum döner. `memberCodeLogin` çekirdeği `lib/auth/member-login.ts`'e alınır; web ve mobil aynı fonksiyonu kullanır. |
| `POST auth/pin-reset`, `auth/password-reset` | hız sınırı | Hesap numaralandırmaya karşı web ile aynı nötr mesaj. |
| `POST auth/logout`, `auth/password-changed` | `log_auth_event` | O-04 korunur. |
| `POST member-logins/{issue,renew,convert,disable}` | service client + HMAC | Mevcut İSTİSNA 2 kapsamı. `tests/service-client-usage.test.ts` listesine gerekçesiyle eklenir. |
| `POST ai/summary` | `AI_GATEWAY_API_KEY` | Kota (146) ve onay kaydı (M-172) denetlenir. |
| `POST calendar/{ticket,sync,list,set,disconnect,match,unlink}` | Google token şifre anahtarı | Token cihaza hiç gelmez. |
| `POST invite/accept` | hız sınırı | |
| `GET config` (oturumsuz) | yok | `{ minVersion:{ios,android}, latestVersion, maintenance }`. Statik JSON, hiçbir kişisel veri yok. |

**Toplu dışa aktarma** sunucuya gitmez. RLS altında cihazda okunur, dosya cihazda üretilir.

### 3.5 Migration'lar (öneri; her biri doğrulama bloklu ve testli, uygulamayı siz yaparsınız)

> Not (30.11.2026): 167 numarası AI onayına verildi (`167_ai_disclosure_consent.sql`, M-172'nin karşılığı, uygulandı). Aşağıdaki numaralar uygulama sırasında birer kayar; M-172 artık gerekmez.

| No | İçerik | Yetki ve gerekçe |
|---|---|---|
| 167 `push_tokens` | `id, profile_id, workspace_id?, role, platform, expo_token UNIQUE, app_version, created_at, last_seen_at` | RLS: `profile_id = current_profile_id()` için SELECT / INSERT / DELETE, UPDATE yok. Anon yok. Gönderici service_role. Başkasının token'ı görülemez. |
| 168 `notification_preferences` | `profile_id, event, enabled`; varsayılanlar katalogdan | Kendi satırları. |
| 169 `notification_outbox` | `event, recipient_profile_id, payload jsonb (kişisel veri asgari), dedupe_key UNIQUE, send_after, sent_at, attempts, last_error` + olay tetikleyicileri (AFTER INSERT/UPDATE: ödev yayımlandı, teslim, onay/ret, destek yanıtı, veli ödeme bildirimi) | **Yalnız service_role** (166'daki kuyruk deseni). İstemci kuyruğa yazamaz, sahte bildirim gönderilemez. Tetikleyici fonksiyonlar `SECURITY DEFINER`, istemciye REVOKE. |
| 170 `request_member_account_deletion()` | Öğrenci ya da veli kendi hesabı için silme talebi açar. `deletion_requests`'e yeni `scope='member'`. Öğretmene bildirim gider ve Veri ekranında görünür. | authenticated'a GRANT, `INCELENMIS` izin listesine nottan sonra. Çağıran yalnız kendisi için açabilir (`is_student_self` / `parent` denetimi). Başkasının hesabı silinemez. Yürütme öğretmen onayıyla ya da 30 gün sonra [K-05]. |
| 171 `close_own_member_login` (gerekirse) | Velinin kendi girişini kapatması | M-170'in "yalnız veli girişi" kolu [K-05]. |
| 172 `ai_disclosure_consent` | `profiles.ai_consent_at` + `accept_ai_disclosure()` | authenticated, yalnız kendi profili. AI ucu onay yoksa reddeder. 5.1.2(i) kanıtı. |

Yeni anon GRANT önerilmez. 164 gereği yeni fonksiyonlar kapalı doğar; her GRANT açıkça yazılır ve `authenticated-definer-allowlist`'e gerekçesiyle eklenir.

### 3.6 Deep link (auth e-postaları ve davetler)
- **Universal Links / App Links:** `https://www.matematiginmuhendisi.com`.
  - `public/.well-known/apple-app-site-association` ve `assetlinks.json` dosyaları `application/json` olarak, **yönlendirmesiz** sunulur. Apex'ten www'ye yönlendirme AASA'yı bozar; e-postalardaki host www olmalı [V-03].
- **Yollar:**
  - `/invite/*`
  - `/m/auth/*`: yeni ve yalnız mobil. Şifre sıfırlama ve e-posta değişikliği dönüşü buraya gelir. Web karşılığı "Bu bağlantıyı İZ uygulamasında açın ya da web'de devam edin" sayfasıdır.
  - Web akışı (`/auth/callback`) dokunulmaz.
- Mobilden istenen sıfırlamada `redirectTo = https://www…/m/auth/reset` (PKCE, kod doğrulayıcı cihazda). Supabase Redirect URLs listesine bu yol eklenir.
- **Parametre doğrulama:** zod ile yalnız beklenen parametreler kabul edilir. Token ve kod log'a yazılmaz. Rol uyuşmazsa ekran açılmaz.

### 3.7 Google Calendar
- **Akış:**
  1. Mobil `calendar/ticket` ucunu çağırır; 5 dakikalık, tek kullanımlık, kullanıcıya bağlı bir bilet alır.
  2. `WebBrowser.openAuthSessionAsync('https://www…/api/google/calendar/connect?ticket=…', 'iz://calendar')` çağrılır.
  3. Mevcut sunucu callback'i token'ı şifreleyip kaydeder ve `iz://calendar/connected`'a döner.
- **Sonuç:**
  - Aynı web OAuth istemcisi ve aynı redirect URI kullanılır; yeni Google doğrulaması ve yeni kapsam gerekmez. Google'ın "gömülü WebView'da OAuth yasak" kuralı sağlanır.
  - Mobil client ID kullanılmaz; bu, ayrı doğrulama ve ayrı kapsam onayı demek olurdu.
  - Callback'te `ticket` dalı eklenir; mevcut çerezli web akışı aynen kalır.

### 3.8 Hata Defteri fotoğrafları
- Kamera ya da galeri: `expo-image-picker`. İzin, ilk "Fotoğraf ekle"de istenir. Sıkıştırma: `expo-image-manipulator` (WebP/JPEG, `lib/mistakes/image-compress.ts` ile aynı boyut ve kalite, ≤600 KB, 161 bucket sınırı).
- Yükleme yolu `{workspace}/{student}/{uuid}.webp`; doğrudan Storage, 161 politikaları (`_mistake_photo_access`) geçerli. Görüntüleme imzalı kısa süreli URL ile. Silme web ile aynı; zincirleme silmede 166 kuyruğu.

### 3.9 WhatsApp ve paylaşım
- `lib/share-text.ts` / `plan-message.ts` metinleri `packages/shared`'a taşınır. `Linking.openURL('whatsapp://send?text=…')`; uygulama yoksa `https://wa.me/?text=…`; genel paylaşım için `Share.share`.

---

## 4. Mağaza uyum matrisi

### 4.1 Apple

| Kural | Risk | Çözümümüz | Kanıt / konum |
|---|---|---|---|
| **3.1.1 / 3.1.1(a)** IAP; TR mağazasında dış satın alma bağlantısı ve CTA yasak | **Yüksek** | Uygulamada ve meta veride fiyat, plan, "yükselt", "web'den satın al", süre sayacı, partner ve hakediş yok. `/iade`, `/mesafeli-satis` bağlantısı yok. Sınırsız ifadeler testle taranır. | `tests/mobile-store-copy.test.ts`: `fiyat\|₺\|TL\|satın\|abonelik\|yükselt\|plan\|lisans al\|deneme süresi` yasak liste (ders ücreti ekranları hariç tutulan bağlamlar). |
| **3.1.3(b)(c)** web'den alınan erişim | **Yüksek** [K-01] | **Öneri A:** v1 "yalnız mevcut hesaba giriş" ile gönderilir: kayıt yok, satış yok, nötr erişim ekranı. App Review notunda İZ'in öğretmen ve kurumların öğrencileri için kullandığı bir sınıf/koçluk yönetim aracı olduğu (3.1.3(c) örneği "classroom management tools"), hesapların öğretmen tarafından oluşturulduğu ve uygulamada hiçbir dijital içerik satılmadığı yazılır. **Ret olursa B:** lisans için IAP (aylık/yıllık abonelik, StoreKit 2 + Play Billing), Apple payı %15 (Small Business Program). **C:** yalnız kurum satışı. Ayrıntı §9. | Ret gerekçesi alınırsa B'ye geçiş F8'de ~M efor. **22.12.2026: B seçildi (K-U1).** |
| Lisans/deneme bitince ekran | Orta | Sahip öğretmen: *"Bu çalışma alanına erişim şu an kapalı. Verileriniz silinmedi ve korunuyor."* Öğretmen üyesi, öğrenci, veli: *"Çalışma alanına erişim şu an kapalı. Ayrıntı için öğretmeninizle görüşün."* Düğme yalnız "Çıkış yap". Bağlantı, CTA ve "web" sözcüğü yok. | `components/access-closed.tsx` |
| Kayıt (deneme başlatma) mobilde mi | [K-02] | **Öneri: v1'de yok.** Uygulamada kayıt varsa deneme bir dijital erişim sunumu olur, ve 3.1.1'e göre ücretsiz deneme "Price Tier 0 non-consumable IAP" olarak sunulmalı, bitişte ödeme de IAP olmalı. Kayıtsız girişte bu soru doğmaz. Giriş ekranında yalnız *"Hesabınızı öğretmeniniz ya da kurumunuz oluşturur."* yazar (bağlantısız). | **22.12.2026: K-U1 ile değişti; kayıt U5'te açılıyor.** |
| **4.2** minimum işlevsellik | Orta | Yerel ekranlar, WebView yok (yalnız hukuki sayfalar sistem tarayıcısında). Yerel değer: push ve bildirim eylemleri, kamera, paylaşım sayfası, çevrimdışı okuma, biyometrik kilit, dosya dışa aktarma. | `tests/mobile-no-webview.test.ts`: `react-native-webview` bağımlılığı yasak. |
| **4.8** giriş servisleri | Düşük | Sosyal giriş yok, yalnız kendi hesap sistemi (muafiyet). Eklenirse Apple ile Giriş zorunlu. | |
| **5.1.1(v)** uygulama içi hesap silme | Yüksek | **Sahip öğretmen:** Ayarlar > Hesap ve veri > "Çalışma alanını ve hesabımı sil". 30 günlük talep, iptal edilebilir, web ile aynı RPC. **Sahip olmayan öğretmen:** kendi üyeliği ve hesabı için talep (M-170 genişletilir) [K-05]. **Öğrenci ve veli:** Profil > "Hesabımı sil" (M-170). Öğretmene talep düşer; 30 gün içinde yürütülür. Ekranda kim, ne zaman, ne silinir açıkça yazılır. Bu akış web'e de eklenir (eşlik). | |
| **5.1.1** veri asgariliği / **5.1.2** izinler | Orta | İzinler kullanım anında: kamera ilk fotoğrafta, fotoğraf kitaplığı ilk "Galeriden seç"te, bildirim ön izin ekranından sonra (§6.5). Türkçe metinler: `NSCameraUsageDescription` "Hata Defteri'ne sorunun fotoğrafını eklemek için kamerayı kullanır."; `NSPhotoLibraryUsageDescription` "Hata Defteri'ne galeriden soru fotoğrafı seçmek için kullanılır."; `NSFaceIDUsageDescription` "Uygulamayı Face ID ile açmanız için kullanılır." Konum, kişiler ve mikrofon izni istenmez. | `app.config.ts` `ios.infoPlist`; plugin `expo-image-picker` `photosPermission`/`cameraPermission` |
| **5.1.2(i)** üçüncü taraf AI | **Yüksek** | **Kod bulgusu:** AI özeti veriyi (adsız, serbest metinsiz haftalık özet) Vercel AI Gateway üzerinden Anthropic'e (`anthropic/claude-haiku-5-5`) gönderiyor (`lib/ai/gateway.ts`). Gizlilik metninde AI'dan **hiç söz edilmiyor**. Çözüm: ilk kullanımda bilgilendirme ve açık onay ekranı (M-172); gizlilik metnine AI bölümü (web için de); App Privacy'de beyan. | `lib/ai/gateway.ts:16-17`, `app/gizlilik/page.tsx` |
| Privacy Manifest | Orta | `ios.privacyManifests`: `NSPrivacyTracking=false`, tracking domain yok, collected data türleri §4.3 ile aynı, required-reason API'ler: UserDefaults `CA92.1`, FileTimestamp `C617.1`, SystemBootTime `35F9.1`, DiskSpace `E174.1` [V-04: SDK 58 ve kullanılan her paket için `npx expo prebuild` sonrası birleşik manifest kontrol edilir]. Sentry'nin kendi manifesti var. | `app.config.ts` |
| ATT | Düşük | İzleme ve reklam SDK'sı yok; Vercel Analytics ve `/api/m` mobilde yok; ATT istemi yok. Ürün analitiği v1'de yok [K-10]. Gerekirse sunucu tarafı, kimliksiz sayaçlar. | |
| Kids kategorisi / yaş derecesi | Düşük | Kids seçilmez. Kategori Eğitim (birincil), İş (ikincil). Yaş anketi taslağı: şiddet, cinsellik, kumar, ilaç yok; sınırsız web yok; kullanıcı içeriği sınırlı (öğretmen-öğrenci notları ve fotoğraflar, herkese açık değil); mesajlaşma yok (destek yalnız öğretmen-İZ) → **4+** beklenir [V-05: 2025 anket sürümü]. | |
| iPad `supportsTablet` | Orta [K-06] | **Öneri v1: false.** iPad'de iPhone uyumluluk modunda çalışır, ama inceleme yine iPad'de yapılabilir; iPhone düzeni iPad'de bozulmamalı (test listesinde). v1.1'de true ve iki sütunlu öğretmen düzeni. Tam eşlik ağır editörleri iPad'de daha anlamlı kılıyor; erken true isterseniz +M efor ve ek ekran görüntüsü. | |
| İnceleme notları ve demo | Yüksek | Ayrı "İZ İnceleme" çalışma alanı: süresiz lisans (`admin` ile `grant_license`, bitişsiz), 3 öğrenci, 1 veli, örnek ödev, Hata Defteri ve kitap verisi. Hesaplar: demo öğretmen (e-posta+şifre), demo öğrenci (kullanıcı adı+PIN), demo veli (kullanıcı adı+PIN). Notta PIN girişinin ne olduğu, rollerin nasıl seçildiği ve uygulamada satın alma olmadığı yazılır. Demo hesapların PIN kilidine (5 hatada 15 dk) takılmaması için rehber verilir. | §7.5 metni |
| 2.5.2 / 3.3.2 OTA | Düşük | EAS Update yalnız JS düzeltmeleri için; amacı ya da özellik setini değiştiren güncelleme mağaza sürümüyle. | §7.3 |
| Export compliance | Düşük | `ITSAppUsesNonExemptEncryption=false` (yalnız HTTPS/OS şifrelemesi) [V-06]. | |

### 4.2 Google Play

| Politika | Risk | Çözüm |
|---|---|---|
| Ödemeler | Orta | Apple ile aynı; uygulamada satış ve bağlantı yok ("consumption-only"). K-01 B seçilirse Play Billing. **22.12.2026: B seçildi (K-U1).** |
| Hedef kitle ve içerik | **Yüksek** [K-07] | **Kod bulgusu:** `GRADE_LEVELS` 9–12, Mezun, Diğer; ama LGS (8. sınıf, ~13–14 yaş) öğrencileri "Diğer" ile var ve 12 yaşında öğrenci olabilir. **Öneri:** hedef yaş grupları **13–15, 16–17, 18+** (13 altı işaretlenmez → Families programına girilmez). Mağaza listesi öğretmen ve koç odaklı. Uygulama çocuklara yönelik reklam ve içerik sunmuyor. Risk: Google LGS kitlesini 13 altı sayarsa Families gereklilikleri (SDK'lar Families onaylı, reklam yok) zaten büyük ölçüde sağlanıyor; Sentry'nin durumu kontrol edilir. Kurallar gereği 13 altı kullanıcı varsa beyan dürüst yapılmalı; 12 yaşında öğrenci kabul edilip edilmeyeceği ürün kararı. |
| Data Safety | Orta | Taslak §4.3. |
| Hesap silme | Yüksek | Uygulama içi (yukarıda) + **web URL'si**: yeni `https://www.matematiginmuhendisi.com/hesap-silme` (oturumsuz açılır; rol bazında adımlar, giriş yapıp talep, giriş yapamayan için e-posta adresi düz metin). Play Console "Delete account URL" alanına girilir. |
| Hedef API | Düşük | SDK 58 targetSdk 36 (Play'in 2026 şartını karşılar) [V-07: güncel Play son tarihi]. |
| Kapalı test | Süre | Kişisel geliştirici hesabıysa üretimden önce **12 test kullanıcısı, kesintisiz 14 gün** (doğrulandı). Kuruluş hesabıysa (D-U-N-S) bu kural uygulanmaz [V-08] → §9. |
| Bildirim izni | Düşük | Android 13+ `POST_NOTIFICATIONS` ön izin ekranından sonra. `SCHEDULE_EXACT_ALARM` / `USE_EXACT_ALARM` **kullanılmaz** (manifestten çıkarıldığı test edilir). Kanallar: "Ödevler", "Onaylar", "Dersler", "Hatırlatmalar", "Hesap". |

**Her iki mağaza:** Ayarlar > Hukuki'de Gizlilik, Kullanım Koşulları, KVKK Aydınlatma (sistem tarayıcısı) ve Destek: `BRAND.contactEmail` düz metin + kopyala düğmesi. Destek URL'si için yeni `/destek-mobil` sayfası (oturumsuz, iletişim bilgisi).

### 4.3 Beslenme etiketi ve Data Safety taslağı

| Veri | Toplanıyor | Amaç | Kimlikle bağlı | İzleme | Not |
|---|---|---|---|---|---|
| Ad, e-posta, telefon (ops.) | Evet | Uygulama işlevi | Evet | Hayır | Öğretmen girer. |
| Kullanıcı kimliği | Evet | İşlev | Evet | Hayır | |
| Fotoğraflar | Evet | İşlev (Hata Defteri) | Evet | Hayır | Herkese kapalı depo. |
| Diğer kullanıcı içeriği (ödev, not, soru kaydı, destek) | Evet | İşlev | Evet | Hayır | |
| Diğer finansal bilgi (ders ücreti, ödeme bildirimi) | Evet | İşlev | Evet | Hayır | Kart bilgisi yok. |
| Cihaz ve diğer kimlikler (push token) | Evet (Play), Apple'da kategori [V-09] | İşlev (bildirim) | Evet | Hayır | |
| Çökme ve tanılama | Evet | Uygulama performansı | Hayır (anonim) | Hayır | Sentry, PII temizli. |
| Konum, kişiler, gezinme, reklam kimliği | **Hayır** | | | | IP'den kaba konum yalnız giriş güvenliği kaydında sunucuda; Apple "Coarse Location" beyanı gerekir mi [V-10]. |

Şifreleme: aktarımda evet. Silme: uygulama içinden ve web URL'sinden talep, 30 gün.

### 4.4 Gizlilik metnine mobil bölümü (taslak, hukuk incelemesine)

> **Mobil uygulama.** İZ'in iOS ve Android uygulaması web ile aynı verileri işler. Ayrıca:
> **Bildirimler:** Bildirimlere izin verirseniz cihazınıza özel bir bildirim anahtarı (push token) Expo ve Apple/Google bildirim servisleri üzerinden mesaj iletmek için saklanır. Bildirim içeriğinde öğrencinin tam adı ve not içeriği yer almaz. Çıkış yaptığınızda anahtar silinir.
> **Kamera ve fotoğraflar:** Yalnız Hata Defteri'ne soru fotoğrafı eklerken, sizin izninizle kullanılır. Fotoğraf sıkıştırılarak herkese kapalı depoya yüklenir; cihazdaki galerinize erişim yalnız seçtiğiniz görselle sınırlıdır.
> **Cihaz bilgisi:** Uygulama sürümü, işletim sistemi sürümü ve cihaz modeli; hata ayıklama ve giriş güvenliği kaydı için.
> **Hata kayıtları:** Uygulama çökerse kişisel veri içermeyen teknik kayıt (Sentry, AB veri merkezi) gönderilir.
> **Biyometrik kilit:** Face ID ya da parmak izi verisi cihazınızdan çıkmaz; İZ bu veriye erişemez.
> **Yapay zekâ özetleri** (web ve mobil): öğretmenin isteğiyle, öğrencinin adını ve serbest metinleri içermeyen haftalık çalışma özeti, Vercel AI Gateway aracılığıyla Anthropic modeline gönderilir; sonuç kaydedilmez.
> Ek olarak yurt dışı aktarım maddesi (Vercel, Supabase bölgesi, Expo, Apple/Google push, Sentry, GitHub yedek) hukukçuyla yazılmalı.

---

## 5. Tasarım sistemi, navigasyon, onboarding

### 5.1 Token'lar (web `app/globals.css`'ten türetilir; `packages/shared/design-tokens.ts`, tek kaynak)
- **Renk:** web oklch değerleri sRGB hex'e çevrilir.
  - `primary` = oklch(0.54 0.162 40), sıcak turuncu; `background` 0.985/265, `foreground` 0.20/265, `accent`, `muted`, `border`, `destructive`.
  - Anlamsal renkler: success / warning / danger / info.
  - Koyu tema karşılıkları webdeki `.dark` bloğundan alınır.
  - Kontrast WCAG AA (≥4.5:1 metin), testle hesaplanır.
- **Tipografi:** Inter (`@expo-google-fonts/inter`, web ile aynı).
  - Ölçek: 12 / 14 / 16 / 18 / 22 / 28 / 34.
  - `allowFontScaling` açık, `maxFontSizeMultiplier` 1.6. Dynamic Type ile kırılan düzenler test listesinde.
- **Boşluk** 4'lük ızgara: 4…32. **Radius:** sm 4, md 6, lg 8, xl 12 (webdeki `--radius-*`).
- **Dokunma alanı** en az 44×44 pt / 48×48 dp. Simgeler `lucide-react-native` (web lucide ile aynı aile).
- **Bileşen kütüphanesi:** kendi ince katmanımız (Button, Field, Sheet, ListRow, Chip, EmptyState, Skeleton, Toast). Bileşen kütüphanesi seçimi [K-08]; öneri NativeWind 4 (web Tailwind 4 ile sınıf adlarının paylaşılması) + kendi bileşenler.
- **Etkileşim:**
  - Haptics (`expo-haptics`): onay, teslim, hata.
  - Reanimated: 150–250 ms giriş ve geçiş; `reduceMotion` sistem ayarına uyar.
  - Çekip yenileme her listede; iskelet yükleme; boş durum metni rol bazlı; hata durumunda "Tekrar dene".

### 5.2 Navigasyon (expo-router, rol bazlı grup)
```
app/(auth)/…            giriş, PIN, şifre, onboarding
app/(teacher)/(tabs)/   bugun | ogrenciler | onaylar | takvim | daha
app/(student)/(tabs)/   haftam | odevler | hata-defteri | kitaplarim | profil
app/(parent)/(tabs)/    ozet | kitaplar | odemeler | profil
```
- **Öğretmen "Daha" menüsü:** Kitaplar, Müfredat, Finans, Dönemler, Destek, Ayarlar, Çalışma alanı değiştir.
- **Rol yönlendirmesi:** oturumdaki üyelik → doğru grup. Yetkisiz gruba deep link → kendi ana sekmesi. Bu yalnız arayüz kuralı; güvenlik RLS'tedir.

### 5.3 Onboarding (bir kez, atlanabilir; tamamlanma yerel bayrakla)

**R0 · Rol seçimi**
- Başlık: "İZ'e hoş geldiniz"
- Alt metin: "Size uygun ekranları göstermemiz için seçin."
- Seçenekler: "Öğretmenim / Koçum" · "Öğrenciyim" · "Veliyim"
- Alt not: "Hesabınızı öğretmeniniz ya da kurumunuz oluşturur."

**Öğretmen (3 ekran)**
1. "Öğrencilerinizin haftası tek ekranda" · "Kim ödevini bitirdi, kim geride kaldı, bugün kiminle dersiniz var; hepsi Bugün sekmesinde."
2. "Ödevi kitaptan, sayfasıyla verin" · "Kitabı seçin, sayfa aralığını yazın, yayımlayın. Öğrenciniz anında görür."
3. "Onaylar cebinizde" · "Teslim edilen ödevi bildirimden açın, tek dokunuşla onaylayın."

**Öğrenci (3 ekran)**
1. "Haftan seni bekliyor" · "Bu hafta ne çalışacağın Haftam'da, gün gün."
2. "Yanlışını kaybetme" · "Yapamadığın sorunun fotoğrafını çek, Hata Defteri'ne ekle, zamanı gelince tekrar et."
3. "Bitirdiğini işaretle" · "Öğretmenin teslimini görür, geri bildirim gelince haber veririz."

**Veli (2 ekran)**
1. "Çocuğunuzun haftası, şeffaf" · "Ödevler, ilerleme ve öğretmen notları; yalnız sizin görmeniz gerekenler."
2. "Ödemeleri kolay takip edin" · "Ders ödemelerini görün, yaptığınız ödemeyi öğretmeninize bildirin."

**Akışın devamı:**
- **Giriş:**
  - Öğretmen: e-posta ve şifre.
  - Öğrenci ve veli: kullanıcı adı ve 6 haneli PIN. Sayısal klavye; PIN ekranında `secureTextEntry`.
- **Bildirim ön izni:**
  - Başlık: "Önemli anları kaçırmayın"
  - Rol bazlı madde örneği (öğrenci): "Yeni ödev geldiğinde · Ödevin onaylandığında · Tekrar günü geldiğinde"
  - Düğmeler: "Bildirimleri aç" (sistem istemi) / "Şimdi değil"
  - Sistem istemi yalnız "Bildirimleri aç" ile tetiklenir.
- **Öğretmen ilk kurulum:** öğrenci yoksa iki kart gösterilir. Her zaman Bugün'den kapatılabilir.
  - "İlk öğrencinizi ekleyin" → öğrenci formu
  - "İlk ödevi verin" → ödev ata
- **Görseller:** tek renkli çizgi illüstrasyon (marka turuncusu), ekran başına bir; Lottie yalnız onay animasyonunda (≤40 KB) [K-08].

### 5.4 İkon, splash, mağaza görselleri
- **İkon:** `brand/izlogo.png`'den 1024×1024 iOS, adaptive icon (ön plan + düz arka plan) Android; yazısız "İZ" monogram.
- **Splash:** `expo-splash-screen`, arka plan `background` token'ı, ortada monogram, koyu tema karşılığı.
- **Ekran görüntüleri:**
  - iPhone 6.9" (1320×2868) ve 6.5" (1284×2778) [V-11: güncel zorunlu boyutlar]
  - iPad 13" (supportsTablet açılırsa)
  - Android telefon 1080×1920+ ve özellik grafiği 1024×500
  - Sahneler: Bugün, Ödev ata, Haftam, Hata Defteri, Veli özeti, Onaylar. Demo verisiyle üretilir (gerçek öğrenci verisi yok).
- **Listeleme metni (TR):**
  - Ad: "İZ – Koçluk ve Öğrenci Takibi" (≤30)
  - Alt başlık: "Ödev, Haftam ve Hata Defteri"
  - Anahtar kelimeler (≤100): `koçluk,öğrenci takibi,ödev,LGS,YKS,TYT,AYT,hata defteri,veli,öğretmen,çalışma planı`
  - Açıklama: 4 paragraf; rol başına değer. "Hesap öğretmen ya da kurum tarafından oluşturulur" cümlesi; fiyat ve "web'den satın al" yok.
  - İngilizce listeleme opsiyonel [K-11].

### 5.5 Ekran tarifleri (wireframe düzeyi)

**Onboarding R0**
- Üstte logo.
- Üç büyük seçim kartı: simge, başlık, tek satır açıklama.
- Altta not.
- Kart seçilince sağa kayan tanıtım ekranları: sayfa noktaları, "Atla" sağ üstte, "Devam" altta.

**Öğretmen · Bugün**
- Üst çubukta çalışma alanı adı ve seçici.
- "Bugün" kartı: bugünkü dersler (saat, öğrenci, Meet simgesi).
- "Dikkat isteyenler" listesi: geride kalan, uzun süredir giriş yapmayan; renk çipiyle.
- "Onay bekleyen" sayaç kartı → Onaylar.
- Öğrenci günlük notları, okunmamış nokta.
- Çekip yenile.

**Öğretmen · Öğrenci detayı**
- Başlık: ad, sınav türü, etiket çipleri.
- Yatay segment: Genel · Ödevler · Kitaplar · Görüşmeler · Hata Defteri · Notlar · Finans.
- Genel: haftalık akış ilerleme çubuğu, son teslimler, aktif müdahaleler.
- Sağ üst "…": düzenle, giriş bilgileri, davet, arşivle.
- Altta sabit "Ödev ver" düğmesi.

**Öğretmen · Ödev ata**
1. Kitap seç: arama, son kullanılanlar.
2. Bölüm ve sayfa aralığı. Klavyede "2-10" serbest girişi `lib/page-ranges` ile ayrıştırılır; geçersizse satır altında hata.
3. Önizleme: "Bu hafta / son teslim: Perş 18:00" (sıradaki ders, `homework-defaults`).
4. "Ödeve ekle" ile alt sepet; birden çok kalem.

"Yayımla" haptik ve toast verir: "Ödev yayımlandı · Ali bildirim aldı".

**Öğrenci · Haftam**
- Hafta şeridi (Pzt–Paz, Europe/Istanbul, Pazartesi başlangıçlı; bugün vurgulu).
- Gün altında kalemler: kitap, sayfa, durum.
- Sola kaydır: "Bitirdim"; sağa kaydır: "Güne taşı".
- Kişisel kalem ekle (+). Gün notu alanı.
- Çevrimdışıyken üstte "Çevrimdışı · değişiklikler bağlantı gelince gönderilecek" bandı.

**Veli · Özet**
- Öğrenci kartı: ad, sınav türü. Birden çok çocuk varsa yatay seçici.
- "Bu hafta" halkası: tamamlanan / verilen.
- Ödev listesi: salt okunur.
- Öğretmenden notlar: veliye açık olanlar.
- "Ödemeler" kartı: son ödeme ve "Ödeme bildir".
- Hiçbir düzenleme kontrolü yok.

---

## 6. Bildirim kataloğu

### 6.1 Olaylar

| Olay | Alıcı | Varsayılan | Tetikleyici | Eylem |
|---|---|---|---|---|
| Yeni ödev / plan yayımlandı | Öğrenci | Açık | plan yayımlama | Ödevi aç |
| Ödev onaylandı / geri bildirim / reddedildi | Öğrenci | Açık | onay ve ret | Aç |
| Teslim yapıldı (toplu, 15 dk pencereyle birleşik) | Öğretmen | Açık | teslim | **Onayla** (bildirim eylemi) |
| Ders hatırlatması (1 saat önce) | Öğretmen, öğrenci | Açık | `sessions` zamanlanmış | Meet bağlantısı |
| Haftalık akış son günü yaklaşıyor | Öğrenci | Açık | `weekly_flows.due_at - 1 gün` | Haftam |
| Check-in günü | Öğrenci | Açık | check-in takvimi | Check-in |
| Hata Defteri tekrar günü | Öğrenci | Açık | tekrar planı | Tekrar et |
| Öğrenci günlük notu | Öğretmen | Kapalı | gün notu | Aç |
| Veli haftalık özeti (Pazar 19:00) | Veli | Açık | zamanlanmış | Özet |
| Veli ödeme bildirdi | Öğretmen | Açık | payment notice | Finans |
| Destek yanıtı | Öğretmen | Açık | ticket mesajı | Destek |
| Silme talebi (öğrenci veya veli açtı) | Sahip öğretmen | Açık | M-170 | Veri |
| Calendar bağlantı hatası | Öğretmen | Açık | sync hatası | Ayarlar |

Lisans ve deneme bitişi push ile **gönderilmez**; 3.1.1 açısından satışa yönlendirme sayılabilir. Bu bilgi e-postayla, webde kalır.

### 6.2 İçerik kuralları
- **Kilit ekranı metni:** öğrencinin yalnız adı; soyadı, not içeriği ve ücret yok. Örnek: "Ali'nin 3 teslimi onay bekliyor".
- **Payload:** yalnız rota ve kimlik. Ayrıntı uygulama açılınca RLS altında çekilir.

### 6.3 Gönderim mimarisi
1. **Kuyruğa yazma:** olay tetikleyicileri `notification_outbox`'a yazar (M-169). Zamanlanmış olaylar `send_after` ile kuyruğa girer. `dedupe_key` (olay + alıcı + kaynak id + gün) çift gönderimi önler.
2. **Gönderici:** Supabase **Edge Function `push-dispatch`**. Supabase'in **pg_cron**'u her dakika `pg_net` ile tetikler [V-12: Free planda pg_cron/pg_net varlığı].
   - Kuyruğu okur, alıcının tercihlerine ve sessiz saatlere bakar, Expo Push API'ye 100'lük gruplarla gönderir, makbuzları kontrol eder.
   - `DeviceNotRegistered` gelirse token'ı siler.
3. **Sırlar:** `EXPO_ACCESS_TOKEN` (push güvenliği açık) yalnız Edge Function sırrı.
4. **Neden Vercel cron değil:** Hobby planında günde bir koşu ve en fazla iki cron var; ikisi de kullanımda.

### 6.4 Sessiz saatler
- Europe/Istanbul 22:00–08:00. Öğrenciler için 22:00–07:30. Hafta sonu sabah 10:00'dan önce gönderilmez.
- Sessiz saatte üretilen bildirim saat bitince tek özet olarak gider. Ders hatırlatması istisnadır ama sessiz saatte ders olmaz.

### 6.5 Tercihler ve izin
- **Ayarlar > Bildirimler:** olay başına anahtar ve "Sessiz saatler" bilgisi. Android'de kanal ayarına kısayol.
- **İzin isteme anı:** onboarding'deki ön izin ekranı ve izin verilmemişse ilk anlamlı anda (öğretmenin ilk ödevi yayımlaması, öğrencinin ilk teslimi) tekrar bir kez sorulur. Açılışta sistem istemi gösterilmez. İzin verilmese de uygulama tam çalışır (5.1.2).

---

## 7. Teknik sağlamlık, test, CI ve yayın

### 7.1 Veri katmanı
- **TanStack Query v5:** `staleTime` ekran bazlı. Kalıcı önbellek `@tanstack/query-async-storage-persister` (MMKV); okuma çevrimdışı çalışır.
- **Hassas veri önbelleği:**
  - Finans ve öğretmen notları **önbelleğe yazılmaz**.
  - Çıkışta önbellek tamamen silinir.
  - Önbellek kullanıcı ve çalışma alanı anahtarıyla bölünür.
- **Yazma:** `useMutation` + iyimser güncelleme, hata olunca geri alma ve toast.
  - Çevrimdışı kuyruk yalnız **idempotent öğrenci işlemlerinde**: bitirdim/geri al, kişisel kalem, soru sayısı, check-in.
  - Diğer yazmalar çevrimdışıyken devre dışı ve açıklamalı.
- **Çakışma:** sunucu kazanır. Mutasyon `updated_at` beklentisiyle gider; uyuşmazlıkta yeniden çekilir ve "Bu kayıt başka bir cihazda değişti" uyarısı çıkar.
- **Ağ:** `@react-native-community/netinfo`. Zayıf bağlantıda 10 sn zaman aşımı ve üstel geri çekilme (en çok 3).
- **Yerel ayarlar:** tarih ve saat `Intl` + `packages/shared/iso-week` (Europe/Istanbul, Pazartesi). Sıralama ve arama `localeCompare(…, 'tr')`, "İ/ı" testli. Para kuruş tamsayı (`finance` yardımcıları); gösterim `Intl.NumberFormat('tr-TR')`. Hermes'in `Intl` kapsamı [V-13].

### 7.2 Hata izleme
- `@sentry/react-native`, **AB bölgesi** [K-12]: `sendDefaultPii: false`, session replay yok, breadcrumb'larda URL parametreleri ve metin girdileri temizlenir.
- `beforeSend` ad, e-posta, kullanıcı adı, PIN, token desenlerini maskeler. Kullanıcı kimliği yerine yalnız rol ve uygulama sürümü.
- Reşit olmayan öğrenci oturumunda ekran içeriği ve kullanıcı verisi gönderilmez.

### 7.3 Sürüm ve güncelleme
- **Zorunlu güncelleme:** açılışta `GET /api/mobile/config`. `minVersion` üstünde değilse tam ekran "Güncelleme gerekli" ve yalnız mağaza bağlantısı. `maintenance` için bilgi ekranı.
- **EAS Update:** `runtimeVersion: { policy: 'fingerprint' }`.
  - Kanallar: `development`, `preview`, `production`.
  - Üretime OTA yalnız JS hata düzeltmesi. Yeni özellik, izin ya da amaç değişikliği mağaza sürümüyle.
  - Aşamalı OTA (`--rollout-percentage`) ve geri alma (`eas update:rollback`) runbook'a yazılır.
- **Ortamlar:** `app.config.ts`'te `APP_VARIANT`.
  - Bundle id: `com.matematiginmuhendisi.iz`, `.preview`, `.dev` [K-13].
  - Yalnız `EXPO_PUBLIC_*` public değerler.
  - **Staging:** ikinci Supabase Free projesi önerilir. Branching ücretli; Free'de 2 proje hakkı var [V-14]. Migration'lar önce staging'e uygulanır. Preview derlemeleri staging'e bağlanır, üretim derlemesi canlıya.

### 7.4 Güvenlik
- Root/jailbreak tespiti yok.
- Ekran görüntüsü engeli `expo-screen-capture` ile [V-15]: PIN giriş ekranı ve öğretmenin öğrenci giriş bilgilerini gösterdiği ekran. Android'de FLAG_SECURE; iOS'ta ekran kaydı tespiti ve bulanıklaştırma, ama tam engel yok.
- Arka plan anahtar görüntüsünde (app switcher) PIN ekranları gizlenir.
- Deep link parametreleri zod ile doğrulanır.
- Loglar: `console` üretimde kapalı (babel plugin); log'a ad, e-posta, token yazılmaz.
- Sertifika sabitleme yok (Supabase sertifika döndürmesi kırar).

### 7.5 Test
- **Birim (jest + jest-expo):** `packages/shared` servisleri, yardımcılar (tr sıralama, kuruş, iso hafta), mesaj kataloğu.
- **Bileşen (RNTL):** PIN formu (kilit ve hız sınırı mesajları), erişim kapalı ekranı, izin ön ekranı, Haftam kaydırma eylemleri.
- **Sözleşme testleri (web tarafı, vitest):**
  - `/api/mobile/*` uçları: bearer yoksa 401, `Origin` varsa 403.
  - Hız sınırı, PIN ve giriş kaydı yolları `audit-grants` deseninde.
  - `service-client-usage` listesi güncel.
- **Statik bekçiler:** `mobile-no-secrets`, `mobile-no-webview`, `mobile-store-copy`, `android-no-exact-alarm`, `permission-strings-tr`.
- **e2e (Maestro, staging):**
  - Öğretmen: giriş → öğrenci ekle → ödev ver → onayla.
  - Öğrenci: PIN → Haftam bitirdim → fotoğrafla Hata Defteri kaydı.
  - Veli: PIN → özet → ödeme bildir.
  - Hesap silme talebi (üç rol).
  - Deep link davet.
  - **Çapraz çalışma alanı:** A öğretmeniyle B'nin öğrenci, ödev ve fotoğraf kimliğini açma → boş veya erişim yok (mevcut `TEST_TENANT_A/B` hesapları).
- **App Review notu taslağı:**
  > İZ, öğretmen ve koçların öğrencilerini takip ettiği bir eğitim yönetim aracıdır. Hesaplar öğretmen ya da kurum tarafından oluşturulur; uygulamada hesap oluşturma ve satın alma yoktur. Öğrenci ve veliler öğretmenin verdiği kullanıcı adı ve 6 haneli PIN ile girer: giriş ekranında "Öğrenci/Veli" sekmesini seçin. Demo öğretmen: … · Demo öğrenci: … / PIN … · Demo veli: … / PIN … . Hesap silme: Ayarlar › Hesap ve veri (öğretmen), Profil › Hesabımı sil (öğrenci/veli).

### 7.6 CI
- **PR başına:** lint, typecheck, jest (mobile + shared), vitest (web), `expo-doctor`, `npx expo export` (paket derlenir) + sır taraması.
- **EAS Build preview:** PR'da `build:preview` etiketiyle ya da master'a birleşince [K-14: EAS planı; ücretsiz kota her PR'a yetmeyebilir, V-16].
- **Yollar:** web CI `apps/web/**` değişince; mobil `apps/mobile/**` ya da `packages/**`.

### 7.7 Yayın
1. **iOS:** TestFlight dahili (ekip) → harici beta (Beta App Review; 5–10 öğretmen, öğrenci, veli) → App Store, aşamalı yayın 7 gün.
2. **Android:** Play dahili → kapalı test (≥12 kişi, kesintisiz 14 gün, kişisel hesapta zorunlu) → üretim, %10 → %50 → %100.
3. **Mağaza ön kontrol listesi:**
   - Demo hesaplar çalışıyor, lisans süresiz.
   - Uygulama metninde ve meta veride fiyat, satış ve web yönlendirmesi yok.
   - Hesap silme üç rolde uygulamada ve web URL'sinde.
   - Gizlilik, Koşullar ve Destek bağlantıları açılıyor.
   - Gizlilik metni mobil ve AI bölümleriyle canlıda.
   - İzin metinleri Türkçe ve kullanım anında isteniyor.
   - Privacy Manifest birleşik çıktısı kontrol edildi.
   - App Privacy ve Data Safety formları §4.3 ile aynı.
   - Yaş derecesi anketi dolu; Families ve Kids seçilmedi.
   - Exact alarm izni yok.
   - iPad uyumluluk modunda düzen bozuk değil.
   - AASA ve assetlinks yönlendirmesiz.
   - Sentry PII testi geçti.
   - OTA kanalları doğru.
   - Ekran görüntüleri demo verisiyle.
   - İnceleme notu PIN ve rol açıklamasıyla dolu.
   - Export compliance cevaplandı.

---

## 8. Fazlar ve iş kırılımı

Her faz sonunda çalışan ve test edilebilir bir çıktı olur.

| Faz | İçerik | Çıktı | Efor |
|---|---|---|---|
| **F0** Hazırlık ✅ (30.11.2026) | React 19 (web) · monorepo taşıma · `packages/shared` iskeleti · CI yolları · sır bekçileri · staging Supabase | Web canlıda aynen çalışıyor; `apps/mobile` dev build'de "merhaba" ekranı | M |
| **F1** Kimlik ve iskelet ✅ (30.11.2026; Sentry K-12 kararını bekliyor) | `/api/mobile/auth/*` + `lib/auth/member-login.ts` ortaklaştırma · Supabase istemcisi ve SecureStore · rol yönlendirmesi ve sekmeler · tasarım token'ları ve temel bileşenler · onboarding · biyometrik kilit · zorunlu güncelleme · Sentry · erişim kapalı ekranı · hukuki bağlantılar | Üç rol de giriş ve çıkış yapıyor, boş sekmeler; TestFlight ve Play dahili | M |
| **F2** Öğrenci | Ödevler, Haftam (çevrimdışı kuyruk), Hata Defteri (kamera, yükleme), tekrar, soru sayacı, kitaplar, müfredat, check-in · servis taşımaları | Öğrenci tam eşlik | L |
| **F3** Veli | Özet, kitap ilerlemesi, ödeme bildirimi | Veli tam eşlik | S |
| **F4** Öğretmen çekirdek | Bugün, öğrenciler (CRUD, etiket, arşiv, kalıcı silme), öğrenci detayı, ödev ata ve plan, onaylar, haftalık akış, notlar, müdahaleler, davet, giriş bilgileri (API), görüşmeler ve oturumlar | Günlük koç akışı telefondan | L |
| **F5** Öğretmen genişletilmiş | Kitaplar (yapı editörü, eşleme, kütüphane), müfredat şablonları, dersler ve akademik görevler, koruma, hedefler, zaman tüneli, finans v2, dönemler, destek, ayarlar ve güvenlik, Google Takvim (bilet akışı), AI özet (onay, M-172), dışa aktarma | Admin hariç tam eşlik | L |
| **F6** Bildirimler | M-167/168/169, Edge Function, pg_cron, olay tetikleyicileri, tercihler ekranı, bildirim eylemleri, Android kanalları | Katalogdaki tüm olaylar staging'de uçtan uca | M |
| **F7** Mağaza hazırlığı | M-170/171, hesap silme (3 rol, web dahil) · `/hesap-silme`, `/destek-mobil` · gizlilik metni mobil ve AI bölümleri · Privacy Manifest · App Privacy / Data Safety · demo çalışma alanı · ikon, splash, ekran görüntüleri, listeleme · AASA / assetlinks · Maestro takımı | Ön kontrol listesi tamamen işaretli | M |
| **F8** Yayın | Harici beta, Play kapalı test (14 gün), inceleme, aşamalı yayın · K-01 B gerekirse IAP · **22.12.2026: IAP U6'da; ilk gönderim U1–U6 bitince (K-U6)** | Mağazalarda | S (+ ≥14 gün takvim) |

Kaba toplam: tek geliştiriciyle F0–F7 ~10–14 hafta, F8'de inceleme ve kapalı test süresi ayrıca.

---

## 9. Sizden gereken kararlar ve hesaplar

**Verilen kararlar (30.11.2026)**
- **K-01 → A** kabul edildi: v1 yalnız mevcut hesaba giriş, uygulamada kayıt ve satış yok. Ek: web'deki ödeme ve satış kurgusu da Apple kurallarıyla uyumlu olacak şekilde değiştirilebilir. Kapsamı ayrıca konuşulacak.
  - **22.12.2026 (K-U1): geçersiz.** Uygulamada kayıt ve satın alma açılıyor (iOS'ta IAP, Android'de Play Billing). Ayrıntı: `docs/mobil-ux-plan.md` §9, §14.
- **AI bildirimi** (Risk 2): web için hemen düzeltilecek (ayrı PR).
- **K-03 → React 19** yükseltmesi yapılacak (ayrı PR). İkisi bitince F0 başlar.

**Kararlar**
- **K-01 (en önemli): Apple'da ödeme stratejisi.**
  - A: yalnız giriş, 3.1.3(c) gerekçesi (öneri).
  - B: baştan IAP.
  - C: yalnız kurum satışı.
  - Ret olursa B'ye geçmeye hazır mıyız, ve Apple'ın %15–30 payı kabul edilebilir mi?
- **K-02: Uygulamada kayıt.** Öneri: v1'de yok. **22.12.2026: açılıyor (K-U1).**
- **K-03: Web'in React 19'a yükseltilmesi** (monorepo ön koşulu). Onay.
- **K-04:** Öğrenci ve veli oturumunun hareketsizlik süresi (öneri 30 gün).
- **K-05: Silme kapsamı.**
  - Öğrenci "hesabımı sil" dediğinde ne olur: öğretmen onayı mı, 30 gün sonra otomatik mi?
  - Veli için yalnız veli girişi mi, öğrenci verisi mi silinir?
  - Sahip olmayan öğretmenin kendi hesabını silmesi nasıl olur?
- **K-06:** iPad `supportsTablet` (öneri: v1'de false).
- **K-07:** 13 yaş altı öğrenci kabul edilecek mi? Play hedef yaş beyanı buna bağlı.
- **K-08:** NativeWind ve illüstrasyon tarzı (kim çizecek?). **22.12.2026: maskot pozlarını Doğukan çizdirecek (K-U2).**
- **K-09:** Widget ve hızlı eylemler v1'de mi, v1.1'de mi? Öneri: v1.1 (WidgetKit için yerel modül).
- **K-10:** Ürün analitiği v1'de olmasın mı? Öneri: olmasın.
- **K-11:** İngilizce listeleme.
- **K-12:** Sentry (AB bölgesi) mi, yoksa yalnız Expo'nun hata raporları mı?
- **K-13:** Bundle id ve uygulama adı.
- **K-14:** EAS planı (ücretsiz mi, Starter mı).

**Hesaplar ve erişimler**
- **Apple Developer Program:** kişisel ya da kuruluş. Kuruluş için **D-U-N-S** numarası ve şirket unvanı; App Store Connect'te satıcı adı şirket olarak görünür. Kuruluş hesabı önerilir: "classroom tool" konumlandırması ve 3.1.3(c) için daha inandırıcı.
- **Google Play Console:** kuruluş hesabı (D-U-N-S); 12 kişi / 14 gün kuralından muaf olabilir [V-08]. Kimlik doğrulaması.
- **Expo / EAS hesabı** ve organizasyonu; push için `EXPO_ACCESS_TOKEN`.
- **APNs:** EAS kimlik bilgileri otomatik.
- **FCM:** Firebase projesi ve `google-services.json` (yalnız gönderim yapılandırması; Analytics kapalı).
- **Sentry** organizasyonu (AB).
- **Staging için ikinci Supabase projesi.**
- **Google Cloud OAuth:** mevcut istemcide değişiklik yok, yalnız callback'in bilet dalı.
- **Vercel:** Root Directory değişikliği için erişim.
- **Hukukçu:** gizlilik metni mobil, AI ve yurt dışı aktarım bölümleri; App Store / Play satıcı bilgileri.
- **İnceleme için demo çalışma alanı:** süresiz lisans, admin panelinden.

---

## 10. Riskler, açık sorular ve doğrulanacak varsayımlar

**Riskler**
1. **Apple 3.1.1/3.1.3 reddi (yüksek).** Etkisi: IAP entegrasyonu ve fiyatlandırma kararı. Hafifletme: K-01 B planı hazır tutulur, inceleme notu, kuruluş hesabı.
2. **AI özetinin şu an gizlilik metninde beyan edilmemiş olması (yüksek, web için de geçerli).** Mobil beklemeden düzeltilmeli. Öneri: ayrı küçük PR.
3. **Monorepo taşıması web'i bozabilir.** Hafifletme: ayrı PR, Vercel önizleme, 3123 test ve e2e.
4. **React 19 yükseltmesinde bağımlılık uyumsuzluğu** (base-ui, recharts vb.) [V-17].
5. **LGS öğrencilerinin yaşı ve Families sınıflandırması** (K-07).
6. **Tam eşliğin efor riski:** ağır editörler telefonda kullanılabilirlik sorunu çıkarabilir. Hafifletme: F5 sonunda öğretmenlerle kullanılabilirlik testi, gerekirse iPad öncelik.
7. **Push için Free plan sınırları:** pg_cron, pg_net ve Edge Function kotası [V-12].
8. **AASA ve apex yönlendirmesi:** Universal Links sessizce çalışmayabilir [V-03].
9. **Çevrimdışı kuyrukta çift teslim:** idempotent anahtarlar ve sunucu tarafı tekilleştirme şart.

**Doğrulanacak varsayımlar** (uygulamaya başlamadan Expo MCP, Context7 ve resmi dokümanla):
- **V-01:** `log_audit_event`'in authenticated çağrı kapsamı ve yetkisi.
- **V-02:** SecureStore değer boyutu sınırı ve Supabase RN oturum depolama önerisi.
- **V-03:** AASA ve assetlinks gereksinimleri, apex/www yönlendirme etkisi.
- **V-04:** SDK 58'de `ios.privacyManifests` alanları ve RN/Expo paketlerinin required-reason listesi.
- **V-05:** Apple'ın güncel yaş derecelendirme anketi.
- **V-06:** Export compliance cevabı.
- **V-07:** Play hedef API son tarihi.
- **V-08:** Kuruluş hesabında 12/14 kuralının muafiyeti.
- **V-09:** Apple App Privacy'de push token kategorisi.
- **V-10:** Sunucudaki IP→şehir kaydının "Coarse Location" beyanı gerektirip gerektirmediği.
- **V-11:** Zorunlu ekran görüntüsü boyutları.
- **V-12:** Supabase Free'de pg_cron, pg_net ve Edge Function kotaları.
- **V-13:** Hermes `Intl` (tr-TR, timeZone) desteği.
- **V-14:** Supabase Free proje sayısı.
- **V-15:** `expo-screen-capture` iOS davranışı.
- **V-16:** EAS ücretsiz derleme ve update kotası.
- **V-17:** React 19 ile web bağımlılık uyumu.

**Açık sorular:** K-01…K-14.

---

## Doğrulama (bu planın)
- **Dosya:** onaydan sonra `docs/mobile-plan.md` olarak `mobile-plan` dalına yazılır ve tek commit'lenir: `docs(mobile): iOS+Android uçtan uca plan`. Kod değişikliği yok.
- **Envanter tamlığı:** `find app/(dashboard)/{teacher,student,parent} -name page.tsx` listesi ve `'use server'` dosyaları tablodaki satırlarla karşılaştırılır; atlanan rota olmamalı.
- **Kural kaynakları:** Apple kural alıntıları developer.apple.com'dan 30.11.2026 itibarıyla okundu, Play 12/14 kuralı Google Yardım'dan.
