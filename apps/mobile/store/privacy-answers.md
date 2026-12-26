# Gizlilik formları — App Store "App Privacy" ve Google Play "Data Safety"

> Kaynak: `app.config.ts` → `privacyManifests` (test: `apps/web/tests/mobile-privacy-manifest.test.ts`)
> ve web gizlilik metni (`/gizlilik`). Uygulama bir veri akışı eklerse bu
> dosya, manifest ve gizlilik metni birlikte güncellenir.

## App Store Connect → App Privacy

**Data Used to Track You:** Yok (No). Reklam, üçüncü taraf izleme, veri satışı yok.

**Data Linked to You** — amaç: yalnız *App Functionality*

| Kategori | Tür | Neden |
|---|---|---|
| Contact Info | Name | Öğretmen, öğrenci, veli adı |
| Contact Info | Email Address | Öğretmen girişi, bildirimler |
| Contact Info | Phone Number | Veli telefonu (öğretmen girer) |
| User Content | Photos or Videos | Hata Defteri soru/çözüm fotoğrafı |
| User Content | Other User Content | Ödevler, çalışma notları, destek mesajları |
| Identifiers | User ID | Hesap kimliği |
| Identifiers | Device ID | Bildirim (push) anahtarı |
| Financial Info | Other Financial Info | Ders ücreti ve tahsilat kayıtları (uygulama bu ödemeleri ALMAZ) |
| Purchases | Purchase History | Paket aboneliği: mağaza işlem kaydı ve çalışma alanı kimliği (RevenueCat) |

**Data Not Linked to You** — amaç: *App Functionality*

| Kategori | Tür | Neden |
|---|---|---|
| Diagnostics | Crash Data | Sentry çökme raporu (kimlik yok, temizlenmiş) |
| Diagnostics | Other Diagnostic Data | Oturum sağlığı (çökmesiz oturum oranı) |
| Usage Data | Product Interaction | Tanıtım denemesi sayacı: başladı, geçti, bitirdi (kimlik yok; amaç *Analytics*) |

Toplanmayanlar: konum, kişiler, tarama/arama geçmişi, sağlık, ödeme kartı,
reklam verisi, hassas bilgi.

## Google Play Console → Data safety

- **Veri toplanıyor mu:** Evet. **Üçüncü tarafla paylaşılıyor mu:** Hayır
  (Supabase, Vercel, Sentry, Expo veri işleyen hizmet sağlayıcı; Play'in
  tanımında "paylaşım" sayılmaz).
- **Aktarımda şifreleme:** Evet (HTTPS/TLS).
- **Silme talebi:** Evet — uygulama içinden (Hesabımı sil) ve
  `https://www.matematiginmuhendisi.com/hesap-silme`.
- **Toplanan türler** (hepsi *App functionality*, zorunlu, kullanıcıya bağlı;
  çökme/tanı hariç): Kişisel bilgi (ad, e-posta, telefon), Fotoğraflar,
  Diğer kullanıcı içeriği, Uygulama içi mesajlar (destek), Finansal bilgi
  (diğer: ders ödemeleri), Kimlikler (kullanıcı kimliği, cihaz/push
  kimliği), Uygulama bilgisi ve performansı (çökme kayıtları, tanı;
  kullanıcıya bağlı değil).
- **Uygulama etkinliği (App interactions):** toplanıyor, kullanıcıya bağlı değil,
  amaç *Analytics* (tanıtım denemesi sayacı).
- **Çocuklar:** Uygulama 13 yaş altını hedeflemez; öğrenci hesabını öğretmen
  veli onayıyla açar (kayıt altına alınır). Play "Hedef kitle" bölümünde
  13–17 ve 18+ seçilir; Aile programına girilmez.
