import { describe, expect, it } from 'vitest'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

// YÜKLEME SINIRI MENÜYÜ SİLMEMELİ (İnceleme raporu F1, 05.12.2026).
//
// Next'te loading.tsx, AYNI klasördeki layout'un İÇİNE sarılır. Rol
// layout'ları (sol menü + üst bar) teacher/, student/, parent/ altında;
// app/(dashboard)/loading.tsx onların ÜSTÜNDE kaldığı için her gezinmede
// menü de skeleton'a dönüyordu. Yükleme durumu her rolün kendi klasöründe
// olmalı, grubun kökünde olmamalı.

const APP = join(process.cwd(), 'app/(dashboard)')

describe('panel yükleme sınırları', () => {
  it('grubun kökünde loading.tsx yok', () => {
    expect(existsSync(join(APP, 'loading.tsx'))).toBe(false)
  })
  it.each(['teacher', 'student', 'parent'])('%s kendi layout ve loading dosyasına sahip', role => {
    expect(existsSync(join(APP, role, 'layout.tsx'))).toBe(true)
    expect(existsSync(join(APP, role, 'loading.tsx'))).toBe(true)
  })
})
