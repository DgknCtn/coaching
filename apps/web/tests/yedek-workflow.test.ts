import { describe, expect, it } from 'vitest'
import { readRepo } from './helpers/repo'

// GECE YEDEĞİ — 17 Aralık 2026'da bulunan hata: temizlik adımı yaşı
// release'in `createdAt`'inden ölçüyordu; GitHub'da bu, etiketin işaret
// ettiği COMMIT'in tarihidir (yedek deposunda tek commit, 26 Eylül). Her
// yeni yedek oluşturulduğu koşuda siliniyordu, iş yine "başarılı"ydı.
const wf = readRepo('.github/workflows/yedek.yml')
const cleanup = wf.slice(wf.indexOf('30 günden eski yedekleri sil'), wf.indexOf('Bugünün yedeği depoda mı'))

describe('yedek iş akışı', () => {
  it('yaş yayın anından (publishedAt) ölçülür, commit tarihinden (createdAt) değil', () => {
    expect(cleanup).toMatch(/--json tagName,publishedAt/)
    expect(cleanup).not.toMatch(/--json[^\n]*createdAt/)
  })

  it('bu koşunun yedeği temizlikte asla silinmez', () => {
    expect(cleanup).toMatch(/BUGUN="yedek-\$\(date -u \+%F\)"/)
    expect(cleanup).toMatch(/\[ "\$\{etiket\}" = "\$\{BUGUN\}" \] && continue/)
  })

  it('yükleme ve temizlikten SONRA bugünün yedeği doğrulanır; depo gizli olmalı', () => {
    const verify = wf.slice(wf.indexOf('Bugünün yedeği depoda mı'), wf.indexOf('- name: Özet'))
    expect(wf.indexOf('Bugünün yedeği depoda mı')).toBeGreaterThan(wf.indexOf('30 günden eski yedekleri sil'))
    expect(verify).toMatch(/gh release view "\$\{ETIKET\}"/)
    expect(verify).toMatch(/exit 1/)
    expect(verify).toMatch(/!= "PRIVATE"/)
  })
})
