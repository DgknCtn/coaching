import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'

// DENETİM 2026-11 · Y-03 — güvenlik düzeltmesi içeren TABAN sürümler.
// Kurulu sürüm bunların altına inerse (kilit dosyası geri alınırsa,
// aralık gevşetilirse) bilinen açık geri gelir. npm audit CI'da yalnız
// kritik seviyede kapı tutuyor; bu test yüksek ve orta düzeltmeleri de
// sabitler.
const TABAN: Record<string, { min: string; neden: string }> = {
  next: { min: '15.5.29', neden: 'görsel optimizasyon RCE, Server Actions DoS, Edge çerez sızıntısı' },
  zod: { min: '4.6.6', neden: 'büyük koleksiyon doğrulamasında bellek tüketimi' },
  nodemailer: { min: '10.1.4', neden: 'addressparser ile alıcı enjeksiyonu' },
}

function installed(pkg: string): string {
  // Çalışma alanlarında (F0) paketler depo köküne toplanır; kurulu sürüm
  // Node'un çözümlediği yerden okunur.
  return JSON.parse(readFileSync(require.resolve(`${pkg}/package.json`, { paths: [process.cwd()] }), 'utf8')).version
}

function atLeast(v: string, min: string): boolean {
  const a = v.split('-')[0].split('.').map(Number)
  const b = min.split('.').map(Number)
  for (let i = 0; i < 3; i++) {
    if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0)
  }
  return true
}

describe('güvenlik taban sürümleri (Y-03)', () => {
  it.each(Object.entries(TABAN))('%s ≥ taban', (pkg, { min, neden }) => {
    const v = installed(pkg)
    expect(atLeast(v, min), `${pkg} ${v} < ${min} (${neden})`).toBe(true)
  })
  it('karşılaştırma doğru', () => {
    expect(atLeast('15.5.27', '15.5.29')).toBe(false)
    expect(atLeast('15.5.29', '15.5.29')).toBe(true)
    expect(atLeast('4.10.0', '4.6.6')).toBe(true)
    expect(atLeast('10.0.12', '10.1.4')).toBe(false)
  })
})
