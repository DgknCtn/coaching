import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { studiedDay, studiedDayLabel } from '@/lib/studied-day'
import { selectedInSection } from '@/lib/section-selection'

// İz Revize 2.0.1 §1 ve §2.

const sql = readFileSync('supabase/migrations/162_contact_date_rules.sql', 'utf8')

describe('§2 son temas tarihi — migration 162', () => {
  it('elle tamamlamada gün: verilmediyse LEAST(bugün, teslim günü)', () => {
    expect(sql).toMatch(/studied_on = COALESCE\(p_studied_on, LEAST\(v_today, hb\.due_date\)\)/)
    // tamamlama kaydı kalemin gününü taşır
    expect(sql).toMatch(/NOW\(\), v_profile_id, u\.studied_on,/)
  })
  it('teslimde gün boşsa o gün yazılır (bütün teslim yolları)', () => {
    expect(sql).toMatch(/NEW\.status = 'pending_approval'[\s\S]*NEW\.studied_on IS NULL[\s\S]*NEW\.studied_on := public\.today_local\(\)/)
    expect(sql).toMatch(/BEFORE UPDATE OF status ON public\.homework_items/)
  })
  it('onay ekranı gün düzeltme: yetki, yalnız onay bekleyen, ileri tarih yok', () => {
    const fn = sql.slice(sql.indexOf('FUNCTION public.set_homework_items_studied_on'))
    expect(fn).toMatch(/has_workspace_role\(hi\.workspace_id, ARRAY\['owner', 'teacher'\]\)/)
    expect(fn).toMatch(/hi\.status = 'pending_approval'/)
    expect(fn).toMatch(/p_date > public\.today_local\(\)/)
    expect(sql).toMatch(/GRANT EXECUTE ON FUNCTION public\.set_homework_items_studied_on\(UUID\[\], DATE\) TO authenticated/)
  })
  it('geçmiş düzeltme yalnız WHERE ile ve yalnız türetilebilen kayıtlarda', () => {
    const updates = sql.split(/\nUPDATE /).slice(1)
    expect(updates.length).toBe(3)
    for (const u of updates) expect(u).toMatch(/\bWHERE\b/)
    expect(sql).toMatch(/AND tc\.source = 'teacher_manual'[\s\S]*AND hi\.submitted_at IS NULL[\s\S]*tc\.studied_on > hb\.due_date/)
  })
})

describe('§2 çalışma günü etiketi', () => {
  it('öğrencinin günü önce; yoksa gönderim günü (İstanbul)', () => {
    expect(studiedDay('2026-11-25', '2026-11-27T10:00:00Z')).toBe('2026-11-25')
    expect(studiedDay(null, '2026-11-27T22:30:00Z')).toBe('2026-11-28')
    expect(studiedDay(null, null)).toBeNull()
    expect(studiedDayLabel('2026-11-25')).toBe('Çalışma günü: 25 Kas')
  })
})

describe('§1 bölüm içi seçim', () => {
  it('yalnız bu bölümün seçili birimleri', () => {
    const section = { tests: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] }
    expect(selectedInSection(section, new Set(['b', 'c', 'x']))).toEqual(['b', 'c'])
    expect(selectedInSection(section, new Set())).toEqual([])
  })
})
