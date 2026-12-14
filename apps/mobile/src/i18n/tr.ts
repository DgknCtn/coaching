// TÜRKÇE METİNLER (birincil dil · mobile-app-plan §13, K-11).
//
// Yeni metinler buraya anahtar olarak eklenir; ekranlar `t('alan.anahtar')`
// ile okur. Ton (docs/mobile-copy.md): öğretmen ve veliye "siz", öğrenciye
// "sen". Değişken: `{ad}` biçiminde. Mevcut ekranlardaki gömülü metinler
// dokunuldukça buraya taşınır (P10'da tamamlanır).

export const tr = {
  common: {
    retry: 'Yeniden dene',
    cancel: 'Vazgeç',
    save: 'Kaydet',
    close: 'Kapat',
    loading: 'Yükleniyor…',
    offline: 'Bağlantı yok. Son görülen veriler gösteriliyor.',
  },
  error: {
    title: 'Bir şeyler ters gitti',
    body: 'Bu ekran açılırken bir sorun oluştu. Tekrar deneyebilirsin; sorun sürerse uygulamayı kapatıp aç.',
  },
  session: {
    expired: 'Uygulama uzun süre kullanılmadığı için oturum kapandı. Tekrar giriş yapın.',
  },
  webOnly: {
    header: 'WEB PANELİNDE',
    body: 'Bu düzenlemeler şimdilik web panelinde yapılır; dokununca uygulama içinde açılır.',
    a11ySuffix: 'Web panelinde açılır.',
    a11yHint: 'Uygulama içi tarayıcıda açılır',
  },
  count: {
    // Türkçede sayıdan sonra ad tekil kalır ("3 ödev"); yine de çoğul
    // kuralı Intl.PluralRules ile seçilir, İngilizce eklendiğinde çalışsın.
    homework: { one: '{n} ödev', other: '{n} ödev' },
    student: { one: '{n} öğrenci', other: '{n} öğrenci' },
  },
} as const
