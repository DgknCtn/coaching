# İZ Mobil — Profesyonel Uygulama Planı (Claude Code için)

> Hazırlanma: 14.12.2026 · Repo: `DgknCtn/coaching` · Hedef: iOS + Android, Expo SDK 58
> **22.12.2026:** Görünüm, akış, onboarding ve satın almada `docs/mobil-ux-plan.md` geçerlidir; güvenlik, gizlilik ve erişilebilirlik kuralları burada kalır.
> **Claude Code'a not:** Bu dosya *ne* yapılacağını ve *kalite çıtasını* tanımlar. Uygulamadan önce `apps/mobile/AGENTS.md`, `docs/mobile-plan.md` (mağaza kuralları, envanter, kararlar) ve `docs/mobile-v1-kalanlar.md` (varsa) okunur. Çelişki olursa: **güvenlik ve mağaza kuralları > bu dosya > eski plan**. Her faz ayrı dal + PR; her PR'da typecheck, lint, jest, expo-doctor, expo export geçer. Belirsiz kararlar **[K]** ile işaretli: kendin karar verme, kullanıcıya sor.

---

## İçindekiler
1. Ürün ilkeleri ve kalite çıtası
2. Tasarım sistemi
3. Navigasyon ve bilgi mimarisi
4. Onboarding ve ilk kullanım
5. Öğretmen deneyimi
6. Öğrenci deneyimi
7. Veli deneyimi
8. Admin paneli (mobil)
9. Ödeme altyapısı
10. Bildirimler ve iletişim
11. Veri, çevrimdışı ve senkronizasyon
12. Güvenlik ve gizlilik
13. Erişilebilirlik, yerelleştirme
14. Performans
15. Gözlemlenebilirlik ve ürün ölçümü
16. Test stratejisi
17. CI/CD, sürüm, OTA
18. Mağaza, hukuk, destek
19. Akla gelmeyenler (kenar durumlar listesi)
20. Fazlar ve "bitti" tanımları
21. Açık kararlar

---

## 1. Ürün ilkeleri ve kalite çıtası

**İlkeler**
1. **Rol başına tek iş:** Öğretmen yönetir, öğrenci yapar, veli izler. Her rolün ana sekmesi o rolün en sık işini 1 dokunuşta açar.
2. **3 dokunuş kuralı:** En sık 10 işlem (ödev ver, onayla, bitirdim, hata fotoğrafı, veli özeti…) açılıştan ≤3 dokunuşta tamamlanır.
3. **Yerel his:** WebView yok. Platform jestleri (iOS geri kaydırma, Android geri tuşu/predictive back), yerel sheet'ler, haptics, sistem paylaşım menüsü.
4. **Hiç ölü ekran yok:** Her ekranda yükleniyor (skeleton) / boş / hata / çevrimdışı durumları tasarlanmış.
5. **Affedici:** Yıkıcı işlemlerde onay ya da 5 sn "Geri al" toast'u; formlar yarıda kalırsa taslak saklanır.
6. **Güven:** Çocuk verisi var; varsayılan gizlilik en sıkı ayar.

**Kalite çıtası (yayın engelleyici ölçütler)**
| Ölçüt | Hedef |
|---|---|
| Crash-free kullanıcı | ≥ %99,5 |
| Soğuk açılış (orta segment Android) | < 2,5 sn ilk anlamlı ekran |
| Ekran geçişi | 60 fps, takılma yok (Perf Monitor) |
| Liste kaydırma (500 öğe) | düşen kare < %1 |
| Etkileşim yanıtı | < 100 ms görsel geri bildirim |
| Erişilebilirlik | Tüm ana akışlar VoiceOver/TalkBack ile tamamlanabilir; kontrast AA |
| Mağaza | İlk gönderimde ret yok hedefi; ön kontrol listesi %100 |

---

## 2. Tasarım sistemi

**Kaynak:** `packages/shared/design-tokens.ts` tek kaynak; web `globals.css` ile aynı marka (sıcak turuncu `primary`, krem `#F6EFE8` arka plan, koyu `#0C0D10`).

**2.1 Token'lar**
- Renk: `primary`, `primaryPressed`, `onPrimary`, `background`, `surface`, `surfaceElevated`, `border`, `muted`, `foreground`, `foregroundMuted`, `success`, `warning`, `danger`, `info` + her birinin `*Subtle` arka planı. Açık ve koyu tema; kontrast testle doğrulanır.
- Tipografi: Inter. Ölçek `caption 12 / footnote 13 / body 16 / callout 15 / title3 20 / title2 22 / title1 28 / display 34`. Rakamlar için `tabular-nums` (finans, sayaçlar).
- Boşluk: 4'lük ızgara (`xs4 s8 m12 l16 xl24 xxl32`). Ekran yatay kenar boşluğu 16 (telefon) / 24 (tablet).
- Radius: 6 / 10 / 14 / 20 (kart 14, sheet 20). Gölge: iOS yumuşak, Android elevation 1–3.
- Hareket: süre 150/220/320 ms; `easing` standart/çıkış; `reduceMotion` açıkken yalnız opaklık.
- Simgeler: iOS'ta SF Symbols (`expo-symbols`), Android'de Material Symbols; ortak `Icon` sarmalayıcı.

**2.2 Bileşen kütüphanesi (`src/ui/`)** — her biri Storybook benzeri bir "Bileşen galerisi" dev ekranında (`/__dev/ui`, yalnız development) görülür.
`Text`, `Button` (primary/secondary/ghost/destructive, loading, icon), `IconButton`, `TextField` (etiket, yardım, hata, sayaç, maske), `PinInput` (6 kutu, otomatik ilerleme, yapıştırma, SMS/OTP autofill), `SearchBar`, `Select`/`Picker` (sheet tabanlı), `DateTimePicker` (TR), `Chip`/`FilterChips`, `SegmentedControl`, `ListRow` (leading/trailing, swipe actions), `Card`, `StatCard`, `ProgressRing`, `ProgressBar`, `Avatar` (baş harfli, renk hash), `Badge`, `Sheet` (bottom sheet, snap noktaları), `Dialog`, `Toast` (geri al eylemli), `Banner` (çevrimdışı/bakım/erişim), `Skeleton`, `EmptyState` (illüstrasyon + eylem), `ErrorState`, `Tabs`, `Stepper` (çok adımlı formlar), `FAB` (Android) / üst sağ eylem (iOS), `SwipeableRow`, `ImageViewer` (yakınlaştırma), `Chart` (mini çizgi/çubuk; Victory Native/Skia).

**2.3 Görsel dil**
- Kart tabanlı, bol beyaz alan, tek vurgu rengi; durum renkleri yalnız anlam için.
- İllüstrasyonlar: tek renk çizgi stil, marka turuncusu; onboarding, boş durumlar, başarı anları. **[K-08]** Kim çizecek / hazır set mi?
- Mikro etkileşimler: "Bitirdim" onay tikinde küçük yay animasyonu + hafif haptic; haftalık hedef tamamlanınca bir kerelik kutlama (Lottie ≤40 KB, `reduceMotion`'da kapalı).
- Koyu tema eksiksiz; görseller koyu temada ayrı varyant.

**2.4 Tasarım süreci**
1. Önce token + bileşen galerisi (Faz 1), sonra ekranlar.
2. Her ana ekran için Figma ya da en azından ekran görüntüsü tabanlı inceleme: Claude Code ekranı yazdıktan sonra simülatör görüntüsü alınır, aşağıdaki kontrol listesiyle karşılaştırılır.
3. **Ekran kontrol listesi:** başlık hiyerarşisi net mi · birincil eylem başparmak bölgesinde mi · 44pt dokunma · 4 durum (yükleniyor/boş/hata/çevrimdışı) · koyu tema · büyük yazı (%160) · küçük ekran (iPhone SE) · klavye açıkken alan görünür mü · TR karakterler (İ, ı, ş, ğ) kesilmiyor mu.

---

## 3. Navigasyon ve bilgi mimarisi

```
app/
  _layout.tsx                 sağlayıcılar, font, tema, Sentry, version gate, kilit
  (auth)/   giris, pin, sifremi-unuttum, sifre-yenile, davet/[token]
  (onboarding)/  rol, tanitim, izinler, ilk-kurulum
  (teacher)/(tabs)/  bugun | ogrenciler | onaylar | takvim | daha
  (student)/(tabs)/  haftam | odevler | hata-defteri | kitaplarim | profil
  (parent)/(tabs)/   ozet | ilerleme | odemeler | profil
  (admin)/(tabs)/    panel | kullanicilar | talepler | gelir | daha
  modal/    odev-ver, ogrenci-ekle, odeme-bildir, hata-yeni, bildirim-tercihleri …
  erisim, bakim, guncelleme-gerekli, +not-found
```
- Rol yönlendirmesi oturumdaki üyelikten; birden fazla rol/çalışma alanı olan kullanıcı için **hesap/çalışma alanı değiştirici** (profil sekmesinin üstünde, Slack tarzı).
- Sekme çubuğu: iOS'ta yerel tab bar (`expo-router` native tabs varsa), rozetler (onay sayısı, okunmamış bildirim).
- Modal kullanımı: oluştur/düzenle akışları modal sheet; detaylar push.
- Derin bağlantı haritası her rota için belgelenir (`docs/mobile-deeplinks.md`).
- Global arama (öğretmen): üstte arama → öğrenci, ödev, kitap; son aramalar.

---

## 4. Onboarding ve ilk kullanım

**4.1 Açılış akışı (karar ağacı)**
```
Splash → güncelleme kontrolü (config) → oturum var mı?
  evet → biyometrik kilit (açıksa) → rol ana sekmesi
  hayır → ilk açılış mı? → evet: Tanıtım → Giriş   hayır: Giriş
```

**4.2 Tanıtım (pre-login, atlanabilir, en fazla 3 sayfa, ortak)**
- Rol seçimi kartları ("Öğretmenim/Koçum", "Öğrenciyim", "Veliyim") → seçilen role özel 2–3 sayfa (metinler `docs/mobile-plan.md §5.3`).
- Her sayfada gerçek ekrandan alınmış **canlı görünümlü mini mock** (statik illüstrasyon değil) — kullanıcı ne alacağını görür.
- "Atla" her zaman sağ üstte; sayfa noktaları; son sayfada "Giriş yap".
- Alt not: "Hesabınızı öğretmeniniz ya da kurumunuz oluşturur."

**4.3 Giriş**
- Öğretmen/admin: e-posta + şifre, "Şifremi unuttum", şifre yöneticisi desteği (`textContentType`, `autoComplete`), göster/gizle.
- Öğrenci/veli: kullanıcı adı + `PinInput`; kalan deneme ve kilit süresi net mesajla.
- Hatalar insan dilinde: "Kullanıcı adı ya da PIN yanlış. 2 deneme hakkınız kaldı."
- Ağ yoksa giriş düğmesi devre dışı + açıklama.
- 2FA (MFA) açık öğretmen/admin için TOTP adımı (web'de `iki-asamali` var → eşlik).

**4.4 Girişten sonra (bir kez, rol bazlı)**
1. **Hoş geldin kartı** — adıyla.
2. **İzinler** — yalnız bildirim ön izni (rol bazlı faydalar listesi). Kamera/galeri ilk kullanımda.
3. **Biyometrik kilit önerisi** — "Face ID ile hızlı aç" (öğretmen ve veli için; öğrenci için isteğe bağlı).
4. **Öğretmen ilk kurulum kontrol listesi** (Bugün ekranında kapatılabilir kart, ilerleme çubuklu):
   ☐ İlk öğrenciyi ekle ☐ Öğrenciye giriş bilgisi gönder ☐ İlk kitabı ekle ☐ İlk ödevi ver ☐ Takvimi bağla ☐ Veli davet et
5. **Öğrenci ilk kullanım:** Haftam'da 3 adımlı ipucu baloncukları (coach marks): "Kaydırarak bitir", "+ ile kendi kalemin", "Fotoğrafla Hata Defteri'ne ekle". Bir kez gösterilir, profilde "İpuçlarını tekrar göster".
6. **Veli ilk kullanım:** birden çok çocuk varsa seçici tanıtımı.

**4.5 Boş durumlar** — her ana liste için metin + eylem (ör. Öğrenciler boş: "Henüz öğrenciniz yok · Öğrenci ekle").

---

## 5. Öğretmen deneyimi

**5.1 Bugün (ana sekme)**
- Üst: selam + tarih + çalışma alanı seçici; profil avatarı.
- **Bugünkü dersler:** zaman çizelgesi kartları (saat, öğrenci, Meet/konum, "Görüşme notu ekle").
- **Dikkat isteyenler:** kurallı liste — geride kalan (haftalık tamamlanma < %50), 3+ gündür giriş yok, süresi geçen ödev, düşük check-in; her satır neden işaretlendiğini söyler; kaydırarak "Hatırlat" (push) / "Not ekle".
- **Onay bekleyenler** sayaç kartı → Onaylar.
- **Haftalık özet** mini grafikleri: tamamlanma oranı, aktif öğrenci, teslim sayısı.
- **Hızlı eylemler:** Ödev ver · Öğrenci ekle · Ders ekle.
- Kurulum kontrol listesi (bitene kadar).

**5.2 Öğrenciler**
- Arama (TR duyarlı), filtre çipleri (sınav türü, etiket, durum: aktif/geride/arşiv), sıralama.
- Satır: avatar, ad, sınav türü, haftalık ilerleme halkası, son aktivite; kaydırma: Ödev ver / Mesaj / Arşivle.
- Toplu seçim: etiket ata, toplu ödev ver.
- Öğrenci ekle (modal, adım adım): bilgiler → sınav/hedef → kullanıcı adı + PIN üret → paylaş (sistem paylaşımı / WhatsApp / kopyala; PIN ekranı ekran görüntüsüne kapalı) → veli davet (isteğe bağlı).

**5.3 Öğrenci detayı**
- Başlık kartı: ad, sınav, hedef, etiketler, iletişim (veli telefonu: ara/WhatsApp).
- Segmentler: **Genel** (haftalık akış, trend grafiği, müdahaleler) · **Ödevler** · **Kitaplar** (kitap bazlı ilerleme haritası) · **Hata Defteri** (öğretmen görünümü, konu dağılımı) · **Görüşmeler** · **Notlar** (özel / veliye açık ayrımı net) · **Finans**.
- "…": düzenle, giriş bilgileri (biyometrik onayla göster), PIN sıfırla, veli davet, arşivle, kalıcı sil (yazarak onay).

**5.4 Ödev ver (en kritik akış)**
- Adım adım sheet: öğrenci(ler) → kitap (son kullanılanlar üstte, arama) → bölüm/sayfa (aralık serbest girişi "2-10, 14", görsel sayfa seçici) → teslim tarihi (varsayılan: sonraki ders) → not → önizleme → yayımla.
- Sepet: birden fazla kalem; şablondan doldur ("geçen haftanın devamı" akıllı önerisi: kaldığı sayfadan devam).
- Yayımlarken: haptic + toast "Ödev yayımlandı · Ali bildirim aldı · Geri al".

**5.5 Onaylar**
- Kart yığını: öğrenci, ödev, teslim zamanı, öğrenci notu/fotoğraf.
- Eylemler: Onayla (sağa kaydır), Geri gönder (not zorunlu), Toplu onayla.
- Bildirimden doğrudan açılır; bildirim eylem düğmesi "Onayla" (kilit ekranından, biyometrikle).

**5.6 Takvim**
- Gün / hafta görünümü, dersler, ödev teslimleri; Google Takvim senkron durumu; ders ekle/taşı (sürükle), tekrar eden ders.
- Ders sonrası "Görüşme notu" hatırlatması.

**5.7 Daha menüsü**
Kitaplar (kütüphane, kitap ekle, yapı editörü — telefon için adım adım) · Müfredat ve şablonlar · Finans (öğrenci başı alacak, tahsilat kaydı, hatırlatma, dışa aktarma) · Dönemler · AI haftalık özet (onay akışı, gizlilik bildirimiyle) · Raporlar (öğrenci/veli için PDF rapor üret ve paylaş) · Abonelik (bkz. §9) · Ekip (kurum hesabında öğretmen üyeleri) · Ayarlar (profil, güvenlik/MFA, bildirimler, görünüm, veri dışa aktarma, hesabı sil) · Destek (SSS, talep oluştur, sohbet geçmişi).

---

## 6. Öğrenci deneyimi

Ton: sıcak, motive edici, sade; yaş 13–18 → oyunlaştırma ölçülü.

**6.1 Haftam (ana sekme)**
- Hafta şeridi (Pzt–Paz), bugün vurgulu; gün altında kalemler.
- Kalem: kitap, sayfa aralığı, durum; sola kaydır "Bitirdim", sağa "Başka güne taşı"; uzun bas: soru sayısı gir (doğru/yanlış/boş).
- Günlük ilerleme halkası + haftalık hedef; **seri (streak)** göstergesi (gün atlanınca yumuşak dil, suçlayıcı değil).
- Kişisel kalem ekle (+). Günlük check-in (ruh hali/enerji, 1 dokunuş) — öğretmene özet.
- Çevrimdışı bandı + kuyrukta bekleyen işlem sayısı.

**6.2 Ödevler**
- Sekmeler: Aktif · Teslim edilen · Onaylanan · Geri gönderilen (öğretmen notuyla).
- Teslim akışı: bitirdim → isteğe bağlı not/fotoğraf → gönder.

**6.3 Hata Defteri**
- "Yeni hata" FAB → kamera (kılavuz çerçeve, kırpma, döndürme, netlik uyarısı) veya galeri → konu/ders etiketi (öneri listesi) → yanlış nedeni (bilgi eksiği/dikkat/süre) → kaydet.
- Liste: konu filtreleri, ızgara/listeyi değiştir.
- **Tekrar modu:** aralıklı tekrar (1-3-7-14 gün) kart çevirme; "Bildim / Bilemedim"; tekrar günü bildirimi.
- Fotoğraflar cihazda sıkıştırılır, EXIF silinir, yükleme kuyruğu çevrimdışı çalışır.

**6.4 Kitaplarım** — kitap bazlı ilerleme haritası (bölüm/sayfa ısı haritası), müfredat kazanım ilerlemesi.

**6.5 Profil** — hedef sınav ve geri sayım, istatistikler (haftalık çalışma, çözülen soru), öğretmen bilgisi, bildirim tercihleri, görünüm, biyometrik, ipuçlarını tekrar göster, hesabımı sil, çıkış.

---

## 7. Veli deneyimi

Ton: güven veren, özet, salt okunur.

**7.1 Özet** — çocuk seçici; "Bu hafta" halkası (tamamlanan/verilen); öne çıkanlar (otomatik cümleler: "Ali bu hafta 5 ödevin 4'ünü bitirdi"); öğretmenden veliye açık notlar; yaklaşan dersler ve sınav geri sayımı.
**7.2 İlerleme** — haftalık trend grafiği (son 8 hafta), kitap ilerlemesi, deneme sonuçları (varsa).
**7.3 Ödemeler** — ders ödeme geçmişi, bekleyen tutar, "Ödeme bildir" (dekont fotoğrafı/PDF), ve §9.3'teki çevrimiçi ödeme (karar sonrası).
**7.4 Profil** — çocuklar, bildirim tercihleri (haftalık özet günü/saati), öğretmenle iletişim (WhatsApp/telefon), hesabı sil.
- Veli hiçbir yerde düzenleme kontrolü görmez; reşit olmayan çocuğun özel notları görünmez (RLS ile).

---

## 8. Admin paneli (mobil)

**Kapsam kararı [K-A1]:** Web admin 19 sayfa. Mobilde **tamamını değil, "cepten yönetim" alt kümesini** öneriyorum; ağır işler (blog editörü, müfredat/kütüphane düzenleme, pazarlama, fiyat tablosu düzenleme) web'de kalır, mobilde "Web'de aç" (sistem tarayıcısı).

**Ayrı uygulama mı, aynı uygulama mı? [K-A2]** Öneri: **aynı uygulamada gizli rol grubu `(admin)`**. Admin hesabı yalnız sunucudaki rol ile açılır; mağaza incelemesinde görünmez. Alternatif: ayrı iç dağıtım uygulaması (TestFlight/Play internal) — daha güvenli ama bakım maliyeti.

**Mobil admin ekranları**
| Ekran | İçerik | Web karşılığı |
|---|---|---|
| Panel | MRR, aktif çalışma alanı, yeni kayıt, deneme→ücretli dönüşüm, churn, son 24 saat hatalar; grafikler | `/admin`, `gelir`, `kullanim`, `aktivasyon` |
| Müşteriler / Çalışma alanları | arama, lisans durumu, plan, son aktivite; detay: üyeler, kullanım, lisans uzat/ver (`grant_license`), askıya al | `musteriler`, `calisma-alanlari/[id]` |
| Kullanıcılar | arama, rol, MFA durumu, oturumları sonlandır, şifre sıfırlama e-postası, kilit aç | `kullanicilar` |
| Talepler | destek talepleri, yanıtla, durum değiştir, push ile bildirim | `talepler` |
| Gelir | ödemeler, iadeler, başarısız tahsilat, mutabakat farkları (iyzico + mağaza) | `gelir` |
| Güvenlik | şüpheli giriş, hız sınırı olayları, denetim kaydı (salt okunur) | `guvenlik`, `uyum` |
| Sistem | bakım modu aç/kapa, `minVersion` ayarı, özellik bayrakları, cron durumu | `sistem` |
| Partnerler | partner listesi, hakediş durumu (salt okunur) | `partnerler` |

**Admin güvenliği (zorunlu)**
- Tüm admin işlemleri **yalnız sunucuda** (`/api/mobile/admin/*`), service key istemciye asla girmez; her uç admin rolünü + MFA'yı (AAL2) doğrular.
- Admin oturumunda biyometrik kilit **zorunlu**, oturum süresi kısa (ör. 12 saat), her yıkıcı işlem yeniden biyometrik onay + gerekçe alanı → denetim kaydı.
- Admin ekranları ekran görüntüsüne kapalı; push içerikleri kişisel veri içermez.
- `mobile-no-secrets` testine admin uçları için sözleşme testleri eklenir (rol yoksa 403).

---

## 9. Ödeme altyapısı

> ⚠️ En riskli alan. Apple 3.1.1 / 3.1.3 ve Google Play Ödemeler politikası. Mevcut durum: web'de **iyzico** ile öğretmen aboneliği (`lib/billing/*`, `/api/billing/callback`, mutabakat). Eski karar K-01 = A (uygulamada satış yok). Kullanıcı artık ödemeyi mobilde istiyor → aşağıdaki mimari ve **[K-P1]** kararı gerekli. Claude Code: uygulamadan önce Apple App Review Guidelines ve Play Payments politikasının güncel metnini oku, bulgularını kullanıcıya özetle.

> **22.12.2026 (K-U1):** K-01 A ve K-P1 geçersiz; aşağıdaki Seçenek 2 (IAP) ilk sürüme alındı. Faz U6: `docs/mobil-ux-plan.md` §9.

**9.1 İki ayrı ödeme türü var — kurallar farklı**
| Tür | Örnek | Kural (doğrulanacak) | Yöntem |
|---|---|---|---|
| **A. Dijital erişim** — öğretmenin İZ aboneliği | aylık/yıllık plan, öğrenci limiti | Uygulama içinde satılırsa **IAP zorunlu** (Apple StoreKit, Google Play Billing). TR'de dış ödeme bağlantısı izni yok. Web'den alınan aboneliğe erişim 3.1.3(b) ile mümkün. | **RevenueCat** (StoreKit 2 + Play Billing tek SDK) |
| **B. Gerçek dünya hizmeti** — velinin öğretmene ders ücreti | özel ders, koçluk seansı | Uygulama dışında tüketilen hizmet / kişiden kişiye gerçek zamanlı hizmet → IAP dışı ödeme serbest olabilir (3.1.3(d)/(e), 3.1.5) | **iyzico** (kart, 3DS) — yerel ödeme sayfası/SDK |

**9.2 Öğretmen aboneliği (A) [K-P1]**
- **Seçenek 1 (önerilen v1):** Uygulamada satın alma **yok**; abonelik yalnız web'de; uygulama "Okuyucu/erişim" modunda. En düşük risk ve %0 komisyon. Abonelik ekranında yalnız durum gösterilir, fiyat/link yok.
- **Seçenek 2 (v1.1):** IAP ekle. Fiyatlar mağazada ~%15 (Small Business Program) komisyonla; web fiyatı ile tutarlılık kararı. Ürünler: `iz_pro_monthly`, `iz_pro_yearly` (+ ileride öğrenci kademeleri). Ücretsiz deneme → mağazanın intro offer'ı.
- **Tek yetki kaynağı (her iki seçenekte):** `entitlements` tablosu sunucuda. Kaynaklar: `iyzico` (web), `app_store`, `play_store`, `admin_grant`. Uygulama yalnız sunucudan `GET /api/mobile/entitlement` okur, asla cihazdaki satın alma durumuna güvenmez.
- RevenueCat → **webhook** (`/api/billing/revenuecat`, imza doğrulamalı) → `entitlements` güncelle; Apple/Google sunucu bildirimleri RevenueCat üzerinden.
- Kenar durumlar: aynı kullanıcı web + mağazada çift abonelik (uyarı + iade yönlendirmesi), aile paylaşımı kapalı, iade/iptal/grace period/billing retry, ülke değişikliği, plan yükseltme/düşürme, **"Satın alımları geri yükle"** düğmesi (Apple zorunlu), abonelik yönetimi derin linki (App Store / Play abonelik sayfası), fiyat artışı onayı.
- Uyum: abonelik ekranında süre, fiyat, yenileme koşulu, Gizlilik ve Kullanım Koşulları (EULA) bağlantıları (Apple 3.1.2 zorunlu metinler).

**9.3 Veli → öğretmen ders ödemesi (B) [K-P2]**
- Mevcut: veli "ödeme bildir" (manuel). Hedef: çevrimiçi kartla ödeme.
- **Pazaryeri modeli gerekir:** para öğretmene gider → iyzico **Pazaryeri (alt üye işyeri)** ile öğretmen alt üye olarak kaydolur (KYC: TCKN/VKN, IBAN). Platform komisyonu isteğe bağlı. **Hukuki/mali danışman onayı şart** (ödeme kuruluşu mevzuatı, e-fatura/e-arşiv, mesafeli satış).
- Akış: öğretmen "ödeme talebi" oluşturur (tutar, açıklama, son tarih) → veli push alır → ödeme ekranı (iyzico checkout form / yerel SDK, 3DS) → callback → `payments` + öğrenci finans kaydı otomatik kapanır → makbuz PDF + push.
- Kart verisi **asla** sunucumuza/uygulamaya dokunmaz (iyzico tokenizasyonu), PCI kapsamı iyzico'da.
- Kayıtlı kart, taksit (iyzico destekliyorsa), iade (öğretmen başlatır, admin onaylar), başarısız ödeme yeniden dene, idempotency anahtarı.
- Bu özellik mağaza incelemesinde açıkça anlatılır ("ödemeler uygulama dışında verilen gerçek ders hizmeti içindir").

**9.4 Muhasebe ve mutabakat**
- Mevcut `billing-reconcile` genişletilir: iyzico + RevenueCat günlük mutabakat cron'u, fark raporu admin Gelir ekranına.
- Fatura: web aboneliği için e-arşiv entegrasyonu (mevcut değilse **[K-P3]**); mağaza satışlarında faturayı Apple/Google keser.
- Test: sandbox (iyzico sandbox, StoreKit test, Play license testers), imza doğrulama testleri, webhook tekrar (replay) koruması.

---

## 10. Bildirimler ve iletişim

- **Olay kataloğu** (rol → olay → metin → hedef ekran → varsayılan açık/kapalı): yeni ödev, ödev onaylandı/geri gönderildi, teslim geldi (öğretmen), ders hatırlatma (1 saat önce), tekrar günü, haftalık veli özeti, ödeme talebi/alındı, abonelik bitiyor, destek yanıtı, admin uyarıları.
- Gönderim: Supabase Edge Function + Expo Push API, olay tablosu + `pg_cron` kuyruk işleyici; receipts işleme; toplu (batch) gönderim; tekilleştirme.
- Sessiz saatler (varsayılan 22:00–08:00, öğrenci için ayarlanabilir), hız sınırı (kişi başı günlük üst sınır), gruplama (iOS thread-id, Android group).
- Bildirim eylemleri: Onayla, Bitirdim, Görüntüle.
- **Uygulama içi bildirim merkezi** (okundu/okunmadı, tümünü okundu yap) — push kapalıysa da çalışır.
- Rozet sayısı (iOS badge) sunucudan senkron.
- Uygulama içi mesajlaşma **[K-N1]**: öğretmen ↔ öğrenci/veli mesajı v1'de yok (WhatsApp yönlendirmesi); v1.1'de moderasyonlu mesajlaşma değerlendirilir (çocuk güvenliği yükümlülükleri nedeniyle dikkat).
- E-posta: haftalık özet alternatifi (push kapalı veliler için).

---

## 11. Veri, çevrimdışı ve senkronizasyon

- TanStack Query: ekran bazlı `staleTime`, odak/yeniden bağlanmada tazeleme, sorgu anahtarları `[userId, workspaceId, ...]`.
- Kalıcı önbellek: MMKV (AsyncStorage yerine; hızlı), şifreli (anahtar SecureStore'da). Finans ve özel notlar kalıcılaştırılmaz.
- **Çevrimdışı yazma kuyruğu:** idempotent öğrenci işlemleri (bitirdim/geri al, soru sayısı, check-in, hata fotoğrafı yükleme) — kalıcı mutasyon kuyruğu, `client_mutation_id`, sunucu tekilleştirme, sıra garantisi, başarısızlıkta kullanıcıya görünür durum.
- Çakışma: sunucu kazanır, `updated_at` kontrolü, kullanıcıya açıklama.
- Realtime **[K-D1]**: Onaylar ve Bugün için Supabase Realtime (öğretmen ekranı canlı güncellenir) — bağlantı/pil maliyeti ölçülerek.
- Çıkışta: önbellek, kuyruk (kullanıcıya uyarıyla), SecureStore, push token temizliği.
- Uygulama arka plandan dönünce oturum ve veri tazeleme; saat dilimi her zaman Europe/Istanbul.

---

## 12. Güvenlik ve gizlilik

- Sır yok kuralı (mevcut test) + paket taraması.
- Oturum: SecureStore, refresh rotasyonu, hareketsizlik süresi rol bazlı **[K-04]**, uzaktan oturum sonlandırma (admin/kullanıcı "tüm cihazlardan çık").
- Biyometrik kilit: arka planda X dk sonra; app switcher'da bulanık ekran.
- Ekran görüntüsü kapalı ekranlar: PIN, giriş bilgisi, admin, ödeme.
- Deep link ve bildirim yükleri zod ile doğrulanır.
- RLS çapraz kiracı testleri (mobil JWT ile).
- KVKK: aydınlatma metni, açık rıza gereken işlemler (AI özeti), veri dışa aktarma ve silme (30 gün).
- Çocuk verisi: 13 yaş altı politikası **[K-07]**, veli onayı akışı gerekiyorsa.
- Bağımlılık güvenliği: Dependabot (mevcut), `npm audit` CI'da, lisans kontrolü.
- Jailbreak/root tespiti yok (gerekçe belgeli); sertifika sabitleme yok.

---

## 13. Erişilebilirlik ve yerelleştirme

- Tüm etkileşimli öğelerde `accessibilityRole/Label/Hint`, durum bildirimleri (`accessibilityLiveRegion`/announce).
- Dynamic Type %200'e kadar düzen kırılmaz (gerekirse dikey yığına geçiş).
- Renk tek başına bilgi taşımaz (ikon + metin).
- Odak sırası, VoiceOver rotor başlıkları, Android TalkBack.
- Dil: TR birincil; tüm metinler `i18n` katmanında (`src/i18n/tr.ts`), İngilizce altyapısı hazır **[K-11]**.
- Tarih/sayı/para `Intl` tr-TR; çoğul kuralları; "İ/ı" büyük-küçük dönüşümleri `toLocaleUpperCase('tr')`.
- Metin tonu rehberi (`docs/mobile-copy.md`): siz/sen kararı rol bazlı (öğretmen/veli: siz; öğrenci: sen).

---

## 14. Performans

- Hermes, React Compiler açık; FlashList tüm uzun listelerde; `expo-image` önbellek + bulanık placeholder.
- Soğuk açılış: splash veriler hazır olana kadar; kritik olmayan modüller tembel yükleme.
- Sorgular: sayfalama, seçici `select`, ağır RPC'ler için sunucu tarafı özet uçları.
- Görsel yükleme: sıkıştırma (uzun kenar 1600px, JPEG 0.7), arka planda yükleme.
- Paket boyutu bütçesi (ör. iOS indirme < 40 MB), kullanılmayan bağımlılıkları kaldır.
- Ölçüm: Sentry performance (tracesSampleRate düşük), Flashlight/Android profiler ile kare raporu.

---

## 15. Gözlemlenebilirlik ve ürün ölçümü

- Sentry (AB bölgesi): crash, ANR, performans, release health; PII maskeleme; source map yükleme.
- **Ürün analitiği [K-10]:** Öneri: üçüncü taraf SDK yok; sunucu tarafında kimliksiz olay sayaçları (`app_events`: olay adı, rol, sürüm, platform). Huniler: onboarding tamamlama, ilk ödev, haftalık aktif öğretmen/öğrenci.
- Uygulama içi geri bildirim: "Geri bildirim gönder" (ekran görüntüsü opsiyonel, cihaz bilgisi) → destek talebi.
- Mağaza puanı isteme: olumlu an sonrası (ör. 5. onaylanan ödev), yılda en çok 3 kez.

---

## 16. Test stratejisi

| Katman | Araç | Kapsam |
|---|---|---|
| Birim | jest | shared servisler, tarih/para/TR sıralama, kuyruk mantığı, entitlement çözümleme |
| Bileşen | RNTL | tüm `src/ui` bileşenleri + her rol ana ekranı (4 durum) |
| Sözleşme | vitest (web) | tüm `/api/mobile/*` + admin + billing webhook'ları: 401/403/hız sınırı/imza |
| E2E | Maestro | öğretmen, öğrenci, veli, admin ana akışları; ödeme sandbox; deep link; çevrimdışı senaryo; çapraz kiracı |
| Görsel regresyon | Maestro ekran görüntüsü karşılaştırma | ana ekranlar açık/koyu |
| Erişilebilirlik | manuel kontrol listesi + otomatik etiket testi | her faz sonunda |
| Cihaz matrisi | gerçek cihaz | iPhone SE, iPhone Pro Max, iPad (uyumluluk), düşük RAM Android, Samsung, Xiaomi (agresif pil yönetimi → push) |
| Beta | TestFlight + Play kapalı test | 10+ öğretmen, 20+ öğrenci, 10+ veli |

---

## 17. CI/CD, sürüm, OTA

- PR: lint, typecheck, jest, expo-doctor, expo export, sır taraması, web sözleşme testleri.
- `eas.json`: development / preview (staging) / production profilleri; EAS Workflows ile master'a merge → preview build + Maestro.
- Sürümleme: SemVer; `autoIncrement` build numarası; CHANGELOG + mağaza "Yenilikler" metni otomatik taslak.
- EAS Update: `fingerprint` runtime; production'a yalnız JS düzeltmesi; aşamalı rollout + rollback runbook.
- Zorunlu güncelleme ve bakım modu (`/api/mobile/config`), özellik bayrakları (sunucudan).
- Ortamlar: dev / staging Supabase / prod; staging'de demo verisi tohumlama scripti.

---

## 18. Mağaza, hukuk, destek

- Apple + Google **kuruluş** geliştirici hesapları (D-U-N-S).
- Listeleme (TR, opsiyonel EN), ekran görüntüleri demo verisiyle, tanıtım videosu (App Preview, 15–30 sn) **[K-S1]**.
- App Privacy / Data Safety formları gerçek veri akışıyla (ödeme ve admin eklenince güncelle!).
- Yaş derecesi, hedef kitle (K-07), export compliance.
- İnceleme notu: roller, PIN, demo hesaplar (öğretmen/öğrenci/veli; admin **verilmez**), ödeme türlerinin açıklaması, IAP sandbox hesabı.
- Hukuk: gizlilik (mobil, push, kamera, AI, ödeme, yurt dışı aktarım), kullanım koşulları/EULA, mesafeli satış ve ön bilgilendirme (web ödemesi için), KVKK aydınlatma, çerez yok beyanı.
- Destek: `/destek-mobil`, uygulama içi SSS (aranabilir), talep oluşturma, yanıt süresi hedefi.

---

## 19. Akla gelmeyenler — kenar durumlar listesi

- Kullanıcı birden fazla çalışma alanında (iki koçla çalışan öğrenci) → değiştirici + ayrı önbellek.
- Aynı cihazı paylaşan kardeşler → hızlı hesap değiştirme, çıkışta veri temizliği.
- Öğretmen öğrenciyi arşivlerken öğrenci uygulamada → "Erişimin kapandı" nazik ekranı.
- Lisans bitti → sahip / üye / öğrenci / veli için farklı metinler, veriler korunuyor mesajı.
- Saat/tarih: cihaz saati yanlış, yaz saati yok (TR), hafta başlangıcı Pazartesi.
- Düşük depolama → fotoğraf yükleme hatası mesajı.
- Kamera izni reddedildi → Ayarlar'a yönlendiren açıklama ekranı.
- Push izni reddedildi → uygulama içi merkez + profilde "Bildirimleri aç" kartı.
- Android pil optimizasyonu (Xiaomi/Huawei) → push gecikmesi için yardım sayfası.
- Huawei (GMS yok) cihazlar **[K-S2]**: push yok → uygulama içi merkez yeterli mi?
- Uzun adlar, emoji, RTL karakterli isimler kesilmesi.
- Çok büyük veri: 200+ öğrencili kurum hesabı performansı.
- Çevrimdışıyken çıkış yapma girişimi (kuyruk kaybı uyarısı).
- Uygulama güncellemesi sırasında bekleyen kuyruk (migrasyon).
- Ödeme sırasında uygulama kapanırsa → callback ile durum kurtarma, "Ödemeniz işleniyor" ekranı.
- Çift dokunma ile çift ödev/çift ödeme → idempotency.
- Tablet yatay mod (v1'de dikey kilit, iPad uyumluluk).
- Erişilebilirlik: "Hareketi azalt", "Kalın metin", "Daha fazla kontrast".
- Yasal: veli onayı olmadan 13 altı öğrenci verisi.
- Destek: kullanıcı PIN'ini unuttu ve öğretmene ulaşamıyor → akış.
- Hesap silme talebi bekleyen kullanıcı tekrar giriş yaparsa → iptal seçeneği.
- Uygulama mağazadan kaldırılıp yeniden yüklenirse → SecureStore (iOS Keychain kalır!) temizliği ilk açılışta.

---

## 20. Fazlar ve "bitti" tanımları

| Faz | İçerik | Bitti tanımı |
|---|---|---|
| **P0** Temel | eas.json, Sentry, ErrorBoundary, env doğrulama, i18n iskeleti, MMKV | Preview build telefonda; test hatası Sentry'de PII'siz |
| **P1** Tasarım sistemi | token'lar, §2.2 bileşenleri, galeri ekranı, koyu tema, ikon seti | Galeri açık/koyu/büyük yazıda kusursuz; bileşen testleri |
| **P2** Onboarding + kimlik | §4 tamamı, MFA, şifre sıfırlama, hesap değiştirici, coach marks | 3 rol Maestro: ilk açılış → giriş → ana sekme |
| **P3** Öğretmen | §5 (editörler hariç) | En sık 10 işlem ≤3 dokunuş; Maestro öğretmen akışı |
| **P4** Öğrenci | §6 + çevrimdışı kuyruk | Uçak modunda bitirdim + hata fotoğrafı → çevrimiçinde senkron, tekrarsız |
| **P5** Veli | §7 | Maestro veli akışı; RLS testi (özel notlar görünmez) |
| **P6** Bildirimler | §10 | Katalogdaki tüm olaylar staging'de 3 durumda doğru ekrana |
| **P7** Ödeme | §9 (K-P1/K-P2 kararına göre) | Sandbox'ta satın al/yenile/iptal/iade/geri yükle; mutabakat raporu sıfır fark |
| **P8** Admin | §8 | Admin uçları sözleşme testleri; MFA+biyometrik zorunlu; denetim kaydı |
| **P9** Öğretmen genişletilmiş | kitap/müfredat editörleri, raporlar PDF, AI özet | Web ile eşlik tablosu tamam (ya da v1.1'e açıkça ertelenmiş) |
| **P10** Cila | §13–14, mikro etkileşimler, boş durum illüstrasyonları, metin tonu | Kalite çıtası tablosu (§1) tamamen yeşil |
| **P11** Mağaza + beta | §18, Universal Links, demo alanı, ekran görüntüleri | Ön kontrol listesi %100; beta crash-free ≥%99 |
| **P12** Yayın | aşamalı yayın, runbook | Mağazalarda; izleme panosu |

Önerilen sıra: P0 → P1 → P2 → P3/P4/P5 (paralel olabilir) → P6 → P10 → P11 → P12; **P7 ve P8 kararlar netleşince**, mağaza sürümünü bekletmeyecekse v1.1'e.

> **22.12.2026 (K-U6):** Mağazaya ilk gönderim yenilemeyi bekler. P7'nin öğretmen aboneliği kısmı U6'dır; P11 ve P12, `docs/mobil-ux-plan.md` §11'deki U1–U6 bitince başlar.

---

## 21. Açık kararlar (kullanıcı verecek)

> **14.12.2026:** aşağıdaki kararların hepsi önerilen seçenekle verildi (K-04: öğrenci/veli 30 gün, öğretmen 14 gün, admin 12 saat). Ayrıntı: `docs/mobile-v1-kalanlar.md` §1.
>
> **22.12.2026:** K-P1 geçersiz: uygulamada kayıt ve satın alma açılıyor (K-U1). K-08 → maskot pozlarını Doğukan çizdirecek (K-U2). Ayrıntı: `docs/mobil-ux-plan.md` §14.

| # | Soru | Öneri |
|---|---|---|
| K-P1 | Öğretmen aboneliği uygulamada satılsın mı (IAP)? | v1: hayır (yalnız web), v1.1: RevenueCat ile IAP |
| K-P2 | Veli → öğretmen kartla ödeme (iyzico pazaryeri)? | Evet ama hukuki/mali onaydan sonra; v1.1 |
| K-P3 | Web abonelikleri için e-arşiv fatura entegrasyonu | Mevcut değilse ekle |
| K-A1 | Mobil admin kapsamı | §8 tablosu kadar |
| K-A2 | Admin aynı uygulamada mı, ayrı iç uygulama mı | Aynı uygulama, gizli rol grubu |
| K-08 | İllüstrasyon/tasarımcı | Tek renk çizgi set; dış tasarımcı ya da lisanslı set |
| K-04 | Oturum süreleri | Öğrenci/veli 30 gün, öğretmen 14 gün, admin 12 saat |
| K-07 | 13 yaş altı | Netleştir; varsa veli onayı akışı |
| K-10 | Analitik | Yalnız sunucu tarafı kimliksiz sayaç |
| K-11 | İngilizce | Altyapı hazır, metin v1.1 |
| K-N1 | Uygulama içi mesajlaşma | v1'de yok |
| K-D1 | Realtime | Onaylar ve Bugün'de evet |
| K-S1 | App Preview videosu | Evet, P11'de |
| K-S2 | Huawei/AppGallery | v1'de yok |

---

### Claude Code'a başlangıç prompt'u (örnek)

```
docs/mobile-app-plan.md, docs/mobile-plan.md ve apps/mobile/AGENTS.md'yi oku.
1) Önce mevcut kodu bu planla karşılaştır: her faz (P0–P12) için "var / kısmen / yok"
   tablosu çıkar ve §21'deki kararlardan hangilerinin seni blokladığını yaz. Kod yazma.
2) Onayımdan sonra yeni dalda yalnız P0'ı uygula. Bitti tanımını karşıla, PR açıklamasında
   değişiklikleri, ekran görüntülerini ve benden gereken hesap/anahtar adımlarını listele.
```
