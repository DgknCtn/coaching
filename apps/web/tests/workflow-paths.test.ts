import { describe, expect, it } from 'vitest'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { REPO_ROOT } from './helpers/repo'

// İŞ AKIŞLARINDAKİ DOSYA YOLLARI GERÇEKTEN VAR MI?
//
// 30.11.2026: monorepo taşıması (F0) scripts/ klasörünü apps/web altına
// aldı; gece yedeği iş akışı `bash scripts/yedek/denetim-testi.sh` diye
// kökte aramaya devam etti ve 5 gece üst üste "dosya yok" ile düştü.
// Her `scripts/...` yolu, ADIMIN çalıştığı dizinde bulunmalı: adımda
// working-directory varsa orada, yoksa depo kökünde.

const WORKFLOWS = join(REPO_ROOT, '.github/workflows')

describe('iş akışlarındaki betik yolları', () => {
  const files = readdirSync(WORKFLOWS).filter(f => /\.ya?ml$/.test(f))
  it.each(files)('%s', name => {
    const yml = readFileSync(join(WORKFLOWS, name), 'utf8')
    // Adımlar "- name:" / "- uses:" ile başlar; her adımın kendi dizini.
    const steps = yml.split(/\n\s*- (?=name:|uses:|run:)/)
    const missing: string[] = []
    for (const step of steps) {
      const dir = /working-directory:\s*([\w./-]+)/.exec(step)?.[1] ?? '.'
      for (const m of step.matchAll(/(?<![\w/.-])(scripts\/[\w./-]+\.(?:sh|mjs|js|ts|md))/g)) {
        if (!existsSync(join(REPO_ROOT, dir, m[1]))) missing.push(`${dir}/${m[1]}`)
      }
    }
    expect(missing, `${name}: adımın dizininde bulunmayan yol`).toEqual([])
  })
})
