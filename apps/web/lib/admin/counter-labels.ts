// PAZARLAMA SAYAÇLARI: ham anahtar yerine okunur ad; deneme (demo) adımları ayrı.

const ROLE: Record<string, string> = { teacher: 'Öğretmen', student: 'Öğrenci', parent: 'Veli', ogretmen: 'Öğretmen', ogrenci: 'Öğrenci', veli: 'Veli' }
type Step = 'basla' | 'gec' | 'bitti'

export interface DemoRow {
  role: string
  started: number
  skipped: number
  finished: number
}

const MOBILE = /^mobil-([a-z]+)-(basla|gec|bitti)$/

/** Uygulamadaki kimliksiz denemenin rol başına üç adımı. */
export function mobileDemo(ctas: Record<string, number>): DemoRow[] {
  const rows = new Map<string, Record<Step, number>>()
  for (const [key, n] of Object.entries(ctas)) {
    const m = MOBILE.exec(key)
    if (!m) continue
    const row = rows.get(m[1]) ?? { basla: 0, gec: 0, bitti: 0 }
    row[m[2] as Step] = n
    rows.set(m[1], row)
  }
  return [...rows]
    .map(([role, r]) => ({ role: ROLE[role] ?? role, started: r.basla, skipped: r.gec, finished: r.bitti }))
    .sort((a, b) => b.started - a.started)
}

const CTA: Record<string, string> = {
  'demo-onay': 'Site denemesi: teslimi onayladı',
  'demo-odev': 'Site denemesi: ödevi verdi',
  'deneme-onay': 'Ana sayfa: canlı örnekte onay',
  kapanis: 'Özellikler: kapanış düğmesi',
  kategori: 'Özellikler: kategori düğmesi',
}

/** Kayıt kaynağı (lib/signup-source.ts anahtarları). */
export const SIGNUP_LABEL: Record<string, string> = {
  hero: 'Ana sayfa: üst düğme',
  tur: 'Ana sayfa: ürün turu',
  karsilastir: 'Karşılaştırma',
  fiyat: 'Fiyatlar',
  kapanis: 'Ana sayfa: kapanış',
  taahhut: 'Taahhüt bölümü',
  navbar: 'Üst menü',
  mobil: 'Telefonda sabit düğme',
  footer: 'Alt menü',
  demo: 'Deneme',
  ozellikler: 'Özellikler sayfası',
  onizleme: 'Ana sayfa: özellik kartları',
  niyet: 'Arama sayfaları',
  bilinmiyor: 'Kaynağı bilinmiyor',
}

export const DEVICE_LABEL: Record<string, string> = { mobile: 'Telefon', tablet: 'Tablet', desktop: 'Bilgisayar' }

/** Uygulama denemesi dışındaki tıklamalar, çoktan aza. */
export function ctaRows(ctas: Record<string, number>): [string, number][] {
  return Object.entries(ctas)
    .filter(([k]) => !MOBILE.test(k))
    .sort((a, b) => b[1] - a[1])
    .map(([k, n]) => [CTA[k] ?? k, n])
}
