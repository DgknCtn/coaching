import { describe, expect, it } from 'vitest'

import {
  activeStudentTab,
  isStudentWorkbenchPath,
  studentOverviewTabs,
  studentMenuLinks,
  studentScreens,
  studentTabs,
} from '@/components/nav-config'

// ============================================================
// ÖĞRENCİ SEKME ŞERİDİ — R7 / SİTE TESTİ 03
//
// NEDEN BU TEST VAR
//
// Şerit on üç düz bağlantıdan dokuz başlıklı bir aile yapısına geçti.
// Bu dönüşümün iki sessiz kırılma biçimi var:
//
//   1. BİR EKRAN KAYBOLUR. Gruplama sırasında bir yol listeye
//      yazılmazsa ekran erişilemez hâle gelir ama hiçbir şey hata
//      vermez — tip kontrolü de derleme de sessiz kalır. Doküman §9'un
//      kabul maddesi tam olarak bunu yasaklıyor: "Mevcut işlevler
//      kaybolmadan yeni menüye taşınmış durumda."
//
//   2. AKTİF SEKME YANLIŞ İŞARETLENİR. Kural iki ayrı mantık taşıyor
//      (sorgu parametresi vs. en uzun yol eşleşmesi) ve "Genel Bakış"
//      her alt rotanın önekidir. Naif bir startsWith'te Genel Bakış hep
//      aktif çıkar; grup altındaki bir ekranda ise hiçbiri aktif
//      çıkmaz.
//
// Şerit bir client component içinde render edildiği için bu kuralların
// hiçbiri jsdom kurmadan ekranda doğrulanamaz; kural saf fonksiyona
// (activeStudentTab) çekildi ve burada kilitleniyor.
// ============================================================

const SID = '11111111-2222-3333-4444-555555555555'
const BASE = `/teacher/students/${SID}`
const TABS = studentTabs(SID)

/** Şeritteki ve gruplardaki bütün hedefler. */
function allHrefs(): string[] {
  const out: string[] = studentMenuLinks(SID).map((l) => l.href)
  for (const tab of TABS) {
    if (tab.href) out.push(tab.href)
    for (const item of tab.items ?? []) if (item.href) out.push(item.href)
  }
  return out
}

describe('dört başlık (web-ux-plan §7.2)', () => {
  it('Hafta, Kitaplar, Akademik, Notlar ve dersler', () => {
    expect(TABS.map((t) => t.label)).toEqual(['Hafta', 'Kitaplar', 'Akademik', 'Notlar ve dersler'])
  })
  it('başlığa basınca ilk ekranı açılır, ara ekran yok', () => {
    for (const tab of TABS) {
      expect(tab.href, `${tab.label} hiçbir yere gitmiyor`).toBeTruthy()
      if (tab.items) expect(tab.href).toBe(tab.items[0].href)
    }
  })
  it('bitiş tarihi, tempo ve ilerleme tablosu Kitaplar altında (koçun alıştığı yer)', () => {
    expect(TABS.find((t) => t.key === 'kitaplar')?.items?.map((i) => i.href)).toEqual([`${BASE}?sekme=kitaplar`, `${BASE}/goals`])
    expect(activeStudentTab(TABS, `${BASE}/goals`, null, BASE)).toBe('kitaplar')
  })
  it('düzenle ve rapor sekme değil, menüde', () => {
    expect(studentMenuLinks(SID).map((l) => l.href)).toEqual([`${BASE}/edit`, `${BASE}/report`])
    expect(TABS.flatMap((t) => t.items ?? []).some((i) => i.href?.endsWith('/report'))).toBe(false)
  })
})

describe('hiçbir ekran kaybolmadı (doküman §9 kabul)', () => {
  it('studentScreens içindeki her yol şeritte var', () => {
    const hrefs = allHrefs()
    for (const screen of studentScreens) {
      expect(
        hrefs,
        `${screen.label} (${screen.path}) şeritten düşmüş`
      ).toContain(`${BASE}/${screen.path}`)
    }
  })

  it('Genel Bakış panellerinin her biri şeritte var', () => {
    const hrefs = allHrefs()
    for (const tab of studentOverviewTabs) {
      expect(
        hrefs,
        `?sekme=${tab.slug} paneli şeritten düşmüş`
      ).toContain(`${BASE}?sekme=${tab.slug}`)
    }
  })

  it('Öğrenci düzenleme erişilebilir', () => {
    // studentScreens'te değil — ayrı bir rota. Doküman §2 onu Diğer
    // altına koyuyor; listeye elle eklendiği için düşmesi kolay.
    expect(allHrefs()).toContain(`${BASE}/edit`)
  })

  it('aynı hedef iki kez listelenmemiş', () => {
    // Ödev Planlama hem Ödevler altında hem ayrı bir sekme olarak
    // dururken şerit iki kez aynı yere giderdi.
    //
    // Aile başlığının kendi hedefi ilk alt görünümüyle AYNI olmak
    // zorunda (yukarıdaki "zorunlu ara ekran" kuralı), bu yüzden o
    // bilinçli tekrar sayılmaz; geri kalan her hedef benzersiz olmalı.
    const hrefs: string[] = []
    for (const tab of TABS) {
      const items = tab.items ?? []
      if (tab.href && tab.href !== items[0]?.href) hrefs.push(tab.href)
      for (const item of items) if (item.href) hrefs.push(item.href)
    }
    const seen = new Set(hrefs)
    expect([...seen].length, `tekrar eden hedef: ${hrefs.join(', ')}`).toBe(
      hrefs.length
    )
  })
})

describe('activeStudentTab — Genel Bakış rotası (sorgu parametresi)', () => {
  it('sorgusuz kök Genel Bakış', () => {
    expect(activeStudentTab(TABS, BASE, null, BASE)).toBe('genel')
  })

  it('grup altındaki panel GRUBU işaretler', () => {
    // Yayınlanan Ödevler'deyken şeritte "Ödevler" yanmalı.
    expect(activeStudentTab(TABS, BASE, 'odevler', BASE)).toBe('genel')
    expect(activeStudentTab(TABS, BASE, 'kitaplar', BASE)).toBe('kitaplar')
    expect(activeStudentTab(TABS, BASE, 'veliler', BASE)).toBe('notlar')
    expect(activeStudentTab(TABS, BASE, 'not', BASE)).toBe('notlar')
  })

  it('durum şeritte yok — Haftalık Akış\'a taşındı', () => {
    // R7/05 §8: Durum Bildirimleri artık Haftalık Akış'ın alt sekmesi.
    // Şeritte kalsaydı aynı ekran iki yerden açılırdı. Eski
    // `?sekme=durum` bağlantıları sayfada yönlendiriliyor; bu fonksiyona
    // hiç ulaşmıyorlar, ulaşsalar da Genel Bakış'a düşmeleri doğru.
    expect(allHrefs().some(h => h.includes('sekme=durum'))).toBe(false)
    expect(activeStudentTab(TABS, BASE, 'durum', BASE)).toBe('genel')
  })

  it('tanınmayan sekme değeri Genel Bakışa düşer', () => {
    // Sayfa bu durumda özeti gösteriyor; şeritte hiçbir şeyin yanmaması
    // "buraya nasıl geldim" sorusunu doğururdu.
    expect(activeStudentTab(TABS, BASE, 'boyle-bir-sekme-yok', BASE)).toBe(
      'genel'
    )
  })
})

describe('activeStudentTab — alt rotalar (en uzun yol eşleşmesi)', () => {
  it('ekran, başlığını işaretler', () => {
    const cases: [string, string][] = [
      ['haftalik-akis', 'genel'],
      ['homework/new', 'genel'],
      ['curriculum', 'akademik'],
      ['goals', 'kitaplar'],
      ['protection/bir-konu', 'akademik'],
      ['gorusmeler', 'notlar'],
      ['dersler', 'notlar'],
      ['books/bir-kitap', 'kitaplar'],
    ]
    for (const [path, key] of cases) expect(activeStudentTab(TABS, `${BASE}/${path}`, null, BASE), path).toBe(key)
  })

  it('alt satırda yalnız o ekran seçili; Genel Bakış alt rotada seçili görünmez', () => {
    const hafta = TABS[0].items!
    expect(activeStudentTab(hafta, BASE, null, BASE)).toBe('genel')
    expect(activeStudentTab(hafta, BASE, 'odevler', BASE)).toBe('yayinlanan-odevler')
    expect(activeStudentTab(hafta, `${BASE}/haftalik-akis`, null, BASE)).toBe('haftalik-akis')
  })

  it('alt rotada sorgu parametresi yok sayılır', () => {
    // Kitap Haritası ekranları kendi ?scope= gibi parametrelerini taşıyor.
    expect(activeStudentTab(TABS, `${BASE}/curriculum`, 'kitaplar', BASE)).toBe('akademik')
  })

  it('menüdeki ekranlarda (düzenle, rapor) hiçbir başlık işaretlenmez', () => {
    expect(activeStudentTab(TABS, `${BASE}/edit`, null, BASE)).toBe('')
  })

  it('tanınmayan alt rotada hiçbir sekme işaretlenmez', () => {
    expect(activeStudentTab(TABS, `${BASE}/bilinmeyen`, null, BASE)).toBe('')
  })
})

describe('R7/03 ad değişiklikleri', () => {
  it('Müfredat Akışı → Akademik Akış (yol değişmedi)', () => {
    const screen = studentScreens.find((s) => s.path === 'curriculum')
    expect(screen?.label).toBe('Konu akışı')
    expect(screen?.slug).toBe('mufredat')
  })

  it('Haftalık Plan → Ödev Planlama (yol değişmedi)', () => {
    const screen = studentScreens.find((s) => s.path === 'homework/new')
    expect(screen?.label).toBe('Ödev Planlama')
  })

  it('panel etiketi şerit etiketiyle aynı', () => {
    // Panel etiketi sayfa başlığı olarak da basılıyor; ayrışırsa
    // "Öğretmen Hafızası"na tıklayan "Akademik Not" başlığı görür.
    const byHref = new Map<string, string>()
    for (const tab of TABS) {
      for (const item of tab.items ?? []) {
        if (item.href) byHref.set(item.href, item.label)
      }
      if (tab.href && !tab.items) byHref.set(tab.href, tab.label)
    }
    for (const panel of studentOverviewTabs) {
      const label = byHref.get(`${BASE}?sekme=${panel.slug}`)
      expect(label, `?sekme=${panel.slug} şeritte bulunamadı`).toBe(panel.label)
    }
  })
})

describe('isStudentWorkbenchPath — üst şerit nerede çizilmez', () => {
  it('öğrenci çalışma masası rotalarında true', () => {
    expect(isStudentWorkbenchPath(BASE)).toBe(true)
    expect(isStudentWorkbenchPath(`${BASE}/haftalik-akis`)).toBe(true)
    expect(isStudentWorkbenchPath(`${BASE}/homework/new`)).toBe(true)
  })

  it('öğrenci LİSTESİ çalışma masası değildir', () => {
    // Başlık hizası yok; rozetleri koyacak yer de yok.
    expect(isStudentWorkbenchPath('/teacher/students')).toBe(false)
  })

  it('yeni öğrenci formu çalışma masası değildir', () => {
    // ASIL TUZAK: "/teacher/students/new" de bir alt segment taşıyor.
    // Kural yalnız segment varlığına baksaydı bu form da şeridi
    // kaybederdi.
    expect(isStudentWorkbenchPath('/teacher/students/new')).toBe(false)
  })

  it('diğer öğretmen rotalarında false', () => {
    for (const p of ['/teacher', '/teacher/books', '/teacher/finans', '/admin']) {
      expect(isStudentWorkbenchPath(p), p).toBe(false)
    }
  })
})
