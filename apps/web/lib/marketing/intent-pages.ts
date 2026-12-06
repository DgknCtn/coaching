// ARAMA NİYETİ SAYFALARI (İnceleme raporu §6.3).
//
// Elle yazılmış, az sayıda sayfa; şablondan üretilmiş yüzlerce sayfa
// DEĞİL. Her biri bir arama niyetine (LGS koçluğu, YKS programı, özel
// ders takibi) cevap verir ve yalnız üründe GERÇEKTEN olan özellikleri
// anlatır: uydurma istatistik, kullanıcı alıntısı, rakip adı yok.
// Sayfalar app/<slug>/page.tsx'te; ortak görünüm IntentPage bileşeninde.

export interface IntentSection {
  heading: string
  body: string
  bullets?: string[]
}

export interface IntentPageContent {
  slug: string
  /** <title> — marka ekini kök düzen yapmaz (absolute). */
  title: string
  description: string
  eyebrow: string
  h1: string
  intro: string
  sections: IntentSection[]
  faq: { q: string; a: string }[]
}

export const INTENT_PAGES: IntentPageContent[] = [
  {
    slug: 'lgs-kocluk-takip',
    title: 'LGS Koçluğu İçin Öğrenci Takip Uygulaması | İZ',
    description:
      'LGS öğrencilerinin ödevini, kitap ilerlemesini ve deneme netlerini tek ekranda takip edin. Veli de görür, siz de kimin geride kaldığını bilirsiniz.',
    eyebrow: 'LGS koçluğu',
    h1: 'LGS öğrencilerinizi tek ekrandan takip edin',
    intro:
      'LGS hazırlığı uzun bir yol: haftalık ödev, kaynak kitaplar, deneme sınavları ve veliyle iletişim. İZ bunları tek yerde toplar; öğrenciniz ne yaptı, nerede kaldı, bir bakışta görürsünüz.',
    sections: [
      {
        heading: 'Ödevi verin, teslimi ve onayı görün',
        body:
          'Kitaptan sayfa ya da test aralığı seçerek ödev verirsiniz. Öğrenci teslim eder, siz onaylarsınız. "Yaptım" demek ödevi kendiliğinden tamamlanmış saymaz; onay sizde.',
        bullets: ['Kitap bazında sayfa ve test takibi', 'Teslim tarihi geçen ödevler ayrı listelenir', 'Haftalık akışta öğrencinin önündeki işler'],
      },
      {
        heading: 'LGS deneme karnesi',
        body:
          'Her denemede ders bazında doğru, yanlış ve boşu girersiniz; net LGS kuralıyla (3 yanlış 1 doğruyu götürür) hesaplanır. Hedef net çizgisi ve son denemelerin trendi aynı kartta.',
        bullets: ['Türkçe, Matematik, Fen, İnkılap, Din, Yabancı Dil', 'Hedef nete göre son altı deneme', 'Veli son denemenin özetini görür'],
      },
      {
        heading: 'Veli, sormadan bilsin',
        body:
          'Veli kendi ekranından çocuğunun teslim durumunu, kitap ilerlemesini ve sıradaki dersi görür. "Ödevini yaptı mı?" sorusu size gelmeden cevaplanır. Veli uygulama indirmek zorunda değil; web bağlantısı yeterli.',
      },
    ],
    faq: [
      {
        q: 'Birden çok LGS öğrencisini aynı anda takip edebilir miyim?',
        a: 'Evet. Panodaki öğrenci listesi her öğrencinin durumunu gösterir; geride kalanlar üstte sıralanır.',
      },
      {
        q: 'Deneme netini ben mi hesaplıyorum?',
        a: 'Hayır. Doğru ve yanlış sayısını girersiniz; net LGS kuralıyla otomatik hesaplanır.',
      },
    ],
  },
  {
    slug: 'yks-kocluk-programi',
    title: 'YKS Koçluğu: Haftalık Program ve Öğrenci Takibi | İZ',
    description:
      'YKS öğrencileri için haftalık çalışma programını kurun, kitap ve konu ilerlemesini izleyin, TYT ve AYT deneme netlerini trendiyle görün.',
    eyebrow: 'YKS koçluğu',
    h1: 'YKS öğrencinizin haftalık programı ve ilerlemesi tek yerde',
    intro:
      'YKS koçluğunda en çok zaman alan iş takip: hangi kitapta kaçıncı testte, bu hafta ne verdiniz, hangi denemede ne yaptı. İZ haftalık programı ve ilerlemeyi aynı yerde tutar.',
    sections: [
      {
        heading: 'Haftalık akış',
        body:
          'Öğrencinin bu haftaki ödevleri, görevleri ve dersleri tek akışta görünür. Öğrenci kendi ekranında önündeki işi görür; siz de beklenen ilerlemeyle gerçek teslimi karşılaştırırsınız.',
        bullets: ['Kaynak kitap planı ve sayfa aralığı', 'Teslim edilen ve onay bekleyen işler', 'Geciken ödevler için toplu kapatma'],
      },
      {
        heading: 'TYT ve AYT deneme karnesi',
        body:
          'Denemeleri ders bazında girersiniz; net TYT ve AYT kuralıyla (4 yanlış 1 doğruyu götürür) hesaplanır. Hedef net ve son denemelerin grafiği öğrenciyle yapacağınız görüşmenin konusunu hazırlar.',
        bullets: ['TYT: Türkçe, Sosyal, Temel Matematik, Fen', 'AYT: sayısal, sözel ve eşit ağırlık dersleri', 'Hedef net çizgisi'],
      },
      {
        heading: 'Görüşme kaydı ve öğretmen hafızası',
        body:
          'Her görüşmede ne konuşulduğunu ve bir sonraki adımı not edersiniz. Bir sonraki görüşmede geçen haftayı hatırlamak için mesajlaşma geçmişini taramazsınız.',
      },
    ],
    faq: [
      {
        q: 'Öğrencim telefonu az kullanıyor, sorun olur mu?',
        a: 'Öğrenci teslimi webden de yapabilir. Ödevi siz verirsiniz; öğrenci yalnız teslim eder.',
      },
      {
        q: 'Kitapları tek tek mi gireceğim?',
        a: 'Kitap havuzundan seçebilir, havuzda olmayanı kendiniz ekleyebilirsiniz.',
      },
    ],
  },
  {
    slug: 'ozel-ders-ogrenci-takip',
    title: 'Özel Ders Öğretmenleri İçin Öğrenci ve Ödeme Takibi | İZ',
    description:
      'Özel ders öğrencilerinizin ödevini, derslerini ve ders ücretlerini tek yerden takip edin. Excel ve mesajlaşma grupları arasında kaybolmayın.',
    eyebrow: 'Özel ders',
    h1: 'Özel ders öğrencileriniz, ödevleri ve ödemeleri tek yerde',
    intro:
      'Özel ders veren öğretmen çoğu zaman üç ayrı yerde çalışır: ödev için mesajlaşma, ders saatleri için takvim, ücretler için bir tablo. İZ bu üçünü öğrenci bazında birleştirir.',
    sections: [
      {
        heading: 'Ders ve görüşmeler',
        body:
          'Planlanan ve yapılan dersleri öğrenci bazında görürsünüz. Telafi dersi asıl ayına sayılır; ayın sonunda kaç ders yapıldığı nettir.',
      },
      {
        heading: 'Ders ücreti takibi',
        body:
          'Ders başı, aylık ya da paket ücretlendirmede tahakkuk ve tahsilatı izlersiniz. Kimden ne kadar alacağınız ve ne zaman ödendiği tek ekranda.',
        bullets: ['Ders başı, aylık ve paket modeli', 'Kısmi tahsilat', 'Veliye ödeme bildirimi'],
      },
      {
        heading: 'Ödev ve ilerleme',
        body:
          'Ödevi verir, teslimi ve onayı görürsünüz. Veli kendi ekranından çocuğunun durumunu izler; siz ders saatini "ödevini yaptı mı" sorusuna ayırmazsınız.',
      },
    ],
    faq: [
      {
        q: 'Öğrenci ve veli de ücret ödüyor mu?',
        a: 'Hayır. Yalnız öğretmen tarafı ücretlendirilir; öğrenci ve veli hesapları ücretsizdir.',
      },
      {
        q: 'Google Takvim ile çalışır mı?',
        a: 'Evet. Google Takviminizi bağlarsınız; öğrenciyle eşleşen dersler Ders & Görüşmeler ekranına kendiliğinden gelir. Bağlantı yalnız okur, takviminize bir şey yazmaz.',
      },
    ],
  },
]

export function intentPage(slug: string): IntentPageContent {
  const page = INTENT_PAGES.find(p => p.slug === slug)
  if (!page) throw new Error(`Bilinmeyen niyet sayfası: ${slug}`)
  return page
}
