# İZ Mobil — Profesyonel v1.0'a Kalan İşler Planı

> Tarih: 14.12.2026 · Kaynak: `DgknCtn/coaching` son commit (14.12.2026) taraması + `docs/mobile-plan.md`.
> **§0 kodla doğrulandı (14.12.2026):** düzeltilen satırlar "Doğrulama" sütununda.
> Bu dosya `docs/mobile-plan.md`'nin **yerine geçmez**; onu "şu an nerede, bitirmek için ne kaldı" gözüyle tamamlayan bir uygulama listesidir.
> İşaretler: ✅ var · 🟡 kısmen / doğrulanmalı · ❌ yok · **[K]** karar gerekli

---

## 0. Mevcut durum özeti (repo taramasına göre)

| Alan | Durum | Doğrulama (14.12, kod) |
|---|---|---|
| Expo SDK 58, expo-router, typed routes, React Compiler | ✅ | |
| Monorepo + `packages/shared` | ✅ | |
| Üç rol için route grupları | ✅ | Öğretmen **23**, öğrenci **13**, veli 7 ekran (`_layout` hariç; ilk taramada 26/14/7 yazıyordu) |
| Giriş, onboarding, biyometrik kilit, version gate, erişim kapalı ekranı | ✅ | |
| `/api/mobile/*`: auth/login, logout, **pin-reset**, config, ai/summary, calendar, member-logins | ✅ | PIN sıfırlama ucu **var** (`auth/pin-reset`); PIN girişi `auth/login`'de. Öğretmen "Şifremi unuttum" web `/forgot-password`'u uygulama içi tarayıcıda açar; e-postadaki link uygulamaya dönmez → Faz D |
| TanStack Query + kalıcı önbellek | 🟡 | Sorgu kalıcılığı + `onlineManager` (NetInfo) var; **mutasyon kuyruğu yok** (`mutations.retry: 0`, kalıcı mutasyon / idempotency anahtarı yok) |
| Hesap silme ekranları (3 rol) + web `/hesap-silme`, `/destek-mobil` | ✅ | |
| Privacy manifest, izin metinleri TR, exact-alarm engeli | ✅ | Birleşik manifest 14.12 `prebuild` sonrası kontrol edildi: 4 required-reason API birleşik dosyada. `NSPrivacyCollectedDataTypes` tanımlı değil → Faz F |
| İkon / splash / adaptive icon | ✅ | Mağaza görselleri ❌ |
| CI: typecheck, jest, expo-doctor, expo export | ✅ | CI'daki `lint` yalnız web'i kapsıyor; **mobil `expo lint` CI'da yok** ve bugün 16 hata / 2 uyarı veriyor → Faz E |
| Bileşen testleri | 🟡 | **14** dosya, 40 test; kapsam dar |
| Sentry / hata izleme | ❌ → Faz A | Faz A'da kuruldu; DSN gelince etkin (aşağıda) |
| `eas.json`, EAS Build/Update kanalları | ❌ → Faz A | `APP_VARIANT` ile bundle id / ad ayrımı zaten vardı; `eas.json`, `runtimeVersion`, `updates` Faz A'da |
| Push gönderim tarafı | 🟡 | **Kodda VAR:** migration 168 `push_tokens`, 169 tercihler, 170 `notification_outbox` + tetikleyiciler (ödev yayınlandı/değerlendirildi/teslim, destek yanıtı, ödeme bildirimi), 171 `pg_cron`+`pg_net` her dakika `/api/push/dispatch`; gönderici `apps/web/lib/push/dispatch.ts` (tercih, sessiz saat, 100'lük grup, `DeviceNotRegistered` temizliği). **Eksik:** receipts işleme; canlıda 168–171, Vault sırları ve Vercel `PUSH_DISPATCH_SECRET`/`EXPO_ACCESS_TOKEN` doğrulanmadı |
| Universal Links / App Links (AASA, assetlinks) | ❌ | `.well-known`'da yalnız `security.txt` |
| Maestro e2e | ❌ | |
| F5 ağır editörler | ❌ | Rotası yok; `features/coming-soon.tsx` hiçbir rotada kullanılmıyor |
| Mağaza meta verisi, demo hesap, inceleme notu | ❌ | |

---|---|---|
| Expo SDK 58, expo-router, typed routes, React Compiler | ✅ | |
| Monorepo + `packages/shared` | ✅ | |
| Üç rol için route grupları (teacher 26, student 14, parent 7 ekran) | ✅ | |
| Giriş, onboarding, biyometrik kilit, version gate, erişim kapalı ekranı | ✅ | |
| `/api/mobile/*`: auth/login, logout, pin-reset, config, ai/summary, calendar, member-logins | ✅ | `password-reset` ve ayrı `pin` ucu yok → login ucu kapsıyor mu doğrula 🟡 |
| TanStack Query + kalıcı önbellek | 🟡 | Persist var; **çevrimdışı mutasyon kuyruğu** görünmüyor |
| Hesap silme ekranları (3 rol) + web `/hesap-silme`, `/destek-mobil` | ✅ | |
| Privacy manifest, izin metinleri TR, exact-alarm engeli | ✅ | Birleşik manifest prebuild sonrası kontrol edilmedi 🟡 |
| İkon / splash / adaptive icon | ✅ | Mağaza görselleri ❌ |
| CI: typecheck, jest, expo-doctor, expo export | ✅ | `lint` CI'da yok gibi 🟡 |
| Bileşen testleri (15 dosya) | 🟡 | Kapsam dar |
| **Sentry / hata izleme** | ❌ | K-12 bekliyor |
| **`eas.json`, EAS Build/Update kanalları** | ❌ | |
| **Push gönderim tarafı** (Edge Function / cron / tetikleyiciler) | ❌ | İstemci kaydı (`lib/push.ts`) var, sunucu yok |
| **Universal Links / App Links** (AASA, assetlinks) | ❌ | |
| **Maestro e2e** | ❌ | |
| F5 ağır editörler (kitap yapısı, eşleme, müfredat şablonu, hedefler, zaman tüneli, notlar/müdahaleler, dışa aktarma) | ❌/🟡 | Ekran listesinde karşılığı yok |
| Mağaza meta verisi, demo hesap, inceleme notu | ❌ | |

---

## 1. Önce kapatılması gereken kararlar (blokerler)

> **14.12.2026 kararları:** K-12 → Sentry AB (kuruldu) · K-04 → 30 gün hareketsizlik (öğrenci/veli) · K-05 → yazılı politika + 30 gün bekleme · K-07 → hedef yaş 13+, hesabı öğretmen açar · F5 → v1.1. **Bekleyen:** K-13, K-14.
>
> **14.12.2026, yeni plan (`docs/mobile-app-plan.md` §21) kararları:** K-P1 → v1'de uygulamada satış yok (yalnız abonelik durumu) · K-P2/K-P3 → v1.1, hukuk/mali onaydan sonra · K-A1 → §8 tablosu kadar mobil admin · K-A2 → aynı uygulamada gizli `(admin)` grubu · K-04 genişledi → öğrenci/veli 30 gün, **öğretmen 14 gün, admin 12 saat** · K-08 → geçici SF/Material Symbols · K-10 → yalnız sunucu tarafı kimliksiz sayaçlar · K-11 → i18n altyapısı hazır, İngilizce metin v1.1 · K-D1 → Onaylar ve Bugün'de Realtime · K-N1 → mesajlaşma yok · K-S1 → App Preview P11'de · K-S2 → Huawei yok. Fazlar artık `docs/mobile-app-plan.md` §20 (P0–P12) ile izlenir; bu belgedeki A–F eşlemesi: A≈P0, B≈P2–P5, C≈P6, D≈P11 (Universal Links), E≈P10, F≈P11.
>
> **22.12.2026 kararları (`docs/mobil-ux-plan.md` §14):** K-01 A, K-02 ve K-P1 geçersiz → uygulamada kayıt ve satın alma açılıyor, ikisi birlikte yayımlanır (K-U1) · K-08 → maskot pozlarını Doğukan çizdirecek (K-U2) · mağazaya ilk gönderim U1–U6 bitince (K-U6).

| # | Karar | Önerim | Neyi bloklar |
|---|---|---|---|
| K-12 | Sentry (AB) mi, Expo raporları mı? | **Sentry AB** — üretimde körsünüz yoksa | Faz A |
| K-13 | Bundle id / uygulama adı kesin | `com.matematiginmuhendisi.iz` / "İZ" (mağazada "İZ – Koçluk Takibi" gibi aranabilir ad) | EAS, mağaza kayıtları |
| K-14 | EAS planı | Free ile başla; yayın ayında Starter | CI derlemeleri |
| K-04 | Öğrenci/veli oturum süresi | 30 gün hareketsizlik | Auth |
| K-05 | Silme kapsamı | Yazılı politika + 30 gün bekleme | Mağaza |
| K-07 | 13 yaş altı? | LGS öğrencileri nedeniyle **netleştir**; "Families" dışı kalmak için hesapları öğretmen açar | Play hedef yaş, Apple yaş derecesi |
| K-09 / K-10 | Widget, analitik | v1.1 / yok | Kapsam |
| — | F5 tam eşlik mi, v1.1'e mi? | **Ağır editörleri v1.1'e bırak**, v1'de salt okunur + "web'de düzenle" bağlantısı (satış değil, normal web linki) | Takvim (~3–4 hafta kazanç) |
| Hesap | Apple Developer + Play Console **kuruluş** hesabı (D-U-N-S) | Hemen başvur — D-U-N-S 1–2 hafta sürebilir | Faz F |

---

## 2. Faz A — Altyapı ve gözlemlenebilirlik (≈1 hafta)

- [ ] `eas init`, `EXPO_PUBLIC_EAS_PROJECT_ID` ortama.
- [ ] `eas.json`: `development` (dev client, internal), `preview` (internal, staging Supabase), `production` (store, autoIncrement) profilleri; her profilde `APP_VARIANT` ve `channel`.
- [ ] `runtimeVersion: { policy: 'fingerprint' }`, `updates.url`; EAS Update kanalları = profiller.
- [ ] `version` (0.1.0 → 1.0.0) tek kaynaktan (`package.json`; `app.config.ts`'te ayrı `0.1.0` vardı); `buildNumber`/`versionCode` EAS'te `autoIncrement`.
- [ ] Sentry: `@sentry/react-native` + Expo eklentisi, source map yükleme (EAS Build hook + EAS Update sonrası), `sendDefaultPii:false`, `beforeSend` maskeleme, öğrenci oturumunda ek kısıt, release = `version+runtimeVersion`.
- [ ] Global `ErrorBoundary` (expo-router `ErrorBoundary` export'u) — kullanıcı dostu "Bir şeyler ters gitti / Yeniden dene".
- [ ] Üretimde `console.*` kaldırma (babel `transform-remove-console`).
- [ ] Ortam değişkeni doğrulaması (`lib/env.ts` zod ile; eksikse açılışta net hata). *(Elle doğrulama zaten vardı; zod'a geçer.)*
- [ ] Staging Supabase'e bağlı preview build telefona kurulup üç rolle duman testi.

## 3. Faz B — Eksik özellikler ve eşlik (≈2 hafta; F5 v1.1'e kaldı)

Dört parça; her biri ayrı dal.

### B1 — Kimlik, oturum, "web panelinde" eşliği ✅ (14.12.2026)
- [x] PIN/şifre hız sınırı ve kilit mesajları web ile birebir: mobil ve web girişi aynı `unifiedLogin` + `checkRateLimit('login')` (sözleşme testi `apps/web/tests/mobile-api.test.ts`).
- [x] Çıkış dayanıklı: ağ yokken push anahtarı ya da çıkış kaydı düşse de yerel oturum kapanır; alan tercihi ve hareketsizlik damgası silinir; önbellek `SIGNED_OUT` ile temizlenir (`performSignOut`).
- [x] K-04: öğrenci/veli 30 gün açmazsa oturum kapanır (açılışta ve ön plana dönüşte; `lib/inactivity.ts`).
- [x] F5 → v1.1: Daha › "Web panelinde" (kitap yapısı ve eşleme, müfredat şablonları); öğrenci detayında Hedefler ve Zaman tüneli web'de açılır (`features/web-only.tsx`). Kullanılmayan `coming-soon.tsx` silindi.
- Şifremi unuttum: e-posta linkinin uygulamaya dönmesi Universal Links ister → **Faz D**.

### B2 — Öğretmenin eksik ekranları (F5 dışı)
Envanter (`docs/mobile-plan.md §2.2` ile karşılaştırıldı, 14.12):
- [ ] Öğrenci oluştur / düzenle / arşivle (web `students/actions`)
- [ ] Haftalık akış (`/students/[id]/haftalik-akis`)
- [ ] Dersler ve akademik görevler (`/students/[id]/dersler`)
- [ ] Öğrencinin kitap haritası (`features/book-map-view.tsx` var, rota yok)
- [ ] Öğrencinin Hata Defteri ve Daha › tüm öğrencilerin Hata Defteri
- [ ] Koruma havuzu
- [ ] Müdahaleler ve check-in
- [ ] Liste ekranlarında arama, filtre, `localeCompare(..., 'tr')`, sayfalama (büyük listelerde FlashList)

### B3 — Öğrenci: çevrimdışı ve fotoğraf
- [ ] Çevrimdışı kuyruk: idempotent işlemler (bitirdim/geri al, soru sayısı, check-in) için `useMutation` + kalıcı mutasyonlar + `onlineManager` (NetInfo) + idempotency anahtarı; sunucu tarafı tekilleştirme.
- [ ] Hata Defteri fotoğrafı: sıkıştırma (manipulator), EXIF/konum temizliği, yükleme ilerlemesi, başarısız yüklemeyi yeniden dene, Storage RLS çapraz kiracı testi.

### B4 — Ortak UX kalitesi ve veli
- [ ] Her ekranda: yükleniyor (skeleton), boş durum, hata durumu + yeniden dene, çekip yenile.
- [ ] Optimistic update + hata durumunda geri alma + toast.
- [ ] Klavye kaçınma, form doğrulama mesajları, çift dokunma koruması; haptics yalnız anlamlı yerlerde.
- [ ] Veli: çoklu çocuk seçimi kenar durumları; ödeme bildirimi metinlerinde fiyat/satış dili yok (Apple 3.1.1).

## 4. Faz C — Bildirimler (≈1–1,5 hafta)

- [ ] `push_tokens` (168), tercihler (169), kuyruk + tetikleyiciler (170), `pg_cron` gönderimi (171) **kodda var** → canlıda uygulandığını, Vault sırlarını (`push_dispatch_url`, `push_dispatch_secret`) ve Vercel `PUSH_DISPATCH_SECRET` / `EXPO_ACCESS_TOKEN` değerlerini doğrula; çıkışta token silme.
- [ ] Gönderici **var** (`apps/web/lib/push/dispatch.ts` + `/api/push/dispatch`, `pg_cron`/`pg_net`); Free plan kotalarını ölç (V-12).
- [ ] Olay tetikleyicileri: ödev atandı, onay bekliyor, teslim, ödeme bildirimi, haftalık veli özeti vb. (katalog §6.1).
- [ ] Expo push **receipts** işleme (bugün yalnız ticket'taki `DeviceNotRegistered` temizleniyor).
- [ ] Android bildirim kanalları, sessiz saatler (Europe/Istanbul), tercihler ekranı ile sunucu tercihinin eşleşmesi.
- [ ] Bildirime dokununca doğru ekrana deep link (soğuk başlatma + arka plan + ön plan üç durum).
- [ ] İçerikte reşit olmayanın kişisel verisi yok; kilit ekranında gizli önizleme.
- [ ] FCM projesi + `google-services.json`, APNs anahtarı (EAS credentials).

## 5. Faz D — Deep link / Universal Links (≈2–3 gün)

- [ ] `apps/web/public/.well-known/apple-app-site-association` (yönlendirmesiz, `application/json`) ve `assetlinks.json` (Play App Signing SHA-256).
- [ ] `app.config.ts`: `ios.associatedDomains`, `android.intentFilters` (`autoVerify: true`).
- [ ] apex/www yönlendirmesini kontrol et (AASA yönlendirmede çalışmaz).
- [ ] Parametreleri zod ile doğrula; giriş yapılmamışsa girişten sonra hedefe dön.
- [ ] Linkler: şifre sıfırlama (öğretmen "Şifremi unuttum" e-postası uygulamaya dönsün; B1'den taşındı), davet, bildirim hedefleri, Google Takvim bilet dönüşü.

## 6. Faz E — Kalite, güvenlik, erişilebilirlik, performans (≈1,5–2 hafta)

**Test**
- [ ] Birim: `packages/shared` servisleri, tr sıralama, kuruş, ISO hafta, Hermes `Intl` (V-13).
- [ ] Bileşen: her rolün ana ekranları için en az bir mutlu yol + hata yolu.
- [ ] Sözleşme (web, vitest): tüm `/api/mobile/*` uçları 401/403/hız sınırı.
- [ ] **Maestro** akışları (staging): öğretmen giriş→ödev→onay; öğrenci PIN→bitirdim→Hata Defteri foto; veli PIN→özet→ödeme bildir; hesap silme ×3; deep link; **çapraz kiracı erişimi**.
- [ ] Mobil `expo lint`'in 16 hatasını temizle (5 kaçışsız tırnak, 3 `AndroidImportance` import, 7 React Compiler kuralı, 1 children prop), sonra CI Mobil işine ekle; Maestro'yu EAS Workflows ya da gece job'u olarak çalıştır.
- [ ] Gerçek cihaz matrisi: eski Android (düşük RAM), küçük iPhone (SE), büyük ekran, iPad uyumluluk modu, karanlık mod, büyük yazı tipi.

**Güvenlik**
- [ ] `expo-screen-capture`: PIN ve öğrenci giriş bilgisi ekranları (şu an yalnız giris ve ogrenci-erisim'de var → tamamla), app switcher bulanıklığı.
- [ ] Paket içinde sır taraması (mevcut) + `expo export` çıktısında `service_role`, `SECRET` grep.
- [ ] SecureStore büyük değer çözümü (`large-secure-store.ts`) için test.
- [ ] RLS çapraz kiracı testleri mobil istemci JWT'siyle.

**Erişilebilirlik**
- [ ] Tüm dokunulabilirlerde `accessibilityLabel`/`role`, min 44×44 dokunma alanı.
- [ ] Dinamik yazı boyutu (font scaling) düzen kırmıyor; kontrast AA.
- [ ] VoiceOver/TalkBack ile üç ana akış.

**Performans**
- [ ] Soğuk açılış < 2–3 sn (orta Android); splash'i veri hazır olunca kapat.
- [ ] Liste performansı (FlashList), `expo-image` önbellek, gereksiz yeniden render (React Compiler açık — profil ile doğrula).
- [ ] Paket boyutu raporu (`expo export` + source-map-explorer), kullanılmayan bağımlılıkları çıkar (`react-dom`/`react-native-web` gerekli mi?).

## 7. Faz F — Mağaza hazırlığı (≈1–1,5 hafta, hesap onayları paralel)

**Yasal / içerik**
- [ ] Gizlilik politikası: mobil, push, kamera, AI, yurt dışı aktarım bölümleri canlıda; KVKK aydınlatma metni.
- [ ] Kullanım koşulları, destek URL'si, hesap silme URL'si (web) çalışıyor.
- [ ] Uygulama içinde fiyat/satın al/web'e yönlendirme dili yok (3.1.1, K-01 A). *(22.12.2026: U6'ya kadar geçerli, sonra daralır; `docs/mobil-ux-plan.md` §9.4)*

**Apple (App Store Connect)**
- [ ] App kaydı, App Privacy formu (§4.3 ile birebir), yaş derecesi anketi, export compliance.
- [ ] Ekran görüntüleri: 6.9" ve 6.5" iPhone (+ iPad gerekiyorsa) — demo veriyle, TR (+ K-11 EN).
- [ ] Açıklama, anahtar kelimeler, alt başlık, kategori (Eğitim), destek/pazarlama URL.
- [ ] İnceleme notu: rol sekmeleri, PIN açıklaması, demo öğretmen/öğrenci/veli hesapları (süresiz lisans), K-01 gerekçesi (3.1.3(c)) *(22.12.2026: K-U1 sonrası yeniden yazılacak)*.
- [ ] Birleşik Privacy Manifest kontrolü (prebuild sonrası).

**Google Play**
- [ ] Data Safety formu, içerik derecelendirmesi, hedef kitle ve içerik (K-07), reklam yok beyanı, hesap silme beyanı + URL.
- [ ] Store listing: kısa/uzun açıklama, 512 ikon, 1024×500 feature graphic, telefon ekran görüntüleri.
- [ ] Play App Signing, `assetlinks.json` SHA-256 güncelle.
- [ ] Hedef API seviyesi güncel (V-07).

## 8. Faz G — Yayın ve operasyon (≥2–3 hafta takvim)

- [ ] iOS: TestFlight dahili → harici beta (5–10 gerçek koç/öğrenci/veli) → inceleme → 7 günlük aşamalı yayın.
- [ ] Android: dahili → kapalı test (kişisel hesapsa **12 kişi / 14 gün kesintisiz**) → üretim %10→%50→%100.
- [ ] Beta geri bildirim kanalı (form / WhatsApp grubu) ve hata triyajı.
- [ ] Runbook (`docs/production-readiness/` altına `mobil-yayin.md`):
  - mağaza sürümü vs OTA kuralı (OTA yalnız JS düzeltmesi),
  - `eas update --rollout-percentage`, `eas update:rollback`,
  - `minVersion` ile zorunlu güncelleme, `maintenance` modu,
  - Sentry alarm eşikleri (crash-free < %99,5),
  - sertifika/anahtar yenileme takvimi (APNs, Play upload key).
- [ ] Mağaza puan isteği (`expo-store-review`) — v1.0.1'de, olumlu bir akıştan sonra.

---

## 9. Yayın öncesi son kontrol listesi (go / no-go)

- [ ] Üç rol demo hesabıyla temiz kurulumda baştan sona çalışıyor
- [ ] Çevrimdışı → çevrimiçi geçişte veri kaybı / çift kayıt yok
- [ ] Push: üç durumda (kapalı/arka plan/ön plan) doğru ekrana gidiyor
- [ ] Hesap silme üç rolde uygulamada ve web'de
- [ ] Gizlilik, Koşullar, Destek bağlantıları açılıyor
- [ ] İzinler kullanım anında, Türkçe metinle isteniyor
- [ ] Sentry'de PII yok (test olayıyla doğrulandı)
- [ ] Crash-free beta oturumları ≥ %99
- [ ] Karanlık mod, büyük yazı, küçük ekran, iPad uyumluluk modu bozuk değil
- [ ] AASA / assetlinks doğrulandı (Apple CDN ve `adb shell pm get-app-links`)
- [ ] App Privacy / Data Safety = gerçek veri akışı
- [ ] Uygulamada satış/fiyat dili yok
- [ ] OTA kanalları ve runtime version doğru
- [ ] İnceleme notu ve demo hesaplar dolu

---

## 10. Önerilen sıra ve kaba takvim (tek geliştirici + Claude Code)

| Hafta | İş |
|---|---|
| 1 | Kararlar (§1), D-U-N-S/hesap başvuruları, Faz A |
| 2–4 | Faz B (F5 v1.1'e bırakılırsa 2 hafta) |
| 4–5 | Faz C + Faz D |
| 5–6 | Faz E |
| 6–7 | Faz F, TestFlight + Play dahili |
| 7–9 | Kapalı test (14 gün), inceleme, aşamalı yayın |

**Claude Code ile çalışma ipucu:** Her faz maddesini ayrı bir dal + PR olarak verin; prompt'a bu dosyadaki ilgili bölümü ve `apps/mobile/AGENTS.md`'yi ekleyin, "bitti" tanımı olarak typecheck + jest + ilgili Maestro akışını şart koşun.
