import { describe, expect, it } from 'vitest'
import { activationFor, type ActivationWorkspace } from '@/lib/activation-emails'
import { activationEmail } from '@/lib/email-templates'
import { readRepo } from './helpers/repo'

// S3-4 (06.12.2026): deneme haftasında, alanın durumuna göre bir sonraki adım.
const NOW = new Date('2026-12-10T09:00:00+03:00')
const daysAgo = (d: number) => new Date(NOW.getTime() - d * 86_400_000).toISOString()
const ws = (o: Partial<ActivationWorkspace>): ActivationWorkspace => ({
  workspaceId: 'w1', plan: 'trial', status: 'active', isLibrary: false,
  createdAt: daysAgo(1), students: 0, homeworkBatches: 0, parentLinks: 0, ...o,
})

describe('aktivasyon iletisi seçimi', () => {
  it('ilk gün (açıldığı gün) ileti yok', () => {
    expect(activationFor(ws({ createdAt: NOW.toISOString() }), NOW)).toBeNull()
  })

  it('1. gün öğrenci yoksa: ilk öğrencini ekle', () => {
    expect(activationFor(ws({}), NOW)).toEqual({ kind: 'activation_student', dedupeKey: 'activation_student:w1' })
  })

  it('öğrenci var ödev yok: 1. gün bekler, 2. gün ilk ödev', () => {
    expect(activationFor(ws({ students: 2 }), NOW)).toBeNull()
    expect(activationFor(ws({ students: 2, createdAt: daysAgo(2) }), NOW)?.kind).toBe('activation_homework')
  })

  it('ödev var veli yok: 3. gün veli bağlantısı', () => {
    expect(activationFor(ws({ students: 1, homeworkBatches: 1, createdAt: daysAgo(2) }), NOW)).toBeNull()
    expect(activationFor(ws({ students: 1, homeworkBatches: 1, createdAt: daysAgo(3) }), NOW)?.kind).toBe('activation_parent')
  })

  it('bütün adımlar tamamsa ileti yok', () => {
    expect(activationFor(ws({ students: 1, homeworkBatches: 1, parentLinks: 1, createdAt: daysAgo(4) }), NOW)).toBeNull()
  })

  it('ilk haftanın dışında, lisanslı, askıda ve kütüphane alanında sessiz', () => {
    expect(activationFor(ws({ createdAt: daysAgo(8) }), NOW)).toBeNull()
    expect(activationFor(ws({ plan: 'licensed' }), NOW)).toBeNull()
    expect(activationFor(ws({ status: 'suspended' }), NOW)).toBeNull()
    expect(activationFor(ws({ isLibrary: true }), NOW)).toBeNull()
  })

  it('tekillik anahtarında gün yok: her tür alan başına bir kez', () => {
    const a = activationFor(ws({}), NOW)!
    const b = activationFor(ws({ createdAt: daysAgo(3) }), NOW)!
    expect(a.dedupeKey).toBe(b.dedupeKey)
  })
})

describe('aktivasyon şablonları', () => {
  it.each(['activation_student', 'activation_homework', 'activation_parent'] as const)('%s: konu, bağlantı ve kapatma notu', (kind) => {
    const e = activationEmail({ kind, teacherName: 'Ayşe Yılmaz' })
    expect(e.subject.length).toBeGreaterThan(5)
    expect(e.text).toContain('Merhaba Ayşe,')
    expect(e.text).toContain('/teacher/')
    expect(e.text).toContain('Hatırlatmaları Ayarlar sayfasından kapatabilirsin')
  })
})

describe('cron bağlantısı', () => {
  const cron = readRepo('apps/web/app/api/cron/hatirlatmalar/route.ts')
  it('deneme hatırlatması alan alan aynı gün aktivasyon iletisi almaz', () => {
    expect(cron).toMatch(/!reminded\.has\(ws\.id\)/)
  })
  it('e-posta tercihine ve ortak günlük tavana uyar', () => {
    expect(cron).toMatch(/activations[\s\S]*email_notifications !== false[\s\S]*GUNLUK_TAVAN - plan\.length/)
  })
  it('sayılar okunamazsa o gün atlanır (yanlış "öğrenci ekle" gitmez)', () => {
    expect(cron).toMatch(/aktivasyon sayıları okunamadı; bugün atlanıyor/)
  })
})
