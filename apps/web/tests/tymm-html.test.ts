import { describe, expect, it } from 'vitest'
import { normalizeTymmUrl, parseTymmCoursePage, parseTymmThemePage, themesToPasteText } from '@/lib/tymm-html'
import { parseTymmPaste } from '@iz/shared/tymm-paste'

// TYMM sayfalarının iskeleti (tymm.meb.gov.tr, 12.2026 düzeni).
const course = `<html><head><title>Matematik Dersi 10.Sınıf - Türkiye Yüzyılı Maarif Modeli</title></head><body>
<nav><a href="/ogretim-programlari/ders/matematik-dersi">Matematik</a></nav>
<a href="/matematik-dersi/unite/260" class="unite-list-item__link">1. Tema: Geometrik Şekiller</a>
<a href="/matematik-dersi/unite/244" class="unite-list-item__link">4. Tema: Nicelikler Ve Değişimler</a>
<a href="https://evil.example/matematik-dersi/unite/1">x</a></body></html>`

const theme = `<html><body><script>var x = "MAT.10.9.9. sahte"</script>
<h1>1. Tema: Nicelikler Ve Değişimler</h1><div>Ders Saati</div><div>58</div>
<h3>Öğrenme Çıktıları ve Süreç Bileşenleri</h3>
<p>MAT.10.4.1. Bir fonksiyonun grafiğini yorumlayabilme ve
değişim oranlarına ilişkin çıkarım yapabilme</p>
<p>a) Fonksiyonun grafiği &amp; tablosu arasında ilişki kurar.</p><p>b) Değişimi yorumlar.</p>
<p>MAT.10.4.2. İkinci çıktı</p>
<h3>İçerik Çerçevesi</h3><p>MAT.10.4.1</p></body></html>`

describe('TYMM bağlantısı', () => {
  it('yalnız tymm.meb.gov.tr sınıf ve tema sayfaları', () => {
    expect(normalizeTymmUrl('https://tymm.meb.gov.tr/ogretim-programlari/matematik-dersi/12')).toEqual({ kind: 'course', url: 'https://tymm.meb.gov.tr/ogretim-programlari/matematik-dersi/12' })
    expect(normalizeTymmUrl('tymm.meb.gov.tr/ogretim-programlari/matematik-dersi/unite/260/')).toEqual({ kind: 'theme', url: 'https://tymm.meb.gov.tr/matematik-dersi/unite/260' })
    expect(normalizeTymmUrl('https://tymm.meb.gov.tr.evil.com/ogretim-programlari/matematik-dersi/12')).toHaveProperty('error')
    expect(normalizeTymmUrl('https://169.254.169.254/latest')).toHaveProperty('error')
    expect(normalizeTymmUrl('https://tymm.meb.gov.tr/assets/pdf/x.pdf')).toHaveProperty('error')
  })

  it('sınıf sayfası: başlık, sınıf, yalnız sitedeki tema bağlantıları', () => {
    expect(parseTymmCoursePage(course)).toEqual({
      title: 'Matematik Dersi 10.Sınıf',
      grade: 10,
      unitUrls: ['https://tymm.meb.gov.tr/matematik-dersi/unite/260', 'https://tymm.meb.gov.tr/matematik-dersi/unite/244'],
    })
  })

  it('tema sayfası → yapıştırma metni; uygulamanın ayrıştırıcısı hatasız okur', () => {
    const t = parseTymmThemePage(theme)!
    expect(t).toMatchObject({ ord: 1, name: 'Nicelikler ve Değişimler', hours: 58 })
    expect(t.lines).toEqual([
      'MAT.10.4.1. Bir fonksiyonun grafiğini yorumlayabilme ve değişim oranlarına ilişkin çıkarım yapabilme',
      'a) Fonksiyonun grafiği & tablosu arasında ilişki kurar.',
      'b) Değişimi yorumlar.',
      'MAT.10.4.2. İkinci çıktı',
    ])
    const text = themesToPasteText([{ ...t, ord: 4 }])
    const r = parseTymmPaste(text, { codePrefix: 'MAT', grade: 10 })
    expect(r.errors).toEqual([])
    expect(r.themes).toEqual([{ ord: 4, name: 'Nicelikler ve Değişimler', hours: 58 }])
    expect(r.outcomes.map(o => [o.code, o.processItems.length])).toEqual([['MAT.10.4.1', 2], ['MAT.10.4.2', 0]])
  })

  it('düzen değişirse boş döner', () => {
    expect(parseTymmThemePage('<html><body>Bakım çalışması</body></html>')).toBeNull()
    expect(parseTymmCoursePage('<html></html>').unitUrls).toEqual([])
  })
})
