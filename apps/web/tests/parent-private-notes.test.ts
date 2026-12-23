import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { REPO_ROOT } from './helpers/repo'

// P5 GİZLİLİK (mobile-app-plan §7, §20 P5 "RLS testi: özel notlar
// görünmez"). Veli ve öğrenci; öğretmenin notlarını, öğrencinin kendi
// özel notlarını ve ders kaydındaki plan notu / iptal nedenini OKUYAMAZ.
//
// 193 ÖNCESİ AÇIK: students_select ve service_sessions_read_self satırı
// veliye açıyordu; aynı satırdaki `students.notes`, `service_sessions.note`
// ve `cancel_reason` PostgREST'ten doğrudan okunabiliyordu. 193 metni
// öğretmene özel yan tablolara taşır (tetikleyiciyle).

const DIR = join(REPO_ROOT, 'supabase/migrations')
const files = readdirSync(DIR).filter(f => f.endsWith('.sql')).sort()
const read = (f: string) => readFileSync(join(DIR, f), 'utf8')
const SQL_193 = read('193_teacher_private_notes.sql')

/** Veliye/öğrenciye HİÇ açılmaması gereken tablolar. */
const TEACHER_ONLY = ['academic_notes', 'student_teacher_notes', 'service_session_notes', 'student_teacher_profiles']
/** Öğrencinin kendine özel; veliye açılmamalı. */
const STUDENT_PRIVATE = ['student_day_notes', 'homework_item_notes', 'student_personal_items']

/** Bir tabloya ait CREATE POLICY gövdeleri (dosya adıyla). */
function policies(table: string): { file: string; body: string }[] {
  const out: { file: string; body: string }[] = []
  for (const f of files) {
    for (const m of read(f).matchAll(/CREATE\s+POLICY\s+"?\w+"?\s+ON\s+public\.(\w+)\b([\s\S]*?);/gi)) {
      if (m[1] === table) out.push({ file: f, body: m[2] })
    }
  }
  return out
}

describe('veli/öğrenci özel notları okuyamaz (P5)', () => {
  it('tarama gerçekten politika buluyor (boş tarama hiçbir şey kanıtlamaz)', () => {
    expect(policies('academic_notes').length).toBeGreaterThan(0)
    expect(policies('student_teacher_notes').length).toBeGreaterThan(0)
    expect(policies('service_session_notes').length).toBeGreaterThan(0)
  })

  it.each(TEACHER_ONLY)('%s: veli ya da öğrenci kapısı yok', table => {
    const open = policies(table).filter(p => /is_parent_of_student|is_student_self|parent_student_links/i.test(p.body))
    expect(open.map(p => p.file), `${table} veli/öğrenciye açılmış`).toEqual([])
  })

  it.each(STUDENT_PRIVATE)('%s: veli kapısı yok', table => {
    const open = policies(table).filter(p => /is_parent_of_student|parent_student_links/i.test(p.body))
    expect(open.map(p => p.file), `${table} veliye açılmış`).toEqual([])
  })

  it('yan tablolar yalnız owner/teacher(/assistant okuma) rolüne açık', () => {
    for (const t of ['student_teacher_notes', 'service_session_notes', 'student_teacher_profiles']) {
      for (const p of policies(t)) {
        expect(p.body).toMatch(/my_workspace_ids\(ARRAY\['owner'::text, 'teacher'::text/)
        expect(p.body).not.toMatch(/'student'|'parent'/)
      }
    }
  })
})

describe('193 · metin ana satırda KALMAZ (tetikleyici)', () => {
  it('students.notes her yazımda yan tabloya taşınır ve NULL\'a çekilir', () => {
    expect(SQL_193).toMatch(/BEFORE INSERT OR UPDATE OF notes ON public\.students/)
    expect(SQL_193).toMatch(/NEW\.notes := NULL/)
    // Mevcut veri taşınır ve temizlenir.
    expect(SQL_193).toMatch(/UPDATE public\.students SET notes = NULL WHERE notes IS NOT NULL/)
  })

  it('ders notu ve iptal nedeni ayrı tetikleyicilerle (NULL anlamı sütuna göre)', () => {
    expect(SQL_193).toMatch(/BEFORE INSERT ON public\.service_sessions[\s\S]*?_service_sessions_move_notes\('insert'\)/)
    expect(SQL_193).toMatch(/BEFORE UPDATE OF note ON public\.service_sessions[\s\S]*?_service_sessions_move_notes\('note'\)/)
    expect(SQL_193).toMatch(/BEFORE UPDATE OF cancel_reason ON public\.service_sessions[\s\S]*?_service_sessions_move_notes\('cancel_reason'\)/)
    expect(SQL_193).toMatch(/UPDATE public\.service_sessions SET note = NULL, cancel_reason = NULL/)
  })

  it('tetikleyici fonksiyonları doğrudan çağrılamaz', () => {
    for (const fn of ['_students_move_teacher_note', '_service_sessions_move_notes']) {
      expect(SQL_193).toMatch(new RegExp(`REVOKE ALL ON FUNCTION public\\.${fn}\\(\\) FROM PUBLIC, anon, authenticated`))
      expect(SQL_193).not.toMatch(new RegExp(`GRANT EXECUTE ON FUNCTION public\\.${fn}`))
    }
  })
})

describe('görünüm notu yan tablodan alır (security_invoker → veliye NULL)', () => {
  // En son tanım geçerli: 193 ve sonrası bu görünümü yeniden tanımlıyorsa
  // not/iptal nedeni yine yan tablodan gelmeli.
  const defs = files
    .filter(f => f >= '193')
    .flatMap(f => [...read(f).matchAll(/CREATE OR REPLACE VIEW public\.student_service_session_view([\s\S]*?);/g)].map(m => m[1]))
  const latest = defs.at(-1) ?? ''

  it('son tanım bulundu ve security_invoker', () => {
    expect(latest).toMatch(/security_invoker = true/)
  })

  it('note ve cancel_reason ana tablodan değil yan tablodan', () => {
    expect(latest).toMatch(/LEFT JOIN public\.service_session_notes sn\s+ON sn\.session_id = ss\.id/)
    expect(latest).toMatch(/\bsn\.note\b/)
    expect(latest).toMatch(/\bsn\.cancel_reason\b/)
    expect(latest).not.toMatch(/\bss\.note\b/)
    expect(latest).not.toMatch(/\bss\.cancel_reason\b/)
  })
})

describe('veli kodu özel sütun seçmez', () => {
  const PARENT_CODE = [
    'packages/shared/src/loaders/parent-overview.ts',
    'apps/mobile/src/parent/queries.ts',
  ]
  it.each(PARENT_CODE)('%s', f => {
    const src = readFileSync(join(REPO_ROOT, f), 'utf8')
    for (const sel of src.matchAll(/\.select\(\s*['`]([^'`]*)['`]/g)) {
      expect(sel[1], `${f}: ${sel[1]}`).not.toMatch(/\b(notes|note|cancel_reason|solution_note|teacher_note)\b/)
    }
    expect(src).not.toMatch(/academic_notes|student_teacher_notes|service_session_notes|student_day_notes|homework_item_notes/)
  })

  it("parent_notes (veliye açık not, 200): veli yalnız okur, öğrenci hiç görmez, yazan yalnız owner/teacher", () => {
    const all = policies('parent_notes')
    const parent = all.filter(p => /is_parent_of_student/i.test(p.body))
    expect(parent.length).toBe(1)
    expect(parent[0].body).toMatch(/FOR\s+SELECT/i)
    expect(all.filter(p => /is_student_self/i.test(p.body))).toEqual([])
    // profiles.id oturum kimliği (auth.uid) DEĞİLDİR; yanlış karşılaştırma her yazımı reddeder.
    expect(all.find(p => /FOR\s+INSERT/i.test(p.body))?.body).toMatch(/author_profile_id = \(SELECT public\.current_profile_id\(\)\)/)
    for (const p of all.filter(p => !/FOR\s+SELECT/i.test(p.body))) expect(p.body).toMatch(/my_workspace_ids\(ARRAY\['owner'::text, 'teacher'::text\]\)/)
  })
})
