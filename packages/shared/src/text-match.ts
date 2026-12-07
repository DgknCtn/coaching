import { words } from './homework-defaults'

// METİN EŞLEME ÇEKİRDEĞİ — kitap bölümü → konu önerisi (web
// lib/topic-relevance.ts), OYSS çıktısı → konu ve resmî müfredat çıktısı
// eşlemesi aynı kök kuralını kullanır. Saf; web ve mobilde çalışır.

/** Anlam taşımayan sözcükler (bağlaç, kitap yapısı sözcükleri). */
const STOPWORDS = new Set([
  've', 'ile', 'ya', 'da', 'de', 'veya', 'icin', 'bir',
  'bolum', 'bolumu', 'unite', 'unitesi', 'test', 'testi', 'testler', 'testleri',
  'konu', 'konusu', 'konulari', 'tekrar', 'karma', 'genel', 'deneme', 'denemesi',
  'soru', 'sorular', 'sorulari', 'kazanim', 'kazanimlari', 'ozet', 'giris',
  'i', 'ii', 'iii', 'iv', 'v', 'vi',
])

/** Aynı kavramın yaygın iki yazımı tek biçime indirgenir. */
const SYNONYM: Record<string, string> = { obeb: 'ebob', okek: 'ekok', istatiksel: 'istatistiksel' }

/**
 * Anlamlı sözcükler. Kitap bölüm adları kod ve kısaltma taşır
 * ("T4 |B7· Nicelikler ve D. (Karesel Fonksiyon)", "Ge.Şek."): rakam
 * içeren parçalar ve 3 harften kısa parçalar sayılmaz — yoksa eşleşme
 * oranı yapay olarak düşer (28.11 canlı kabul: Parkur 10).
 */
export function contentWords(s: string | null | undefined): string[] {
  return [
    ...new Set(
      words(s)
        .filter(w => w.length >= 3 && !/\d/.test(w) && !STOPWORDS.has(w))
        .map(w => SYNONYM[w] ?? w)
    ),
  ]
}

/**
 * Sözcük eşleşmesi: kısa sözcükler (≤4) birebir; uzunlarda ilk 5 harf
 * (Türkçe ekler: "trigonometri" ~ "trigonometrik", "türev" ~ "türevin").
 */
export function sameStem(a: string, b: string): boolean {
  if (a === b) return true
  if (a.length < 5 || b.length < 5) return false
  return a.slice(0, 5) === b.slice(0, 5)
}

/**
 * OYSS öğrenme çıktıları uzun ve kalıplıdır ("Dik Üçgende Trigonometrik
 * Oranlara (Sinüs, …) ve Trigonometrik Özdeşliklere İlişkin Çıkarım
 * Yapabilme"); bölüm adı için kurulan puanlama burada çıktının uzunluğu
 * yüzünden eşiğin altında kalıyordu. Burada ölçü KONU adının ne kadarının
 * çıktıda geçtiği: en az iki sözcük ve konu adının en az yarısı. Aday
 * havuzu yalnız sınavın kapsamı (birkaç konu) olduğu için yanlış eşleşme
 * riski düşük; öneri seçili gelir ama öğretmen kaydetmeden değiştirebilir.
 */
export function suggestTopicForOutcome<T extends { id: string; name: string }>(outcome: string, topics: T[]): T | null {
  return coverMatch(outcome, topics, t => t.name)?.item ?? null
}

/**
 * Uzun bir metnin (OYSS çıktısı) adaylardan hangisinin ADINI en çok
 * kapsadığı: en az iki sözcük (tek sözcüklü adda bir) ve adın en az yarısı.
 * Konu önerisi ve müfredat çıktısı eşlemesi aynı kuralı kullanır.
 */
export function coverMatch<T>(text: string, items: T[], nameOf: (item: T) => string): { item: T; cover: number; hits: number } | null {
  const ow = contentWords(text)
  if (ow.length === 0) return null
  let best: { item: T; cover: number; hits: number } | null = null
  for (const item of items) {
    const tw = contentWords(nameOf(item))
    if (tw.length === 0) continue
    const hits = tw.filter(w => ow.some(o => sameStem(o, w))).length
    const cover = hits / tw.length
    if (hits < 2 && !(tw.length === 1 && hits === 1)) continue
    if (cover < 0.5) continue
    if (!best || cover > best.cover || (cover === best.cover && hits > best.hits)) best = { item, cover, hits }
  }
  return best
}
