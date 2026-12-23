import { describe, expect, it } from 'vitest'
import type { WorkspaceRow } from '@iz/shared/admin/types'
import { SIGNUP_SOURCES } from '@/lib/signup-source'
import { SIGNUP_LABEL, ctaRows, mobileDemo } from '@/lib/admin/counter-labels'
import { matches } from '@/lib/admin/search'
import { customerView } from '@/lib/admin/customer-view'

const now = Date.now()
const at = (days: number) => new Date(now + days * 86_400_000).toISOString()
const row = (id: string, r: Partial<WorkspaceRow>) =>
  ({ workspace_id: id, status: 'active', plan: 'trial', created_at: at(-60), trial_ends_at: at(60), license_ends_at: null, active_students: 3, pending_order_kurus: 0, teacher_last_login_at: at(-1), ...r }) as WorkspaceRow
const ids = (rows: WorkspaceRow[]) => rows.map(r => r.workspace_id)

describe('müşteri görünümleri', () => {
  it('süresi yaklaşan: en yakın üstte; dolmuş, uzak ve askıda olan yok', () => {
    const rows = [row('10', { trial_ends_at: at(9.5) }), row('2', { plan: 'licensed', license_ends_at: at(1.5) }), row('dolmus', { trial_ends_at: at(-1) }), row('uzak', {}), row('askida', { status: 'suspended', trial_ends_at: at(1) })]
    expect(ids(customerView(rows, 'bitiyor', now))).toEqual(['2', '10'])
  })
  it('sessiz: öğrencisi olup 7 gündür girilmeyen, hiç girilmeyen dahil', () => {
    const rows = [row('az', { teacher_last_login_at: at(-8), active_students: 1 }), row('cok', { teacher_last_login_at: null, active_students: 9 }), row('bos', { teacher_last_login_at: null, active_students: 0 }), row('aktif', {})]
    expect(ids(customerView(rows, 'sessiz', now))).toEqual(['cok', 'az'])
  })
  it('ödemesi yarım ve yeni', () => {
    const rows = [row('a', { pending_order_kurus: 5 }), row('b', { pending_order_kurus: 9, created_at: at(-2) }), row('c', { created_at: at(-1) })]
    expect(ids(customerView(rows, 'odeme', now))).toEqual(['b', 'a'])
    expect(ids(customerView(rows, 'yeni', now))).toEqual(['c', 'b'])
  })
})

describe('pazarlama sayaçları', () => {
  const ctas = { 'mobil-student-basla': 10, 'mobil-student-bitti': 4, 'mobil-student-gec': 3, 'mobil-parent-basla': 12, 'demo-odev': 2, yeni: 7 }
  it('uygulama denemesi rol başına tek satır', () => {
    expect(mobileDemo(ctas)).toEqual([
      { role: 'Veli', started: 12, skipped: 0, finished: 0 },
      { role: 'Öğrenci', started: 10, skipped: 3, finished: 4 },
    ])
  })
  it('her kayıt kaynağının okunur adı var', () => {
    expect(SIGNUP_SOURCES.filter(k => !SIGNUP_LABEL[k])).toEqual([])
  })
  it('diğer tıklamalar okunur adla; bilinmeyen anahtar kaybolmaz', () => {
    expect(ctaRows(ctas)).toEqual([['yeni', 7], ['Site denemesi: ödevi verdi', 2]])
  })
})

describe('panel araması', () => {
  it('Türkçe harfe takılmaz, sözcüklerin hepsini ister', () => {
    expect(matches('ISIK odeme', 'Ödeme sorunu', 'Işık Koçluk')).toBe(true)
    expect(matches('ışık fatura', 'Ödeme sorunu', 'Işık Koçluk', null)).toBe(false)
  })
})
