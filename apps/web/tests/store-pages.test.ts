import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { readRepo } from './helpers/repo'
import { isPublicPath } from '@/lib/route-access'

// MAĞAZA ZORUNLU SAYFALARI VE HESAP SİLME (F7 · docs/mobile-plan.md §4).
const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')

describe('mağaza sayfaları', () => {
  it('hesap silme ve destek sayfaları oturumsuz açılır (Play URL alanları)', () => {
    expect(isPublicPath('/hesap-silme')).toBe(true)
    expect(isPublicPath('/destek-mobil')).toBe(true)
  })
  it('hesap silme sayfası üç rolü ve giriş yapamayanı anlatıyor', () => {
    const page = read('app/hesap-silme/page.tsx')
    for (const s of ['Öğrenci', 'Veli', 'Öğretmen', 'Giriş yapamıyorsanız', '30 günlük bekleme penceresi']) expect(page).toContain(s)
  })
  it('mağaza sayfalarında satış ifadesi yok (3.1.1)', () => {
    for (const p of ['app/hesap-silme/page.tsx', 'app/destek-mobil/page.tsx']) {
      expect(read(p)).not.toMatch(/fiyat|₺|satın al|abonelik|\/iade|mesafeli-satis/i)
    }
  })
  it('gizlilik metninde mobil bölümü ve uygulama içi silme yolu var', () => {
    const privacy = read('app/gizlilik/page.tsx')
    expect(privacy).toMatch(/Mobil uygulama/)
    expect(privacy).toMatch(/Hesap › Hesabımı sil/)
    expect(privacy).toMatch(/bildirim anahtarı/)
  })
})

describe('172 · kendi hesabını silme talebi', () => {
  const sql = readRepo('supabase/migrations/172_member_account_deletion.sql')
  it('talep sahibi oturumdan; sahip kapsam dışı; anon kapalı', () => {
    expect(sql).toMatch(/v_me +UUID := public\.current_profile_id\(\)/)
    expect(sql).toMatch(/IF v_role = 'owner' THEN/)
    expect(sql).toMatch(/REVOKE ALL ON FUNCTION public\.request_own_account_deletion\(UUID, TEXT\) FROM PUBLIC, anon;/)
  })
  it('iptal yalnız talebi açanın', () => {
    expect(sql).toMatch(/requested_by_profile_id = public\.current_profile_id\(\)/)
  })
})
