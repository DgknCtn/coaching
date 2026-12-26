# İZ Mobil: UI/UX Yenileme Planı

> 22.12.2026 · Kod tabanı: `master`, 17.12.2026 · Uygulayıcı: Claude Code
> Repoda yeri: `docs/mobil-ux-plan.md`
> Görsel referans: `docs/tasarim/iz-mobil-referans-ekranlar.png` ve `.html` (8 ekran) · **[D] iki dosya da henüz repoda yok**
> **[D]** = 22.12.2026 doğrulamasında düzeltildi ya da eklendi

**Belge önceliği.** Güvenlik, gizlilik ve erişilebilirlik kuralları `docs/mobile-app-plan.md` ve `docs/mobile-plan.md`'de geçerliliğini korur. Görünüm, akış, onboarding ve satın alma konusunda **bu dosya geçerlidir**.

**Kapsam.** İşlev büyük ölçüde tamam. Bu plan yeni modül yığmaz; var olan işlevi heyecan veren, akan ve satın almaya götüren bir ürüne çevirir.

---

## 1. Teşhis: uygulama neden sade görünüyor?

Kod incelemesiyle bulundu. **[D]** 22.12.2026'da kodda, iPhone 18 Pro simülatöründe ve Pixel 9 öykünücüsünde doğrulandı; görüntüler `docs/tasarim/once/`'de. 3. bulgu U1'de giderildi.

| # | Bulgu | Kanıt | Etkisi |
|---|---|---|---|
| 1 | **Zengin bileşenler yazılmış ama ekranlarda kullanılmıyor** | `progress` yalnız kurulum kartında; `chart`, `avatar`, `fab`, `swipeable-row`, `stepper`, `segmented-control`, `badge`, `dialog` hiçbir ürün ekranında yok (yalnız `dev-ui`). **[D]** `fab` `dev-ui`'de bile yok; `sheet` yalnız `select` içinde, `stat-card` yalnız yönetim ekranlarında | Ekranlar kenarlıklı kutu ve metinden oluşuyor |
| 2 | **Marka uygulama içi ekranlarda yok [D]** | Palamut tutan sincap uygulama simgesinde ve açılış ekranında var, içeride hiçbir ekranda yok. Karşılama ve girişte düz "İZ" yazısı, tanıtımda yalnız sistem ikonları var | Simgedeki karakter içeride kayboluyor |
| 3 | **Ayrıntı ekranları gizli sekme** | `(teacher)/_layout.tsx` içinde 20, öğrencide 8 `hidden: true` sekme (**[D]** velide 3, yönetimde 6); geri dönüş elle yazılmış "‹ Geri" metni. **[D]** Simülatörde soldan kaydırma denendi, sayfa kapanmıyor | İleri/geri animasyonu ve iOS kenardan geri kaydırma yok; uygulama web gibi hissettiriyor |
| 4 | **Her şey aynı ağırlıkta** | `haftam.tsx` tek kaydırmada özet, gün şeridi, kart, not alanı, kişisel madde ve çalışma ekleme formunu gösteriyor. **[D]** Sürekli açık dört metin kutusu var: tek çalışmalık her kartta not, gün notu, kişisel madde, çalışma ekle. Kartlar zaten yalnız seçili günün; "Planlanmamışlar" ise hep altta açık | Öğrenci "şimdi ne yapacağım?" sorusuna bakar bakmaz cevap alamıyor |
| 5 | **Öğrenci sayfası düğme yığını** | `ogrenci.tsx`: 4 düğme, 4 çip, ardından 5 düğme daha | Öğretmenin en sık açtığı ekran menü gibi |
| 6 | **Başarı anı yok** | Bitirme: dolan onay kutusu, üstü çizili yazı, hafif titreşim. **[D]** Seri günü (`streakDays`) Haftam verisiyle zaten geliyor ama mobilde hiç gösterilmiyor (web gösteriyor) | Geri gelme sebebi oluşmuyor |
| 7 | **Tanıtım okutuyor, denetmiyor** | Öğretmene 6, öğrenciye ve veliye (**[D]**) 4 metin slaytı; sonunda giriş duvarı | Mağazadan gelen öğretmen ürünü göremeden çıkıyor |
| 8 | **Satın alma yolu yok** | Uygulamada kayıt yok; `mobile-store-copy.test.ts` satış ifadelerini yasaklıyor | "İndir, dene, satın al" akışı şu an imkânsız |

**Sonuç:** 1–6 tasarım ve düzen işi. 7–8 için eski kararlar (K-01 A, K-02 ve **[D]** aynı konudaki K-P1) değiştirildi (§9, §14).

### 1.1 Doğrulamada çıkan ek bulgular [D]

**Ekranlar**
- **Öğrenciler** sekmesinin bu planda tarifi yok. Başlık, arama ve dört filtre bloğu yüzünden liste ekranın yaklaşık %85'inde başlıyor: ilk bakışta 1 öğrenci, %200 yazıda hiç öğrenci görünmüyor. → U4
- **Bugün**'de hoş geldin, kurulum ve bildirim kartları üst üste; onay bekleyen iş ilk ekranda görünmüyor. → U4
- **Giriş**te klavye açılınca "Giriş yap" düğmesi klavyenin altında kalıyordu. U1'de giderildi: alanlar klavye açılınca yukarı kayıyor.
- **Android'de uzun formlarda** alttaki kutu klavyenin arkasında kalıyor, yazılan görünmüyordu. U1'de giderildi: ekran klavye kadar küçülüyor (`src/ui/screen.tsx`).
- "Bildirimleri ayarla" düğmesi öğrencide normal yazıda iki satıra, %200 yazıda kelimenin ortasından bölünüyor. → U2
- **Soru Takibim**de Doğru, Yanlış ve Boş sayaçlarının + ve − düğmeleri üst üste biniyor (iPhone 18 Pro genişliğinde); yanlış sayaca dokunuluyor. → U3
- Android'de %200 yazıda simgeler (`expo-symbols`) kutusundan taşıp kesiliyor. → U2
- Android'de açma/kapama düğmesinin topuzu camgöbeği, izi turuncu; marka rengine uymuyor. → U2

**Planın kendisi**
- **Kontrast (§4.1, açık tema).** Yeni zeminlerde AA altında kalan çiftler: `canvasWarm` üstünde `success` 4,00 ve `warning` 3,85; `brandSurface` üstünde `primary` 4,21; `canvasWarm` üstünde `brand` çizgisi 2,85 (sınır 3). Öneri: bu zeminlerde metin için `successForeground`, `warningForeground` ve `foreground`; çizgi için `#E36126` (3,07). → U2
- **Seri (§8).** `studyStreak()` "iş verilmeyen gün bozmaz" ve "haftada 1 gün korunur" kurallarını içermiyor ve web'le ortak. Veri yalnız son 60 günü okuyor; 100 gün, "en uzun iz" ve toplam palamut için ayrı sorgu gerekir. → U3
- **Gezinme (§10).** `expo-router/native-tabs` SDK 58'de kararlı adıyla var. Android'de en çok 5 sekme; FlatList'te başa kaydırma desteklenmiyor, FlashList ekranları denenmeli. Yönetim ekranları da aynı `RoleTabs`'ı kullanıyordu, U1'e dahil edildi.
- **Sekme adı kuralı (§10).** "Hata Defteri" ve "Kullanıcılar" 12 karakter; 10 sınırını aşıyordu; U1'de "Hatalar" (K-U7) ve "Kişiler" oldu. Sayfa başlıkları aynı.
- **Android.** Geliştirme bilgisayarına Android SDK ve Pixel 9 öykünücüsü (Android 16) kuruldu (22.12.2026).

---

## 2. Pazar araştırması

Mağaza sayfaları, karşılaştırma yazıları ve yayımlanmış ürün verileri okundu; uygulamalar cihazda denenmedi.

### 2.1 Türkiye'deki rakipler

| Uygulama | Güçlü yanı | İZ için sonuç |
|---|---|---|
| **Qoçum** | Koç, öğrenci, veli ve kurum bir arada; kronometre, yanlış defteri, yapay zekâ asistanı; öğrenciye kartsız 14 gün deneme | En yakın rakip. Farkımız: kitap ve sayfa düzeyinde takip |
| **KoçlaKolay** | Davet koduyla katılım, her pazartesi otomatik veli raporu | Veli raporu satış aracıdır, güzelleştirilmeli |
| **KoçPlus** | Düşen ders için koça uyarı, canlı veli bağlantısı; koça 14 gün deneme | "Dikkat isteyenler" listemiz nedenini söylemeli |
| **Başarı Takip** | Plan, günlük çalışma, deneme sonuçları, yazışma; koça 14 gün deneme | Bizim denememiz 7 gün; ilk değeri daha hızlı göstermeliyiz |
| **Taktik** | Seri, rozet, lig, puan, oyunlar, maskot | Enerjisi iyi. Lig ve puan yarışı bize uymaz (§8) |
| **Tahta, Talebee** | Hazır koç ya da yapay zekâ koçu satıyor | Doğrudan rakip değil; öğretmenin aracı olarak konumlanıyoruz |

Kaynak: https://www.tahtaapp.com/blog/rehberlik/kocluk-uygulamalari (kendisi de rakip olan Tahta'nın yazısı) · https://apps.apple.com/us/app/-/id6755930518

**Boşluk:** Rakiplerin öne çıkardığı şey özellik listesi ve yapay zekâ. Öğretmen, öğrenci ve velinin **aynı haftaya** baktığı, sakin ve sıcak bir ürün hissi öne çıkmıyor. İZ bunu sahiplenmeli.

### 2.2 Dünyadan alınacak dersler

| Kaynak | Bulgu | Uygulaması |
|---|---|---|
| Duolingo onboarding | Önce kısa bir alıştırma, sonra kayıt | §5: önce dokunarak dene, sonra hesap |
| Duolingo seri deneyi | Seriyi günlük hedeften ayırmak 14. gün tutundurmayı %3,3, yeni kullanıcıda seri sahipliğini %19 artırdı | Seri için günde **1** çalışma yeter |
| Duolingo kutlama animasyonu | Seri animasyonu yeni kullanıcının 7. günde kalma olasılığını %1,7 artırdı | §7: gün bitti kutlaması |
| Duolingo widget | Widget kullananlarda tutunma belirgin biçimde yüksek (nedensellik kesin değil) | U7'de ana ekran widget'ı |
| ClassDojo okul uygulaması | Menüye gömülü araçlar öne alındı | Öğretmenin 4 ana işi sekmede, gerisi "Daha"da |
| RevenueCat 2026 | Eğitimde denemelerin %50,3'ü 5–9 gün; yıllık plan ağırlıkta | 7 günlük deneme doğru aralıkta; yıllık plan önde |
| RevenueCat 2026 | 3 günlük denemelerde iptallerin %55'i ilk gün | İlk oturumda gerçek sonuç şart |

Kaynaklar: https://blog.duolingo.com/improving-the-streak · https://blog.duolingo.com/how-duolingo-streak-builds-habit · https://blog.duolingo.com/widget-feature · https://goodux.appcues.com/blog/duolingo-user-onboarding · https://help.classdojo.com/hc/en-us/articles/37495808286093 · https://www.revenuecat.com/state-of-subscription-apps-2026-education · https://revenuecat.com/blog/growth/subscription-app-trends-benchmarks-2026

---

## 3. Tasarım yönü: "Haftanın izi"

Tek fikir: **her çalışma bir iz bırakır.** Ad, maskot ve ürün aynı hikâyede birleşir.

- **İz:** Haftanın 7 gününü bağlayan kıvrımlı yol. Uygulamanın imzası budur. Öğrencide Haftam'ın tepesinde, öğretmende öğrenci sayfasında, velide özet kartında **aynı bileşen** görünür.
- **Palamut:** Biten bir çalışmanın karşılığı. Harcanmaz, satın alınmaz, yarıştırılmaz; yalnızca birikimi gösterir.
- **Sincap:** Boş ekranı, karşılamayı ve başarı anını taşır. Veri yoğun ekranlarda görünmez.

**Role göre doz**

| | Öğrenci | Öğretmen | Veli |
|---|---|---|---|
| His | Sıcak, enerjik | Hızlı, net | Sakin, güven veren |
| Zemin | Krem | Nötr açık | Nötr açık |
| Maskot | Karşılama, kutlama, boş durum | Kurulum, boş durum | Karşılama, boş durum |
| Hitap | sen | siz | siz |
| Kutlama | Günde en çok 1 tam ekran | Küçük animasyon ve titreşim | Yok |

**Yapılmayacaklar:** mor/mavi degrade, cam efektli kartlar, her başlığa emoji, her öğeyi kutuya koymak, büyük harfli küçük üst başlıklar, stok 3B çizimler.

---

## 4. Tasarım sistemi v2

### 4.1 Token değişiklikleri (`packages/shared/src/design-tokens.ts`)

Mevcut renkler ve web eşlik testi korunur. Aşağıdakiler **yalnız mobil** ek token'dır (`mobileColors`), eşlik testini bozmaz.

| Token | Açık | Koyu | Kullanım |
|---|---|---|---|
| `brand` | `#EC6528` | `#F0834E` | İz çizgisi, halka, grafik. **Üstüne ya da zemine metin yazılmaz** |
| `brandSurface` | `#FBDCC9` | `#3A2015` | Vurgulu satır zemini |
| `canvasWarm` | `#F6EFE8` | `#14100D` | Öğrenci ve karşılama zemini |
| `celebrate` | `#B8430F` | `#8A300A` | Kutlama ekranı, odak kartı |
| `trailRest` | `#E2D3C5` | `#3B332C` | İzin gelecek kısmı |

- Düğme ve metinde bugünkü `primary` (`#B8430F`) kalır; beyazla kontrastı yeterli.
- **Ders renkleri:** ders başına sabit renk, 8 tonluk palet. Yalnız 5 pt'lik yan şerit ve grafik için; ders adı her zaman yazılı.
- **Köşe:** kart 20, düğme 16, çip 14, alt sayfa 28. Bugünkü 8–12 değerleri web'de kalır.
- **Gölge:** kartta kenarlık yok, yumuşak iki katmanlı gölge var. Koyu temada gölge yerine bir ton açık yüzey.

### 4.2 Yazı

- **Başlık:** Bricolage Grotesque (650–750). **Metin:** Inter. İkisi de `expo-font` eklentisiyle derlemeye gömülür; Latin Extended (ğ, ş, İ, ı) içerdiği doğrulanır.
- Ölçek: `hero 40/42`, `heading 28/32`, `title 18/24`, `body 16/24`, `small 14/20`, `caption 13/18`, `tab 11`.
- Sayılar `tabular-nums`.
- Bir ekranda en çok 1 `heading` ve 3 yazı boyutu.

### 4.3 Yeni ya da ilk kez ekrana girecek bileşenler

| Bileşen | Not |
|---|---|
| `WeekTrail` | SVG + Reanimated. `days`, `today`, `size: sm\|lg`, `tone`. Ekran okuyucuya tek cümle: "Pazartesi, salı, çarşamba bitti. Bugün perşembe, 3 çalışmanın 1'i tamam" |
| `Mascot` | `pose`: `wave`, `hold`, `cheer`, `sleep`, `search`, `point`. Pozlar gelene kadar `izlogo.png` |
| `WorkCard` v2 | Ders şeridi, ders, kitap, sayfa, 34 pt daire onay (dokunma alanı 48) |
| `FocusCard` | Dolu renkli tek ana iş kartı; ekranda en çok 1 |
| `SwipeDeck` | Onay kartı destesi |
| `Celebration` | Tam ekran başarı anı |
| `CoachBubble` | Maskot ve konuşma balonu |
| Var olanlar | `ProgressRing`, `BarChart`, `Sparkline`, `Avatar`, `SwipeableRow`, `Badge`, `Fab`, `Stepper`, `SegmentedControl` gerçek ekranlara yerleştirilir |

### 4.4 Ekran kuralı

Her ekranda sırayla: **(1)** tek cümlelik durum, **(2)** tek ana iş, **(3)** kalan bilgi. İkincil işlemler "…" menüsüne, giriş formları alt sayfaya (`Sheet`) taşınır. Ekranda sürekli açık metin kutusu bulunmaz.

---

## 5. İlk açılıştan satın almaya akış

```
Karşılama ─┬─ Hesabım var ───────────────► Giriş ► rolün ana ekranı
           └─ Başla ► Rol
                ├─ Öğretmen ► dokunarak dene ► hesap aç ► 3 soru
                │             ► ilk öğrenci ► ilk ödev ► "ilk hafta hazır" ► Bugün
                │             ► … deneme … ► plan ekranı
                ├─ Öğrenci ► örnek haftayı gez ► PIN ile giriş | öğretmenimi davet et
                └─ Veli    ► örnek özeti gör   ► PIN ile giriş | öğretmeni davet et
```

### 5.1 Karşılama (referans 1)
- Sincap aşağıdan girer (400 ms), kuyruğu bir kez sallanır. Başlık: **"Çalışmanın izi kalsın."**
- İki düğme: "Başla", "Hesabım var". Başka hiçbir şey yok.

### 5.2 Dokunarak deneme: 6 slaytın yerine (referans 2)
Örnek veriyle, hesapsız ve ağsız çalışır. Her rolde en çok 3 adım; "Geç" her zaman görünür.

| Rol | Adım 1 | Adım 2 | Adım 3 |
|---|---|---|---|
| Öğretmen | Elif'in teslimini **kaydırıp onaylar** | Kitaptan sayfa aralığı **seçip** ödev verir | Elif'in haftasının dolduğunu görür |
| Öğrenci | Bir çalışmayı **bitirir**, iz uzar | Örnek soruyu Hata Defteri'ne **ekler** | Günü bitirir, kutlamayı görür |
| Veli | Özet cümlesini okur | Haftalık grafiğe dokunur | Örnek bildirimi görür |

- Gerçek bileşenler `src/demo/` altındaki sabit veriyle çizilir. Demo kodu Supabase'e **hiç** erişmez (testle korunur).
- Adım sonunda gerçek titreşim ve animasyon çalışır.

### 5.3 Öğretmen hesabı ve kurulum
1. E-posta ve şifre. Tek ekran, tek düğme. Hesap silme zaten uygulamada var.
2. **3 kısa soru**, her biri tek dokunuş ve atlanabilir. Cevap gerçekten bir şeyi değiştirir:
   - "Kaç öğrenciyle çalışıyorsunuz?" → plan önerisi
   - "Hangi sınavlar?" → kitap ve müfredat önerileri
   - "En çok ne zorluyor?" (takip / veli / ödev / ödeme) → Bugün'de öne çıkan kart
3. **İlk öğrenci:** yalnız ad ve sınav türü. Kullanıcı adı ve PIN kendiliğinden üretilir.
4. **İlk ödev:** kütüphaneden önerilen kitaplar, sayfa aralığı, teslim günü hazır gelir.
5. **"Elif'in ilk haftası hazır"** (referans 3) → "WhatsApp ile gönder". Bu ekran **ilk değer anıdır**; plan ekranı bundan önce gösterilmez.

Hedef: hesap açmadan bu ekrana kadar 3 dakikanın altı. Yarıda kalırsa kaldığı adımdan sürer.

### 5.4 Öğrenci ve veli
- Kendi hesaplarını açmazlar; bu kural korunur. "Öğretmenin henüz İZ kullanmıyorsa" bağlantısı sistem paylaşım menüsünü hazır mesajla açar. Bu aynı zamanda büyüme kanalıdır.
- İlk girişte ad ile karşılama, ardından doğrudan gerçek hafta. Bugünkü üç kart (hoş geldin, ipucu, bildirim) **üst üste gösterilmez**; oturum başına en çok biri.

### 5.5 Bildirim izni
Açılışta değil, faydanın anlaşıldığı anda istenir: öğretmende ilk ödev gönderilince, öğrencide ilk çalışma bitince, velide ilk özetten sonra.

---

## 6. Ekran tarifleri

### 6.1 Öğretmen
**Bugün (referans 4)**
- Tarih, selam, bildirim zili.
- `FocusCard`: onay bekleyen sayı, öğrenci avatarları, "Onayla". Bekleyen yoksa sırayla: yaklaşan ders → geride kalan öğrenci → "Bugün her şey yolunda" (uyuyan sincap).
- **Kim nerede?** Geride kalan üstte; avatar, **neden** ("3 gündür teslim yok"), ilerleme halkası. En çok 5 satır.
- Bugünün dersleri. "Ödev ver" sabit düğmesi; liste sonunda bu düğme kadar boşluk bırakılır.

**Onaylar:** `SwipeDeck`. Sağa onayla, sola geri gönder (hazır notlar + serbest not). Altta görünür düğmeler de var; kaydırma tek yol değildir. 5 sn "Geri al". Bitince "Hepsi tamam". Liste görünümü ve toplu onay korunur.

**Öğrenci sayfası**
- Üstte avatar, ad, sınav ve `WeekTrail`. Tek ana düğme "Ödev ver", yanında WhatsApp.
- `SegmentedControl`: Hafta · Ödevler · Kitaplar · Notlar.
- Düzenle, arşivle, giriş bilgileri, kitap ata, yapay zekâ özeti, web bağlantıları → "…" menüsü.

**Ödev ver:** `Stepper` ile 3 adım: kitap (kapaklı, son kullanılan önce) → sayfa → gün. "Kaldığı yerden devam" önerisi en üstte. Bitince kartın öğrencinin haftasına uçtuğu 400 ms'lik animasyon.

### 6.2 Öğrenci
**Haftam (referans 5)**
- Son teslim, "Haftanın izi" başlığı, palamut sayacı, `WeekTrail lg`. Güne dokununca liste o güne geçer.
- **Yalnız seçili gün.** İlk açık çalışma büyük, diğerleri normal, bitenler altta ve soluk (metin kontrastı AA kalır).
- Karta dokununca ayrıntı alt sayfası: not, gün değiştir, soru sayısı, geri al.
- "Planlanmamış 4 çalışma" tek satır; dokununca güne yerleştirme sayfası.
- Çalışma, kişisel madde ve gün notu tek "+" düğmesinde.
- Tekrar günü gelen hatalar tek satırda.

**Gün bitti (referans 6):** günün son çalışması bitince, günde bir kez. "Devam" ile kapanır, 6 sn sonra kendiliğinden kapanır. Metin yalnız doğru veriyle kurulur.

**Hata Defteri:** fotoğraf ızgarası, ders süzgeci. Tekrar kartı 3B döner; "Bildim" / "Bilemedim" kaydırmayla da çalışır. Oturum sonunda kısa sonuç.

**Ben:** serinin yanında "en uzun iz", toplam palamut, son 8 hafta grafiği, sınava kalan gün (tarih biliniyorsa). Hesap ayarları ayrı sayfada.

### 6.3 Veli
**Özet (referans 7)**
- Tek cümle: "Elif bu hafta 12 çalışmanın 9'unu bitirdi." Altında geçen haftanın **aynı günüyle** kıyas. Türkçe ekler (9'unu, 6'sını) için paylaşılan pakette testli bir yardımcı yazılır.
- `WeekTrail`, 6 haftalık çubuk grafik, yaklaşan ders.
- **Öğretmeninden:** veliye açık not **yeni bir özelliktir**. Bugünkü akademik notlar veliye kapalıdır ve öyle kalır. Ayrı tablo alanı, RLS ve öğretmende "Veliye gönder" adımı gerekir **[K-U5]**; onaylanmazsa bölüm hiç çizilmez.
- Kötü haftada suçlayan dil yok: "Bu hafta 3 çalışma bitti. Öğretmeniyle konuşmak isterseniz buradan yazabilirsiniz."

**Haftalık kart:** paylaşılabilir görsel özet. Çocuğun yalnız ilk adı yer alır; paylaşım velinin elindedir.

### 6.4 Her ekranda dört durum
Yükleniyor (yerleşime uygun iskelet), boş (maskot + tek cümle + tek düğme), hata (yeniden dene), çevrimdışı (ince bant). `queryFallback` korunur, görünümü yenilenir.

---

## 7. Hareket ve dokunuş

| An | Hareket | Titreşim |
|---|---|---|
| Çalışma bitti | Daire dolar (180 ms), palamut sayaca uçar (420 ms), iz uzar | Hafif darbe |
| Gün bitti | Kutlama: zemin yayılır, sincap zıplar, iz çizilir | Başarı |
| Onay kaydırma | Kart parmağı izler, eşikte renklenir | Eşikte seçim |
| Kart → ayrıntı | Yerel ileri geçiş; iOS'ta yakınlaşma denenebilir (alfa API, vazgeçilebilir) | Yok |
| Sekme | Yerel | Seçim |
| Halka, grafik | İlk görünüşte bir kez dolar (500 ms) | Yok |

- Yalnız `transform` ve `opacity`; Reanimated ile UI iş parçacığında. Animasyon veri kaydını bekletmez.
- "Hareketi azalt" açıksa hepsi 150 ms'lik solmaya iner.
- Ses yok.
- Maskot hareketi için Rive ya da Lottie: katmanlı çizim gelince ikisi de denenir, paket boyutu ve SDK uyumuna göre biri seçilir (K-U2).

---

## 8. Geri getiren döngü

**Öğrenci:** bildirim ya da widget → bugünün işi → bitir → iz uzar → öğretmenin onayı → yarın.
**Öğretmen:** teslim bildirimi → kaydırarak onay → kim geride → hatırlat ya da ödev ver.
**Veli:** haftalık özet → tek cümle → grafik → gerekirse öğretmene mesaj.

**Seri kuralları (öğrencilerin çoğu reşit değil)**
- Günde 1 çalışma yeter. Öğretmenin iş vermediği gün seriyi **bozmaz**.
- Haftada 1 kaçan gün kendiliğinden korunur.
- Bozulunca: "Yeni bir iz başlıyor. En uzun izin 12 gün." Kayıp korkusu dili, geri sayım, suçlayan maskot yok.
- Seri satılmaz. Öğrenciler arası sıralama yok.
- Kilometre taşları: 3, 7, 14, 30, 60, 100 gün.

**Bildirim:** var olan altyapı, sessiz saatler ve günlük 12 sınırı korunur. Yeni motivasyon bildirimi günde en çok 1; kullanıcı kapatabilir.

---

## 9. Satın alma

> **Karar verildi (K-U1, 22.12.2026).** Uygulamada kayıt ve satın alma açılıyor; K-01 A (satış yok) ve K-02 (kayıt yok) geçersiz. `docs/mobile-plan.md` ve `docs/mobile-app-plan.md` içindeki ilgili satırlara bu not düşülür.

### 9.1 Mağaza kuralları (22.12.2026'da okundu)

**Apple**
- Uygulamada özellik açan satış uygulama içi satın alma (IAP) ile yapılır (3.1.1).
- ABD dışındaki mağazalarda, özel izin olmadan web ödemesine yönlendiren düğme ve bağlantı yasak (3.1.1(a)).
- Web'den alınan aboneliğe uygulamada erişim, aynı şey IAP olarak da sunuluyorsa serbest (3.1.3(b)).
- Kurum istisnası (3.1.3(c)) tek kullanıcıya satışı kapsamıyor. Bireysel öğretmene satış yaptığımız için eski "satış yok" planı da ret riski taşıyordu; **IAP eklemek bu riski azaltır.**

**Google Play**
- Google, Türkiye'de alternatif ödeme ve web'e yönlendirmeyi **31.12.2026'ya kadar** açacağını duyurdu. Koşullar ve ücretler başlamadan önce Play Console'da yeniden doğrulanır.

Kaynaklar: https://developer.apple.com/app-store/review/guidelines/ · https://blog.google/intl/tr-tr/sirket-haberleri/google-play-is-modeli-ile-ilgili-guncellemeler/

> **Karar (26.12.2026).** SDK: RevenueCat. Web ve mobil aynı üç paketi (5, 10, 20 öğrenci; aylık ve yıllık) aynı fiyata satar; fiyat yalnız yönetim panelinden değişir. Kurulum ve çalışma biçimi: `docs/magaza-satin-alma.md`.

### 9.2 Model
- **iOS:** StoreKit aboneliği. **Android:** ilk sürümde Play Billing; web/iyzico seçeneği sonra değerlendirilir.
- Tek SDK: RevenueCat ya da Expo'nun IAP seçenekleri. Karar U6 başında güncel dokümanla.
- **Yetki tek yerden:** sunucu. Mağaza bildirimi → imza doğrulama → `workspaces` lisans durumu. Cihazdaki sonuca güvenilmez. Web'den (iyzico) lisansı olan öğretmene plan ekranı gösterilmez.
- Web'de lisans dönemlik satılıyor; mağazada otomatik yenilenen abonelik olacak. İade ve yenileme metinleri ayrı yazılır.
- **Deneme:** web ile aynı: 7 gün, 3 öğrenci, kart yok. Sunucu denemesinin Apple incelemesindeki durumu doğrulanır **[V]**; kabul edilmezse mağazanın ücretsiz deneme teklifi kullanılır.

### 9.3 Plan ekranı (referans 8)
**Kime:** yalnız çalışma alanı sahibi öğretmene. Öğrenci ve veli fiyat, plan ya da "öğretmenin ödemedi" benzeri hiçbir şey görmez.

**Ne zaman:**
1. Dördüncü öğrenciyi eklerken
2. Denemenin 5. günü Bugün'de kapatılabilir kart (en az 1 ödev onaylandıysa)
3. Deneme bitince
4. "Daha › Planım" ile istediği an

**İçerik:** öğretmenin kendi sayıları (öğrenci, onaylı çalışma, tamamlanma), yıllık ve aylık plan, mağazadan gelen yerel fiyat, 3 madde, "Geri yükle", yenileme koşulu, Koşullar ve Gizlilik.

**Dürüstlük kuralları:** kapatma düğmesi ilk saniyede görünür. Sahte geri sayım, sahte indirim, sahte yorum yok. Yenilemeden önce hatırlatılır. Deneme bitince veri silinmez.

### 9.4 Testin güncellenmesi
`mobile-store-copy.test.ts` **silinmez, daraltılır**: yasak ifadeler yalnız `src/features/purchase/**` içinde serbest; `(student)`, `(parent)`, `src/demo` ve mağaza metninde yasak sürer. Ek test: öğrenci ve veli rotaları `purchase` modülünü içe aktaramaz.

---

## 10. Gezinme altyapısı (önce bu)

Bugün her rolün bütün ekranları tek `Tabs` içinde. Hedef:

```
(teacher)/_layout.tsx        Stack
(teacher)/(teacher-tabs)/_layout.tsx NativeTabs: bugun, ogrenciler, onaylar, takvim, daha
(teacher)/ogrenci.tsx …      Stack ekranları, yerel başlık ve geri
(teacher)/odev-ver.tsx …     presentation: 'formSheet' ya da 'modal'
```

- Expo SDK 58'de `expo-router/native-tabs` kararlı sürümde: https://docs.expo.dev/router/advanced/native-tabs/
- "‹ Geri" metinleri ve `ResetOnBlur` kaldırılır; yığından çıkan ekran zaten sıfırlanır. PIN'in ekranda kalmadığı yeniden test edilir.
- Yollar değişmez; bildirim ve derin bağlantı testleri aynen geçmelidir.
- Sekme adı en çok 10 karakter; büyük yazı kuralı korunur.

**[D] Uygulandı (22.12.2026).** Ekran listesi tek yerde: `src/features/panel-routes.ts`. Kaydedince kapanan dört form (öğrenci, ders, ödev, hata) iOS'ta alttan açılır, solda "Vazgeç" vardır ve doluyken aşağı çekilerek kapanmaz. Kayıttan sonra açık kalan ekranlar (Kitap ata, Soru Takibim) normal ayrıntıdır. Sekme köküne giden bildirim açık ayrıntıları kapatır, ayrıntıya giden bulunulan yerin üstüne açılır (`src/lib/open-route.ts`). Android'de formlar normal ekrandır, sistem geri oku yeter.

Uygularken çıkan, sonraki fazlarda da uyulacak kurallar:

- Sekme grubunun adı her rolde farklıdır: `(teacher-tabs)`, `(student-tabs)`, `(parent-tabs)`, `(admin-tabs)`. Hepsi `(tabs)` iken yönlendirici, iki rolde de bulunan yolu (`/kitaplar`, `/hesap`) öbür rolün ekranı sanıp açmıyordu; öğretmen Kitaplar'a ve çıkış yapılan Hesap ekranına giremiyordu. `tests/role-paths.test.tsx` korur.
- Uygulama kapalıyken dışarıdan açılan ortak yollar (`/kitaplar`, `/hesap`, `/bildirimler`, `/hesabimi-sil`) panelin ilk sekmesine düşer. Bugün hiçbir bildirim ya da bağlantı bunları kullanmıyor; kullanılacaksa yol rol grubuyla yazılmalı.
- iOS'ta form açıkken dokunulan bildirimin ekranı da alttan açılır ve sistem ona geri düğmesi koymaz; `RoleStack` "Kapat" düğmesi ekler, yarım form altta durur.
- Android'de sekme adı %200 yazıda en çok 1,15 kat büyür; daha büyüğü beş sekmede kesiliyor.
- Android'de ekran klavye kadar küçülür (`ScreenRoot`); yeni ekran bu kökü kullanmalı.

---

## 11. Fazlar

Her faz ayrı dal ve PR. Ortak bitti ölçütü: typecheck, lint, jest, expo-doctor, ilgili Maestro akışı; iOS ve Android'de açık, koyu ve %200 yazı ekran görüntüleri PR'da.

| Faz | İçerik | Boy | Bitti ölçütü |
|---|---|---|---|
| **U0** Ölçüm | Bütün ana ekranların bugünkü görüntüsü `docs/tasarim/once/`; referans dosyaları repoya | S | Önce/sonra kıyası yapılabiliyor |
| **U1** Gezinme | §10 | M | Üç rolde yerel geçiş ve geri kaydırma; bütün derin bağlantılar çalışıyor |
| **U2** Tasarım sistemi | Token, yazı tipi, `WeekTrail`, `Mascot`, `WorkCard`, `FocusCard`, `Celebration` | M | `dev-ui`'de tümü iki temada; kontrast testi yeşil |
| **U3** Öğrenci | Haftam, gün bitti, Hata Defteri, Ben, seri kuralları | L | Yeni kullanıcı ilk çalışmayı 2 dokunuşta bitiriyor; kuyruk ve çevrimdışı testleri yeşil |
| **U4** Öğretmen | Bugün, Onaylar destesi, öğrenci sayfası, Ödev ver | L | 5 teslim 30 saniyenin altında onaylanıyor |
| **U5** Karşılama ve veli | Karşılama, demo, kayıt ve kurulum, veli özeti | L | Hesaptan "ilk hafta hazır"a 3 dakikanın altı |
| **U6** Satın alma | §9 | L | Sandbox'ta al, yenile, iptal, geri yükle, iade; öğrenci ve veli yalıtımı testli |
| **U7** Cila | Widget, haftalık kart, seçenekli uygulama simgesi | M | v1.1'e kalabilir |

**Mağaza sürümü:** İlk gönderim **U1–U6 bitince** yapılır; U7 sonraya kalabilir. Kayıt (U5) ile satın alma (U6) **birlikte** yayımlanır; U6 bitene kadar kayıt özellik bayrağıyla kapalıdır.

---

## 12. Mağaza vitrini

- İlk 3 ekran görüntüsü özellik değil sonuç anlatır: "Kim geride, tek bakışta" · "Bugün ne çalışacağın belli" · "Haftanın özeti velide".
- Çerçevede krem zemin, tek büyük başlık, gerçek arayüz, demo verisi. Fiyat yazılmaz.
- Değerlendirme isteği: öğretmende 10. onaydan, öğrencide 7 günlük izden sonra; işletim sisteminin kendi penceresiyle. Hata sonrası asla.
- Gizlilik beyanı, inceleme notu ve veri güvenliği formu kayıt ve satın alma eklenince güncellenir.

---

## 13. Ölçüm

Üçüncü taraf analitik yok; sunucuda kimliksiz sayaç kullanılır.

| Ölçü | İlk hedef (varsayım, 4 hafta sonra gerçek veriyle düzeltilir) |
|---|---|
| Karşılama → deneme adımlarını bitirme | %60 |
| Yeni öğretmen → ilk ödev, aynı gün | %50 |
| Öğretmen 7. gün geri dönüş | %35 |
| Öğrenci haftada aktif gün | 4+ |
| Deneme → ücretli | Önce ölç, sonra hedef koy |
| Çökmesiz oturum | %99,5 |

**Kullanıcı testi:** U3 ve U4 sonunda 3 öğretmen, 3 öğrenci, 2 veli. Yardım etmeden "bugün ne yapman gerekiyor?" sorulur, takıldıkları yer yazılır.

---

## 14. Kararlar

**Verildi (22.12.2026)**

| # | Karar |
|---|---|
| **K-U1** | Uygulamada kayıt ve satın alma **açılacak**. K-01 A, K-02 ve **[D]** K-P1 geçersiz. iOS'ta IAP, Android'de Play Billing; iyzico koşullar netleşince değerlendirilir |
| **K-U2** | Maskot pozlarını **Doğukan çizdirecek** (`docs/tasarim/maskot-brief.md`). Gelene kadar `izlogo.png`; `Mascot` bileşeni poz eksikse `hold`'a düşer, hiçbir faz çizimi beklemez. Rive/Lottie seçimi katmanlı dosya gelince yapılır. **[D]** 22.12.2026'da 3 poz geldi: `docs/tasarim/cheer.webp`, `hold.webp`, `wave.webp` (1024×1024, saydam zemin, katmansız) |
| **K-U6** | Mağazaya ilk gönderim **yenilemeyi bekler** |
| **K-U7 [D]** | "Hata Defteri" sekmesinin adı **"Hatalar"**; sayfa başlığı "Hata Defterim" kalır |

**Açık**

| # | Soru | Öneri | En geç |
|---|---|---|---|
| **K-U3** | Maskotun adı olsun mu? | Olsun; adı öğrencilerle seçin | U5 |
| **K-U4** | Başlık yazı tipi | Bricolage Grotesque, yalnız mobilde | U2 |
| **K-U5** | Veliye açık öğretmen notu | Evet, akademik notlardan ayrı | U5 |
| **K-U8 [D]** | Yeni seri kuralı web'de de geçerli olsun mu? | Evet; fonksiyon ortak, iki yerde farklı sayı görünmesin | U3 |

---

## 15. Claude Code'a başlangıç prompt'u

```
docs/mobil-ux-plan.md dosyasını ve docs/tasarim/iz-mobil-referans-ekranlar.png görselini incele.
apps/mobile/AGENTS.md kurallarına uy; Expo API'lerini SDK 58 dokümanından doğrula.

Adım 1 (kod yazma):
- §1'deki 8 bulguyu kodda ve simülatörde doğrula, yanlış olanı düzelt.
- §14'te verilen kararları eski plan dosyalarına not olarak işle; açık kararları bana sor.
- U0'ı tamamla: ana ekranların bugünkü görüntülerini docs/tasarim/once/ altına koy.

Adım 2 (onayımdan sonra): yalnız U1'i ayrı dalda uygula.

Her görsel fazda:
- Ekranı yaz, simülatörde görüntüsünü al, referansla yan yana koy.
- Farkları listele ve düzelt; en az iki tur yap.
- "Test geçti" tek başına yeterli değil. Görüntüyü görmeden bitti deme.
- Yeni bileşen yazmadan önce src/ui içinde hazırı var mı bak.
- Referans yön, hiyerarşi ve ton içindir; gerçek veri ve uzun Türkçe metinle de çalışmalı.
```
