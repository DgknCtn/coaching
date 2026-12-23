import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import { TERMS } from '@iz/shared/terms'
import { REPO_ROOT } from './helpers/repo'

// Bir ekranın tek adı olur (web-ux-plan §7.3). Eski ad ekranda, uyarıda ya da
// yardım metninde kalırsa kullanıcı aynı şeyi iki ayrı şey sanır.
const ESKI = /\bDashboard(?=['<\s,])|Koruma [Hh]avuz|Kaynak [Pp]lan|Akademik [Aa]kış|Tekrar havuzu|Öğretmen Hafıza|[Dd]urum bildirimi bekleyen/
const KOKLER = ['apps/web/app', 'apps/web/components', 'apps/web/lib', 'apps/mobile/src', 'packages/shared/src']

const yorumsuz = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, '')).replace(/(^|[^:])\/\/.*$/gm, '$1')

describe('terimler', () => {
  it('eski adlar hiçbir ekran metninde geçmez', () => {
    const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', ...KOKLER], { cwd: REPO_ROOT, encoding: 'utf8' })
      .split('\n')
      .filter(f => /\.tsx?$/.test(f) && !/\.test\./.test(f))
    const hits = files.flatMap(f => {
      let src: string
      try {
        src = readFileSync(join(REPO_ROOT, f), 'utf8')
      } catch {
        return [] // silinmiş ama henüz commit edilmemiş dosya
      }
      return yorumsuz(src).split('\n').flatMap((l, i) => (ESKI.test(l) ? [`${f}:${i + 1} ${l.trim().slice(0, 80)}`] : []))
    })
    expect(hits).toEqual([])
  })
  it('sözlük', () => {
    expect(TERMS).toMatchObject({ today: 'Bugün', tasks: 'Onaylar ve görevler', forgotten: 'Unutulan konular', bookPlan: 'Kitap planı', topicFlow: 'Konu akışı', privateNotes: 'Özel notlarım', unreachable: 'Haber alınamayan' })
  })
})
