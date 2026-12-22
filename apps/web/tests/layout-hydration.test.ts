import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'

// DÜZENİN İÇİNDE SAYFA, HTML ÖĞESİNİN DOĞRUDAN ÇOCUĞU OLMAZ (React #418).
// Neden: components/shared/page-slot.tsx.

const layouts = (readdirSync('app', { recursive: true }) as string[])
  .filter(f => f.endsWith('layout.tsx') && existsSync(join('app', dirname(f), 'error.tsx')))

describe('hata ekranı olan düzenler', () => {
  it('üç panelin düzeni bulundu', () => {
    expect(layouts.filter(f => /\(dashboard\)/.test(f))).toHaveLength(3)
  })
  it.each(layouts)('%s sayfayı PageSlot içinde çizer', file => {
    const code = readFileSync(join('app', file), 'utf8')
    expect(code.match(/\{children\}/g)).toHaveLength(1)
    expect(code).toContain('<PageSlot>{children}</PageSlot>')
  })
  // Sunucu bileşeni çıktıda eriyip kaybolur; araya hiçbir şey girmemiş olur.
  it('PageSlot istemci bileşenidir', () => {
    expect(readFileSync('components/shared/page-slot.tsx', 'utf8')).toMatch(/^'use client'/)
  })
})
