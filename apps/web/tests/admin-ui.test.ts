import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// YÖNETİM ARAYÜZÜ: düzen kararları geri kaymasın.
const root = join(__dirname, '../app/admin')
const read = (f: string) => readFileSync(join(root, f), 'utf8')
const pages = (readdirSync(root, { recursive: true }) as string[]).filter(f => f.endsWith('page.tsx'))

describe('yönetim arayüzü', () => {
  it.each(pages.filter(f => read(f).includes('<KpiCard')))('%s: sayılar tek şeritte (KpiGroup)', f => {
    expect(read(f)).toContain('<KpiGroup')
    expect(read(f)).not.toContain('MetricTiles')
  })

  it('bağlantı olan düğmeler yerel düğme sayılmaz (Base UI uyarısı)', () => {
    const shared = ['shared/empty-state.tsx', 'admin/blog-post-form.tsx'].map(f => join(root, '../../components', f))
    for (const f of [...pages.map(p => join(root, p)), ...shared]) {
      for (const tag of readFileSync(f, 'utf8').split('<Button').slice(1)) {
        const render = tag.indexOf('render={<Link')
        if (render >= 0 && render < 160) expect(tag.slice(0, render), f).toContain('nativeButton={false}')
      }
    }
  })

  it('müşteri sayfasında geri dönüşü zor işlemler en altta, günlük olanlardan ayrı', () => {
    const src = read('calisma-alanlari/[workspaceId]/page.tsx')
    const daily = src.indexOf('part="daily"')
    const danger = src.indexOf('part="danger"')
    expect(daily).toBeGreaterThan(0)
    expect(danger).toBeGreaterThan(src.indexOf('Kullanım'))
    expect(danger).toBeGreaterThan(daily)
  })

  it('güvenlikte kayıtlar ve şüpheli hareket grafiklerden önce', () => {
    const src = read('guvenlik/page.tsx')
    expect(src.indexOf('title="Şüpheli hareket"')).toBeLessThan(src.indexOf('title="Son 30 gün"'))
    expect(src.indexOf('title="Giriş kayıtları"')).toBeLessThan(src.indexOf('title="Son 30 gün"'))
  })
})
