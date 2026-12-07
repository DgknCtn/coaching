import { describe, expect, it } from 'vitest'
import { readRepo } from './helpers/repo'

// RESMÎ MÜFREDAT (186+): katalog herkesin okuduğu, yalnız yöneticinin
// gerekçeyle yazdığı, silinmeyen (pasife alınan) bir ağaç.
const sql = readRepo('supabase/migrations/186_tymm_catalogue.sql')

describe('186 müfredat kataloğu', () => {
  it('üç tablo RLS açık; yazma yetkisi kimsede yok, okuma oturumlu kullanıcıda', () => {
    for (const t of ['curriculum_courses', 'curriculum_themes', 'curriculum_outcomes']) {
      expect(sql).toMatch(new RegExp(`ALTER TABLE public\\.${t} ENABLE ROW LEVEL SECURITY`))
    }
    expect(sql).toMatch(/REVOKE ALL ON public\.curriculum_courses, public\.curriculum_themes, public\.curriculum_outcomes\s+FROM PUBLIC, anon, authenticated;/)
    expect(sql).toMatch(/GRANT SELECT ON public\.curriculum_courses, public\.curriculum_themes, public\.curriculum_outcomes\s+TO authenticated, service_role;/)
  })

  it('silme yok: FK RESTRICT, kaldırılan düğüm pasife alınır', () => {
    expect(sql).not.toMatch(/ON DELETE CASCADE/)
    expect(sql).toMatch(/SET active = FALSE/)
  })

  it('yönetici fonksiyonu yetki, gerekçe ve kayıt ister; kod temaya ait olmalı', () => {
    const fn = sql.slice(sql.indexOf('FUNCTION public.admin_save_curriculum_course'))
    expect(fn).toMatch(/is_platform_admin\(\)/)
    expect(fn).toMatch(/require_admin_reason\(p_reason\)/)
    expect(fn).toMatch(/record_admin_action\(\s*'curriculum\.save'/)
    expect(fn).toMatch(/bu temaya ait değil/)
  })

  it('tohum yöneticinin girdiğini ezmez', () => {
    const seed = sql.slice(sql.indexOf('-- Tohum'))
    expect((seed.match(/ON CONFLICT[^;]*DO NOTHING/g) ?? []).length).toBe(3)
    for (const c of ['MAT.10.1.1', 'MAT.10.1.2', 'MAT.10.1.3', 'MAT.10.1.4']) expect(seed).toContain(c)
  })
})

const m187 = readRepo('supabase/migrations/187_book_section_curriculum.sql')
const m069 = readRepo('supabase/migrations/069_book_library.sql')
const m175 = readRepo('supabase/migrations/175_split_section_by_pages.sql')
const fnBody = (sql: string, name: string) => {
  const a = sql.indexOf(`CREATE OR REPLACE FUNCTION public.${name}(`)
  return sql.slice(a, sql.indexOf('$fn$;', a))
}

describe('187 kitap sayfası → müfredat', () => {
  it('bölüm başına tek düğüm; tema zorunlu, çıktı isteğe bağlı; doğrudan yazma yok', () => {
    expect(m187).toMatch(/section_id\s+UUID PRIMARY KEY REFERENCES public\.book_sections\(id\) ON DELETE CASCADE/)
    expect(m187).toMatch(/theme_id\s+UUID NOT NULL/)
    expect(m187).toMatch(/REVOKE ALL ON public\.book_section_curriculum FROM PUBLIC, anon, authenticated;/)
    expect(m187).toMatch(/GRANT SELECT ON public\.book_section_curriculum TO authenticated, service_role;/)
  })

  it('yazma RPC rol denetler ve çıktının temaya ait olduğunu doğrular', () => {
    const fn = fnBody(m187, 'set_section_curriculum')
    expect(fn).toMatch(/has_workspace_role\(v_ws, ARRAY\['owner', 'teacher'\]\)/)
    expect(fn).toMatch(/_check_curriculum_node/)
  })

  it('_copy_book_tree 069 gövdesinin aynısı + eşleme kopyası; istemciye kapalı', () => {
    const before = fnBody(m069, '_copy_book_tree')
    const after = fnBody(m187, '_copy_book_tree')
    const stripped = after.replace(/\n    -- Müfredat eşlemesi \(187\)[\s\S]*?ON CONFLICT \(section_id\) DO NOTHING;\n\n/g, '\n')
    expect(stripped).toBe(before)
    expect((after.match(/INSERT INTO public\.book_section_curriculum/g) ?? []).length).toBe(2)
    expect(m187).toMatch(/REVOKE ALL ON FUNCTION public\._copy_book_tree\([^)]*\) FROM PUBLIC, anon, authenticated;/)
  })

  it('split_section_by_pages 175 gövdesinin aynısı + parça düğümü', () => {
    const before = fnBody(m175, 'split_section_by_pages')
    const after = fnBody(m187, 'split_section_by_pages')
    const stripped = after.replace(/\n    -- Müfredat \(187\)[\s\S]*?END IF;\n/, '')
    expect(stripped).toBe(before)
  })
})
