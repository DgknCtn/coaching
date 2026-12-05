import { describe, expect, it } from 'vitest'
import { readRepo } from './helpers/repo'

// İnceleme raporu B3 (179): durum motoru ve "Süresi Geçen" yalnız son 30
// günün gecikmesini sayar; eskiler ayrı ve silinmeden kapatılabilir.
describe('179 · eski gecikmeler', () => {
  const sql = readRepo('supabase/migrations/179_stale_overdue.sql')
  it('overdue_items son 30 gün; stale_overdue_items ayrı sütun, sona eklendi', () => {
    expect(sql).toMatch(/COUNT\(hi\.id\) FILTER \(WHERE hb\.due_date >= public\.today_local\(\) - 30\)\s+AS overdue_items/)
    expect(sql).toMatch(/AS stale_overdue_items\nFROM/)
  })
  it('toplu kapatma silmez: release_homework_items (gerekçeli) ve denetim kaydı', () => {
    expect(sql).not.toMatch(/DELETE FROM public\.homework_items/)
    expect(sql).toMatch(/public\.release_homework_items\(v_ids, 'Eski gecikme/)
    expect(sql).toMatch(/'homework\.close_stale'/)
    expect(sql).toMatch(/SECURITY INVOKER/)
  })
})
