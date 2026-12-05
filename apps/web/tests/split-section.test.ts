import { describe, expect, it } from 'vitest'
import { readRepo } from './helpers/repo'

// İz Revize 3.0 · Ekran 5 (175): bölme geçmişi KAYBETMEZ. Sayfa satırları
// silinmez, taşınır; ödev ve onaylar sayfaya bağlı olduğu için yerinde kalır.
describe('175 · bölümü sayfa aralığına bölme', () => {
  const sql = readRepo('supabase/migrations/175_split_section_by_pages.sql')
  const fn = sql.slice(sql.indexOf('CREATE OR REPLACE FUNCTION public.split_section_by_pages'), sql.indexOf('CREATE OR REPLACE FUNCTION public.section_split_preview'))
  it('sayfa satırı silinmez, kimliği değişmeden taşınır', () => {
    expect(fn).not.toMatch(/DELETE FROM public\.book_tests/)
    expect(fn).toMatch(/UPDATE public\.book_tests\s+SET section_id = v_new/)
  })
  it('ödev kalemlerindeki bölüm kopyası ve Kaynak Planı seçimi güncellenir', () => {
    expect(fn).toMatch(/UPDATE public\.homework_items hi\s+SET section_id = v_new/)
    expect(fn).toMatch(/UPDATE public\.student_book_targets t/)
    expect(fn).not.toMatch(/test_completions/)
  })
  it('yalnız sayfa kitabında; kapsama boşluksuz ve çakışmasız; tek seviye', () => {
    expect(fn).toMatch(/IF v_tracking IS DISTINCT FROM 'page' THEN/)
    expect(fn).toMatch(/IF v_start <> v_expect THEN/)
    expect(fn).toMatch(/IF v_expect - 1 <> v_max THEN/)
    expect(fn).toMatch(/Alt bölüm yeniden bölünemez/)
  })
  it('alt bölüm eşlemesi izli yazılır (173: source=split); ana bölümünki kaldırılır', () => {
    expect(fn).toMatch(/public\.current_profile_id\(\), 'split'/)
    expect(fn).toMatch(/DELETE FROM public\.book_section_topics WHERE section_id = p_section_id/)
  })
  it('add_book_subsection yasağına dokunulmaz (061/076)', () => {
    expect(sql).not.toMatch(/FUNCTION public\.add_book_subsection/)
  })
})
