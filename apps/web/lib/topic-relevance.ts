import { words } from './homework-defaults'

// KONU EŞLEME YARDIMI (Kitap Girişi ve Konu Eşleme · 2a, 2b).
//
// 2a — KAPSAM KADEMESİ: kitabın dersine göre kapsamlar üç kademeye
// ayrılır; seçicide ilgili kapsamlar üstte ve açık, diğerleri kapalı.
// Kapsamın ders/seviye ALANLARI şablondan açılan kayıtlarda çoğu zaman
// boş; bilgi adda durur ("10. Sınıf Matematik"). Bu yüzden alan boşsa ad
// sözcüklerine bakılır (suggestScopeForBook ile aynı ders).
//
// 2b — KONU ÖNERİSİ: bölüm adının sözcükleri konu adlarıyla
// karşılaştırılır, en yakın 1–3 konu ÖNERİLİR. Otomatik eşleme YOK:
// öğretmen tek tıkla onaylar. Eşik altı sonuç gösterilmez — boş öneri,
// yanlış öneriden iyidir.

export type ScopeTier = 'primary' | 'related' | 'other'

export const TIER_ORDER: Record<ScopeTier, number> = { primary: 0, related: 1, other: 2 }

export interface ScopeMeta {
  id: string
  name: string
  subject: string | null
  levelExam: string | null
}

export interface BookMeta {
  subject: string | null
  levelExam: string | null
}

/**
 * Ders aileleri: ilk sözcük dersin kendisi, kalanlar "ilgili" sayılan
 * yakın dersler. Matematik kitabında geometri kapsamları da ilgilidir
 * (trigonometri, analitik geometri), tersi de öyle.
 */
const SUBJECT_FAMILY: Record<string, string[]> = {
  matematik: ['matematik', 'geometri'],
  geometri: ['geometri', 'matematik'],
  turkce: ['turkce', 'edebiyat'],
  edebiyat: ['edebiyat', 'turkce'],
  fizik: ['fizik'],
  kimya: ['kimya'],
  biyoloji: ['biyoloji'],
  fen: ['fen', 'fizik', 'kimya', 'biyoloji'],
  tarih: ['tarih', 'inkilap'],
  inkilap: ['inkilap', 'tarih'],
  cografya: ['cografya'],
  felsefe: ['felsefe', 'psikoloji', 'sosyoloji', 'mantik'],
  din: ['din'],
  ingilizce: ['ingilizce'],
}

function subjectFamily(subject: string | null): string[] {
  const w = words(subject)
  for (const token of w) if (SUBJECT_FAMILY[token]) return SUBJECT_FAMILY[token]
  return w.filter(t => t.length > 2).slice(0, 1)
}

export function scopeTier(scope: ScopeMeta, book: BookMeta): ScopeTier {
  const family = subjectFamily(book.subject)
  if (family.length === 0) return 'other'
  const scopeWords = new Set([...words(scope.subject), ...words(scope.name)])
  const main = scopeWords.has(family[0])
  const related = family.slice(1).some(f => scopeWords.has(f))
  if (!main && !related) return 'other'

  const level = words(book.levelExam)
  if (level.length === 0) return main ? 'primary' : 'related'
  const scopeLevel = new Set([...words(scope.levelExam), ...words(scope.name)])
  const levelMatch = level.every(l => scopeLevel.has(l))
  return main && levelMatch ? 'primary' : 'related'
}

// ------------------------------------------------------------
// 2b — bölüm adından konu önerisi
// ------------------------------------------------------------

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
 * Konu adlarında çok geçen, tek başına konu ayırt etmeyen sözcükler
 * (ilk 5 harf). Yalnız TEK sözcüklü eşleşmede elenir; başka sözcükle
 * birlikte eşleştiklerinde sayılırlar ("Sinüs teoremi" → "Sinüs-Kosinüs
 * Teoremleri").
 */
const GENERIC = new Set(['teore', 'ilisk', 'uygul', 'ozell', 'probl', 'tablo', 'kavra', 'temel', 'islem'])

const TIER_BONUS: Record<ScopeTier, number> = { primary: 0.1, related: 0.05, other: -0.15 }
export const SUGGEST_THRESHOLD = 0.5

export interface SuggestCandidate {
  id: string
  name: string
  tier?: ScopeTier
}

export interface TopicSuggestion<T> {
  topic: T
  score: number
  /** Güçlü öneri: seçicide önde ve vurgulu gösterilir. Hiçbir öneri kendiliğinden seçilmez. */
  strong: boolean
}

/** Güçlü öneri için en düşük skor. */
export const STRONG_THRESHOLD = 0.6
/** "Ayırt edici" sözcük uzunluğu (bölünebilme, trigonometri...). */
const DISTINCT_LEN = 6

/**
 * En yakın `limit` konu. Skor = bölüm sözcüklerinin karşılanma oranı
 * (ağırlık 0.7) + konu sözcüklerinin karşılanma oranı (0.3) + kademe.
 * Bölüm sözcüklerinin en az yarısı karşılanmalı ya da konu adı bölüm
 * adında tamamen geçmeli; "diğer" kademede kural daha sıkı.
 */
export function suggestTopics<T extends SuggestCandidate>(
  sectionTitle: string,
  topics: T[],
  limit = 3
): TopicSuggestion<T>[] {
  const title = contentWords(sectionTitle)
  if (title.length === 0) return []
  // Revize 2.0.1 §3: kitabın dersi biliniyorsa (en az bir birincil/ilgili
  // kapsam varsa) "diğer" kademeden ÖNERİ YAPILMAZ. Ergi AYT Matematik'in
  // "Diziler" bölümüne "Elektron Dizilimi" (Kimya) önerilmişti. Diğer
  // kapsamlar seçicide elle açılmaya devam eder.
  const subjectKnown = topics.some(t => t.tier === 'primary' || t.tier === 'related')
  // Revize 3.0 · Ekran 6: kitabın KENDİ kapsamı (dersi ve sınıf düzeyi)
  // biliniyorsa öneri YALNIZ oradan gelir. Başka düzeydeki aynı ders
  // ("10. sınıf" kitabına TYT konusu) seçicide elle açılabilir, önerilmez.
  const ownLevelKnown = topics.some(t => t.tier === 'primary')
  const pool = topics.filter(t =>
    ownLevelKnown ? t.tier === 'primary' : !(subjectKnown && t.tier === 'other')
  )
  // Bir sözcüğün kaç konu adında geçtiği: çok konuda geçen sözcük
  // ("üçgen", "teorem") tek başına bir konuyu ayırt etmez.
  const df = new Map<string, number>()
  for (const t of pool) {
    for (const w of contentWords(t.name)) {
      const key = w.slice(0, 5)
      df.set(key, (df.get(key) ?? 0) + 1)
    }
  }
  const scored: TopicSuggestion<T>[] = []
  pool.forEach(topic => {
    const tw = contentWords(topic.name)
    if (tw.length === 0) return
    const hits = title.filter(w => tw.some(t => sameStem(w, t)))
    const covered = hits.length
    if (covered === 0) return
    // TEK ORTAK SÖZCÜK YETMEZ (Revize 3.0 · Ekran 6, Kondisyon 10 canlı
    // örnekleri): "Üçgende açıortay" → "Pascal Üçgeni", "Sinüs teoremi" →
    // "Bayes Teoremi", "Yönlü açı" → "İki Yönlü Tablolar", "Açılar arası
    // ilişkiler" → "Grafik İlişkisi". Bölüm adının yalnız bir sözcüğü
    // eşleşiyorsa o sözcük ayırt edici olmalı: genel değil, en az 6 harf
    // ve havuzda yalnız bu konunun adında geçiyor.
    // Konu adının TAMAMI bölüm adında geçiyorsa ("Türev Alma Kuralları" →
    // "Türev") bu kural uygulanmaz: konu adı zaten tümüyle karşılanmış.
    const topicFullyIn = tw.every(t => title.some(w => sameStem(w, t)))
    if (covered === 1 && title.length >= 2 && !topicFullyIn) {
      const w = hits[0]
      const distinctive = w.length >= DISTINCT_LEN && !GENERIC.has(w.slice(0, 5)) && (df.get(w.slice(0, 5)) ?? 0) <= 1
      if (!distinctive) return
    }
    const titleCover = covered / title.length
    const topicCover = tw.filter(t => title.some(w => sameStem(w, t))).length / tw.length
    const tier = topic.tier ?? 'related'
    // İki yoldan biri yeter: bölüm adının en az yarısı karşılanıyor YA DA
    // konu adının TAMAMI bölüm adında geçiyor ("Türev Alma Kuralları" →
    // "Türev"; bölüm adları konu adlarından çoğu zaman uzundur).
    const topicFull = topicCover === 1
    // Kitabın KENDİ kapsamında uzun, ayırt edici tek bir ortak sözcük de
    // öneri için yeter ("Sayılar (Bölünebilme Kuralları)" → "Bölünebilme
    // ve Kalan Problemleri") — ama zayıf öneri olarak.
    const distinctHit =
      tier === 'primary' && title.some(w => w.length >= DISTINCT_LEN && tw.some(t => sameStem(w, t)))
    if (titleCover < 0.5 && !topicFull && !distinctHit) return
    // Diğer (ilgisiz) kapsamda daha sıkı: bölüm adı tamamen karşılanmalı
    // ya da en az iki sözcüklü konu adı tamamen geçmeli.
    if (tier === 'other' && titleCover < 1 && !(topicFull && tw.length >= 2)) return
    const score = Math.round((titleCover * 0.7 + topicCover * 0.3 + TIER_BONUS[tier]) * 1000) / 1000
    if (score >= SUGGEST_THRESHOLD || distinctHit) scored.push({ topic, score, strong: score >= STRONG_THRESHOLD })
  })
  // ÖNCE KADEME, SONRA SKOR (28.11 canlı kabul, Parkur 10): 10. sınıf
  // kitabında TYT'deki birebir "Üçgende alan", kitabın kendi kapsamındaki
  // "Üçgenin Yardımcı Elemanları ve Alan"ın önüne geçiyordu. Yanlış
  // kapsama eşleme öğrencinin o dersteki koruma havuzunu doldurmaz.
  // Kararlı sıralama: eşitlikte giriş sırası (kapsam/konu sırası) korunur.
  // Aynı ADLI konu (farklı kapsamlarda aynı ad) bir bölüme bir kez
  // önerilir; sıralamada önde olan (kademe, skor, kapsam sırası) kalır.
  const seen = new Set<string>()
  return scored
    .sort((a, b) => TIER_ORDER[a.topic.tier ?? 'related'] - TIER_ORDER[b.topic.tier ?? 'related'] || b.score - a.score)
    .filter(x => {
      const key = contentWords(x.topic.name).join(' ') || x.topic.name.toLocaleLowerCase('tr')
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .slice(0, limit)
}

// ------------------------------------------------------------
// 2c — toplu eşleme satırları
// ------------------------------------------------------------

export interface BulkSectionInput {
  id: string
  title: string
  orderIndex: number
  parentId: string | null
  topicIds: string[]
}

export interface BulkRow<T> {
  id: string
  title: string
  /** Alt bölümse üst bölümün adı. */
  parentTitle: string | null
  /** Mevcut (kayıtlı) eşleme. */
  topicIds: string[]
  suggestions: T[]
}

/**
 * Eşlenecek satırlar: YAPRAK bölümler, kitap sırasıyla. Alt bölümü olan
 * bölüm bir kapsayıcıdır — testler alt bölümdedir (book_tests.section_id
 * yaprağı gösterir, 047), eşleme de orada işe yarar. Eşlenmiş bölümün
 * eşlemesine dokunulmaz; öneri yalnız gösterilir.
 */
export function buildBulkRows<T extends SuggestCandidate>(sections: BulkSectionInput[], topics: T[]): BulkRow<T>[] {
  const byParent = new Map<string, BulkSectionInput[]>()
  for (const s of sections) {
    if (!s.parentId) continue
    byParent.set(s.parentId, [...(byParent.get(s.parentId) ?? []), s])
  }
  const tops = sections.filter(s => !s.parentId).sort((a, b) => a.orderIndex - b.orderIndex)
  const leaves: { s: BulkSectionInput; parentTitle: string | null }[] = []
  for (const top of tops) {
    const kids = (byParent.get(top.id) ?? []).sort((a, b) => a.orderIndex - b.orderIndex)
    if (kids.length === 0) leaves.push({ s: top, parentTitle: null })
    else for (const k of kids) leaves.push({ s: k, parentTitle: top.title })
  }
  return leaves.map(({ s, parentTitle }) => {
    // ÖN İŞARET YOK (Revize 3.0 · Ekran 6): öneri yalnız gösterilir,
    // öğretmen tek tıkla seçer. Ön işaretli 28 öneri "28 bölümü kaydet"
    // ile toplu kalıcı oluyordu; konu tablosu bu eşlemeye dayanıyor.
    const scored = suggestTopics(s.title, topics.filter(t => !s.topicIds.includes(t.id)))
    return {
      id: s.id,
      title: s.title,
      parentTitle,
      topicIds: s.topicIds,
      suggestions: scored.map(x => x.topic),
    }
  })
}

// ------------------------------------------------------------
// Sınav sorusu → müfredat konusu (İz Revize 3.0 · Ekran 2)
// ------------------------------------------------------------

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
  const ow = contentWords(outcome)
  if (ow.length === 0) return null
  let best: { t: T; cover: number; hits: number } | null = null
  for (const t of topics) {
    const tw = contentWords(t.name)
    if (tw.length === 0) continue
    const hits = tw.filter(w => ow.some(o => sameStem(o, w))).length
    const cover = hits / tw.length
    if (hits < 2 && !(tw.length === 1 && hits === 1)) continue
    if (cover < 0.5) continue
    if (!best || cover > best.cover || (cover === best.cover && hits > best.hits)) best = { t, cover, hits }
  }
  return best?.t ?? null
}
