# Uygulama içi satın alma

Web ve mobil aynı üç paketi satar: 5, 10 ve 20 öğrenci; aylık ve yıllık. Fiyat tek yerdedir (`license_packages`, yönetim paneli › Fiyatlar).

## Nasıl çalışır

1. Uygulama açılışta `/api/mobile/config` okur. Mağaza anahtarı gelmezse "Planım" hiçbir yerde görünmez.
2. Öğretmen "Daha › Planım" ekranında paketi seçer, ödemeyi App Store ya da Google Play alır. Uygulamadaki fiyat mağazadan gelir.
3. Planı telefon değil sunucu açar: `POST /api/mobile/purchase` ve `POST /api/billing/revenuecat` RevenueCat'ten güncel durumu okuyup `apply_store_subscription` ile lisansa işler. Bildirim tekrar gelse ya da kaybolsa sonuç değişmez.
4. RevenueCat'e giden kimlik yalnız çalışma alanının numarasıdır.

Kurallar: planı yalnız alan sahibi görür. Web'den süren planı olana uygulamada satış gösterilmez. Mağazada yenilenen aboneliği olana web'de satış yapılmaz. Öğrenci ve veli fiyat görmez. Test (sandbox) satın alması planı açar, gelir raporuna girmez. Mağaza satışına partner indirimi ve hakedişi uygulanmaz.

## Kurulum (hesap sahibi yapar)

Sıra önemlidir; anahtarlar en son girilir.

1. **Veritabanı:** `supabase/migrations/204_packages_and_store_subscriptions.sql`.
2. **App Store Connect:** Paid Apps sözleşmesi, banka ve vergi bilgisi. Uygulamaya tek abonelik grubu, içinde altı ürün. Sıralama: 20 öğrenci en üst düzey, 5 öğrenci en alt.
3. **Play Console:** ödeme profili. Aynı kimliklerle altı abonelik, her birinde bir otomatik yenilenen temel plan (aylık ya da yıllık).
4. **Ürün kimlikleri (iki mağazada aynı):** `iz_5_aylik`, `iz_5_yillik`, `iz_10_aylik`, `iz_10_yillik`, `iz_20_aylik`, `iz_20_yillik`.
5. **RevenueCat:** proje, iki uygulama (iOS ve Android), altı ürün. Webhook adresi `https://<site>/api/billing/revenuecat`; imzalama açık. "Transfer" davranışı varsayılan kalır.
6. **Vercel ortam değişkenleri:**

| Değişken | Nereden |
|---|---|
| `REVENUECAT_SECRET_KEY` | RevenueCat gizli API anahtarı |
| `REVENUECAT_WEBHOOK_SECRET` | RevenueCat webhook imza sırrı |
| `REVENUECAT_IOS_KEY`, `REVENUECAT_ANDROID_KEY` | RevenueCat herkese açık SDK anahtarları (`appl_`, `goog_`) |
| `APPLE_APP_ID`, `APPLE_ASC_KEY_ID`, `APPLE_ASC_ISSUER_ID`, `APPLE_ASC_PRIVATE_KEY` | App Store Connect API anahtarı (fiyat göndermek için) |
| `GOOGLE_PLAY_CLIENT_EMAIL`, `GOOGLE_PLAY_PRIVATE_KEY` | Play Console'a yetkili hizmet hesabı (fiyat göndermek için) |
| `MOBILE_SIGNUP=1` | Uygulamadan öğretmen kaydını açar; satın almayla birlikte girilir |

İlk iki değişken yoksa SDK anahtarları girilse bile satış açılmaz: ödeme alınıp planın açılmaması ihtimali kalmaz.

## Fiyat değiştirmek

Yönetim paneli › Fiyatlar. Kaydedince fiyat önce tanımlı mağazalara gider, sonra web'de değişir; mağaza reddederse web de değişmez. Yalnız Türkiye fiyatı değişir. Süren aboneler eski fiyatla devam eder. Mağaza anahtarları yokken yalnız web değişir.

## Yayından önce gerçek hesapla denenecekler

- Sandbox'ta satın alma, iptal, yenileme, iade, geri yükleme, paket büyütme.
- Panelden fiyat değiştirip iki mağazada da görmek; Google'daki tutarın KDV dahil olduğunu doğrulamak.
- Webhook'un 200 döndüğü (RevenueCat › Webhooks).

## Teknik not

`react-native-purchases` 11'de sabit: 12. sürüm iOS'ta CocoaPods'u desteklemiyor, uygulamanın öteki yerel parçaları CocoaPods kullanıyor.
