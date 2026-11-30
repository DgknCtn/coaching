import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { readRepo } from './helpers/repo'

// YAPAY ZEKÂ BİLGİLENDİRMESİ (Apple 5.1.2(i), KVKK · 167).
//
// AI özeti veriyi üçüncü taraf bir sağlayıcıya gönderiyor. Üç şey birlikte
// doğru kalmalı: (1) gizlilik metni sağlayıcıyı ve giden veriyi adıyla
// söyler, (2) ekran ilk kullanımdan önce aynı bilgiyle açık onay ister,
// (3) sunucu onay yoksa hiçbir veri okumadan ve kota düşmeden reddeder.
// Sağlayıcı değişirse (gateway.ts) metinler de değişmek zorunda.

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
const plain = (s: string) => s.replace(/\{' '\}/g, ' ').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ')

const gateway = read('lib/ai/gateway.ts')
const privacy = plain(read('app/gizlilik/page.tsx'))
const panelSrc = read('app/(dashboard)/teacher/students/[studentId]/report/ai-summary-panel.tsx')
const panel = plain(panelSrc)
// Özet mantığı web eylemi ve mobil uç için ortak çekirdekte.
const action = read('lib/ai/summary-core.ts')

describe('AI özeti · açık bilgilendirme', () => {
  it('sağlayıcı kodla aynı: Vercel AI Gateway + Anthropic', () => {
    expect(gateway).toMatch(/ai-gateway\.vercel\.sh/)
    expect(gateway).toMatch(/DEFAULT_MODEL = 'anthropic\//)
    for (const text of [privacy, panel]) {
      expect(text).toMatch(/Vercel AI Gateway aracılığıyla Anthropic \(Claude\) modeline/)
      expect(text).toMatch(/adı, mesajları ve (öğretmenin )?notlar(ı|ınız) gönderilmez/)
    }
  })

  it('gizlilik metni açık onaydan söz ediyor', () => {
    expect(privacy).toMatch(/Yapay zekâ özetleri \(isteğe bağlı\)/)
    expect(privacy).toMatch(/açık onayını ister/)
  })

  it('panel onaylanmadan özet düğmelerini kapatıyor', () => {
    expect(panelSrc).toMatch(/disabled=\{pending \|\| !accepted\}/)
    expect(panel).toMatch(/Anladım, onaylıyorum/)
  })

  it('sunucu onayı veri okumadan ve kotadan ÖNCE denetliyor', () => {
    const fn = action.slice(action.indexOf('export async function generateStudentSummary('))
    const consent = fn.indexOf('hasAiConsent(supabase')
    expect(consent).toBeGreaterThan(-1)
    expect(consent).toBeLessThan(fn.indexOf(".from('students')"))
    expect(consent).toBeLessThan(fn.indexOf("rpc('consume_ai_quota'"))
    expect(consent).toBeLessThan(fn.indexOf('generateText('))
  })

  it('167 onayı yalnız kişinin kendi profiline yazıyor, anon kapalı', () => {
    const sql = readRepo('supabase/migrations/167_ai_disclosure_consent.sql')
    expect(sql).toMatch(/WHERE id = public\.current_profile_id\(\)/)
    expect(sql).toMatch(/REVOKE ALL ON FUNCTION public\.accept_ai_disclosure\(\) FROM PUBLIC, anon;/)
    expect(sql).not.toMatch(/GRANT[^;]*accept_ai_disclosure[^;]*\banon\b/)
  })
})
