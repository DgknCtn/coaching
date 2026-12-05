import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// FONKSİYON BÖLGESİ VERİTABANIYLA AYNI (İnceleme raporu B1, 05.12.2026).
//
// Supabase projesi eu-central-1 (Frankfurt). Vercel fonksiyonları varsayılan
// olarak iad1'de (ABD doğu) koşuyordu: öğretmen sayfası 19-26 veritabanı
// turu yapıyor ve her tur Atlantik'i iki kez geçiyordu (~2 sn TTFB;
// canlıda x-vercel-id: fra1::iad1::…). fra1 = Frankfurt.
describe('vercel.json', () => {
  it('fonksiyonlar Frankfurt bölgesinde (Supabase eu-central-1 ile aynı)', () => {
    const cfg = JSON.parse(readFileSync(join(process.cwd(), 'vercel.json'), 'utf8')) as { regions?: string[] }
    expect(cfg.regions).toEqual(['fra1'])
  })
})
