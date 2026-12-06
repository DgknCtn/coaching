import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { REPO_ROOT } from './helpers/repo'

// HER TABLO RLS'Lİ (İnceleme raporu §5.3, 06.12.2026).
//
// Canlı izolasyon testi (tenant-isolation) yalnız listesindeki tablolara
// bakar; listeye eklenmeyen yeni bir tablo hiç denetlenmezdi. Bu test
// migration'lardan tablo listesini ÇIKARIR: public şemada açılan her
// tablo, aynı ya da sonraki bir migration'da RLS'yi açmış olmalı.
// RLS'siz tablo, PostgREST üzerinden anon/authenticated'a doğrudan açık
// demektir.

const DIR = join(REPO_ROOT, 'supabase/migrations')
const strip = (s: string) => s.replace(/--[^\n]*/g, '')

function scan() {
  const created = new Map<string, string>()
  const rls = new Set<string>()
  const dropped = new Set<string>()
  for (const f of readdirSync(DIR).filter(f => f.endsWith('.sql')).sort()) {
    const sql = strip(readFileSync(join(DIR, f), 'utf8'))
    for (const m of sql.matchAll(/CREATE TABLE (?:IF NOT EXISTS )?(?:public\.)?([a-z_0-9]+)/gi)) {
      if (!created.has(m[1])) created.set(m[1], f)
    }
    for (const m of sql.matchAll(/ALTER TABLE (?:IF EXISTS )?(?:ONLY )?(?:public\.)?([a-z_0-9]+)\s+ENABLE ROW LEVEL SECURITY/gi)) rls.add(m[1])
    for (const m of sql.matchAll(/DROP TABLE (?:IF EXISTS )?(?:public\.)?([a-z_0-9]+)/gi)) dropped.add(m[1])
  }
  return { created, rls, dropped }
}

describe('RLS kapsamı', () => {
  const { created, rls, dropped } = scan()

  it('tablo listesi migration\'lardan çıkarıldı (boş tarama hiçbir şey kanıtlamaz)', () => {
    expect(created.size).toBeGreaterThan(80)
    expect(created.has('student_mock_exams')).toBe(true)
  })

  it('her tablo RLS\'yi açıyor', () => {
    const missing = [...created].filter(([t]) => !rls.has(t) && !dropped.has(t)).map(([t, f]) => `${t} (${f})`)
    expect(missing, `RLS açılmamış tablolar: ${missing.join(', ')}. ALTER TABLE ... ENABLE ROW LEVEL SECURITY ekleyin.`).toEqual([])
  })
})
