# "Önce" görüntüleri (U0)

22.12.2026 · `master` 640671d. Öğretmen test çalışma alanındandır, öğrenci ve veli demo hesaplarıdır. Demo hesaplar dışındaki kişi adları gri kutuyla kapatıldı.

- `ios/`: iPhone 18 Pro simülatörü, iOS 27.2
- `android/`: Pixel 9 öykünücüsü, Android 16 (API 36)
- `acik/` açık tema · `koyu/` koyu tema · `buyuk/` %200 yazı (iOS'ta en yakın sistem boyu: `accessibility-large`)

## Eksikler

- **Referans dosyaları:** `docs/tasarim/iz-mobil-referans-ekranlar.png`, `.html` ve `docs/tasarim/maskot-brief.md` henüz gelmedi (3 maskot pozu geldi: `docs/tasarim/*.webp`).
- Android'de hata defteri fotoğrafı açık ve %200 setinde yüklenirken çekildi (boş alan görünüyor).

## Yeniden çekerken

- Giriş ekranlarında ekran görüntüsü koruması var. iOS'ta Maestro siyah kare verir, `xcrun simctl io <cihaz> screenshot` çalışır; Android'de `adb exec-out screencap` ve Maestro siyah kare verir, yerleşim `adb shell uiautomator dump` ile okunur.
- `simctl` bulunamazsa: `export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer`
- Maestro JDK ister: `export JAVA_HOME=/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home`
- Yazı boyu: iOS `xcrun simctl ui <cihaz> content_size accessibility-large`, Android `adb shell settings put system font_scale 2.0`
