import { describe, expect, it } from 'vitest'
import {
  DEFAULT_PACKAGES, packageForStudents, packagePriceKurus, parsePackageRows, parsePurchaseState, parseProductId, productId, yearlySavingPercent,
} from '../src/license-packages'

describe('paketler', () => {
  it('5, 10 ve 20 öğrenci; aylık ve yıllık', () => {
    expect(DEFAULT_PACKAGES.map(p => p.studentLimit)).toEqual([5, 10, 20])
    expect(packagePriceKurus(DEFAULT_PACKAGES[0], 1)).toBe(475_000)
    expect(packagePriceKurus(DEFAULT_PACKAGES[1], 12)).toBe(7_020_000)
  })

  it('öğrencilerin sığdığı en küçük paketi önerir, sığmıyorsa null', () => {
    expect(packageForStudents(DEFAULT_PACKAGES, 0)?.studentLimit).toBe(5)
    expect(packageForStudents(DEFAULT_PACKAGES, 5)?.studentLimit).toBe(5)
    expect(packageForStudents(DEFAULT_PACKAGES, 6)?.studentLimit).toBe(10)
    expect(packageForStudents(DEFAULT_PACKAGES, 21)).toBeNull()
  })

  it('yıllık kazanç aşağı yuvarlanır', () => {
    expect(yearlySavingPercent(DEFAULT_PACKAGES[0])).toBe(35)
    expect(yearlySavingPercent({ studentLimit: 5, monthlyKurus: 100, yearlyKurus: 1200 })).toBe(0)
  })
})

describe('mağaza ürün kimliği', () => {
  it('gidiş dönüş aynı', () => {
    expect(productId(5, 1)).toBe('iz_5_aylik')
    expect(productId(20, 12)).toBe('iz_20_yillik')
    expect(parseProductId('iz_20_yillik')).toEqual({ studentLimit: 20, months: 12 })
  })
  it('Google temel plan eki yok sayılır, yabancı ürün reddedilir', () => {
    expect(parseProductId('iz_5_aylik:aylik')).toEqual({ studentLimit: 5, months: 1 })
    expect(parseProductId('baska_5_aylik')).toBeNull()
    expect(parseProductId('iz_0_aylik')).toBeNull()
  })
})

describe('satırları okuma', () => {
  it('sıralar; bozuk satırda tümünü reddeder', () => {
    const rows = [{ student_limit: 10, monthly_kurus: '900', yearly_kurus: 9000 }, { student_limit: 5, monthly_kurus: 500, yearly_kurus: 5000 }]
    expect(parsePackageRows(rows)?.map(p => p.studentLimit)).toEqual([5, 10])
    expect(parsePackageRows([...rows, { student_limit: 20, monthly_kurus: null, yearly_kurus: 1 }])).toBeNull()
    expect(parsePackageRows([])).toBeNull()
  })
  it('satın alma durumu', () => {
    expect(parsePurchaseState(null)).toBeNull()
    expect(parsePurchaseState({
      plan: 'licensed', student_limit: 10, active_students: 7, trial_ends_at: null, license_ends_at: '2027-01-01T00:00:00Z',
      partner_discount: null, store: { store: 'app_store', student_count: 10, months: 1, expires_at: '2027-01-01T00:00:00Z', will_renew: true },
    })).toEqual({
      plan: 'licensed', studentLimit: 10, activeStudents: 7, trialEndsAt: null, licenseEndsAt: '2027-01-01T00:00:00Z',
      partnerDiscount: null, store: { store: 'app_store', studentLimit: 10, months: 1, expiresAt: '2027-01-01T00:00:00Z', willRenew: true },
    })
  })
})
