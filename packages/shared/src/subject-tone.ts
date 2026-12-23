import type { SubjectTone } from './design-tokens'

// DERS RENGİ (mobil-ux-plan §4.1): ders başına sabit ton. Renk derse aittir,
// sıraya değil: süzgeç değişince kalan derslerin rengi değişmez. Renk tek
// başına bilgi taşımaz; ders adı her zaman yazılıdır.
//
// Ders adı kitaplarda sabit listeden (book-taxonomy SUBJECTS), akademik
// derslerde öğretmenin yazdığı metinden gelir ("TYT Matematik"). Bu yüzden
// ad içinde aranır; ilk eşleşen kazanır.
const TONES: [needle: string, tone: SubjectTone][] = [
  ['geometri', 'yellow'],
  ['matematik', 'orange'],
  ['fizik', 'blue'],
  ['kimya', 'violet'],
  ['biyoloji', 'green'],
  ['fen', 'green'],
  ['türk', 'magenta'],
  ['edebiyat', 'magenta'],
  ['tarih', 'red'],
  ['coğrafya', 'aqua'],
  ['felsefe', 'aqua'],
  ['din', 'aqua'],
  ['sosyal', 'aqua'],
  ['ingilizce', 'blue'],
]

export function subjectTone(name: string | null | undefined): SubjectTone {
  if (!name) return 'neutral'
  const words = name.toLocaleLowerCase('tr-TR').split(/[^\p{L}]+/u)
  return TONES.find(([needle]) => words.some(w => w.startsWith(needle)))?.[1] ?? 'neutral'
}
