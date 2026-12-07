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
