import { describe, expect, it } from 'vitest'
import { parseMarkdown, type Block, type Inline } from '@/lib/blog-markdown'
import { readRepo } from './helpers/repo'

// S4-2 (06.12.2026): blog taslakları tohum dosyası. Hepsi taslak, hiçbiri
// kendiliğinden yayına çıkmaz; içerik sitenin markdown alt kümesinde.
const sql = readRepo('supabase/seed/blog_taslaklari.sql')
const bodies = [...sql.matchAll(/\$md\$([\s\S]*?)\$md\$/g)].map(m => m[1])

const texts = (inl: Inline[]): string[] =>
  inl.flatMap(i => (i.kind === 'text' || i.kind === 'code' ? [i.value] : 'children' in i ? texts(i.children) : []))
const blockTexts = (b: Block): string[] =>
  b.kind === 'list' ? b.items.flatMap(texts) : b.kind === 'codeBlock' ? [b.value] : texts(b.children)

describe('blog taslakları', () => {
  it('sekiz yazı, hepsi taslak, tekrar çalıştırma güvenli', () => {
    expect(bodies).toHaveLength(8)
    expect([...sql.matchAll(/INSERT INTO public\.blog_posts/g)]).toHaveLength(8)
    expect([...sql.matchAll(/ON CONFLICT \(slug\) DO NOTHING;/g)]).toHaveLength(8)
    expect(sql).not.toMatch(/'published'/)
  })

  it.each(bodies.map((b, i) => [i + 1, b] as const))('%i. yazı desteklenen sözdiziminde', (_, body) => {
    const blocks = parseMarkdown(body)
    expect(blocks.some(b => b.kind === 'heading')).toBe(true)
    const all = blocks.flatMap(blockTexts).join('\n')
    // Reddedilen bağlantı ham metin olarak kalır; tek '#' başlık ve tablo yok.
    expect(all).not.toMatch(/\]\(/)
    expect(body).not.toMatch(/^# /m)
    expect(body).not.toMatch(/^\|/m)
  })

  it('her yazıda ürüne tek ve site içi bir bağlantı', () => {
    for (const body of bodies) expect(body).toMatch(/\]\(\/register\)/)
  })
})
