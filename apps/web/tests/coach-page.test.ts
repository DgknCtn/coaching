import { describe, expect, it, vi } from 'vitest'
import { loadOwnCoachPage, saveCoachPage, validateCoachPage, validateLead } from '@/lib/coach-page'
import { isPublicPath } from '@/lib/route-access'

const page = { slug: 'ayse-yilmaz', displayName: 'Ayşe Yılmaz', headline: 'YKS matematik koçu', about: 'On yıldır öğrencilerle çalışıyorum.', tags: 'TYT, AYT , TYT', city: 'İzmir', online: true, published: true }
const lead = { name: 'Elif Kaya', phone: '0532 000 00 00', applicant: 'parent', grade: '11. sınıf', note: '', consent: true, website: '' }

describe('koç tanıtım sayfası · doğrulama', () => {
  it('etiketler ayrılır, tekrar düşer', () => {
    expect(validateCoachPage(page)).toMatchObject({ value: { slug: 'ayse-yilmaz', tags: ['TYT', 'AYT'], city: 'İzmir' } })
  })
  it('adres boşsa addan üretilir', () => {
    expect(validateCoachPage({ ...page, slug: '' })).toMatchObject({ value: { slug: 'ayse-yilmaz' } })
  })
  it('ayrılmış adres, uzun metin ve boş ad kabul edilmez', () => {
    expect(validateCoachPage({ ...page, slug: 'destek' })).toHaveProperty('error')
    expect(validateCoachPage({ ...page, about: 'a'.repeat(1501) })).toHaveProperty('error')
    expect(validateCoachPage({ ...page, displayName: ' ' })).toHaveProperty('error')
  })
  it('yayınlamak için tanıtım yazısı gerekir; taslak yazısız kaydedilir', () => {
    expect(validateCoachPage({ ...page, about: '' })).toHaveProperty('error')
    expect(validateCoachPage({ ...page, about: '', published: false })).toHaveProperty('value')
  })
})

describe('ön görüşme isteği · doğrulama', () => {
  it('geçerli istek', () => expect(validateLead(lead)).toMatchObject({ value: { name: 'Elif Kaya', applicant: 'parent' } }))
  it('onay, telefon, kim olduğu zorunlu', () => {
    expect(validateLead({ ...lead, consent: false })).toHaveProperty('error')
    expect(validateLead({ ...lead, phone: '12' })).toHaveProperty('error')
    expect(validateLead({ ...lead, applicant: 'child' })).toHaveProperty('error')
  })
  it('gizli alanı dolduran bot sessizce elenir', () => expect(validateLead({ ...lead, website: 'x' })).toEqual({ bot: true }))
})

describe('kayıt', () => {
  const db = (result: unknown) => {
    const chain: Record<string, unknown> = {}
    for (const k of ['select', 'eq']) chain[k] = () => chain
    chain.maybeSingle = async () => result
    chain.upsert = vi.fn(async () => result)
    return { from: () => chain } as never
  }
  const ctx = { workspaceId: 'w', profileId: 'p' }
  it('tablo yoksa bölüm gizlenir, hata sayılmaz', async () => {
    expect(await loadOwnCoachPage(db({ data: null, error: { code: 'PGRST205', message: 'x' } }), ctx)).toEqual({ available: false, page: null })
    expect(await loadOwnCoachPage(db({ data: null, error: null }), ctx)).toEqual({ available: true, page: null })
  })
  it('başkasının adresi: anlaşılır hata', async () => {
    expect(await saveCoachPage(db({ error: { code: '23505', message: 'dup' } }), ctx, page)).toEqual({ error: 'Bu adres kullanılıyor. Başka bir adres deneyin.' })
  })
})

it('sayfa oturumsuz açılır; alt yollar açılmaz', () => {
  expect(isPublicPath('/koc/ayse-yilmaz')).toBe(true)
  expect(isPublicPath('/koc')).toBe(false)
  expect(isPublicPath('/koc/ayse/duzenle')).toBe(false)
  expect(isPublicPath('/teacher/tanitim')).toBe(false)
})
