import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { FAQS } from '@/components/marketing/faq-section'

// DENETİM 2026-11 · O-08: SSS, tek öğrencinin "Ayarlar > Veri"den silme
// talebiyle silinebildiğini söylüyordu; o ekran yalnız çalışma alanının
// tamamını silme talebi sunuyor. Tek öğrenci arşivlenip arşivden kalıcı
// siliniyor. Test, SSS'deki her adımın ekranda aynı adla durduğunu ve
// eski yanlış vaadin geri gelmediğini doğrular.

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
const answer = FAQS.find(f => f.q === 'Hesabımı ve verilerimi silebilir miyim?')?.a ?? ''

describe('SSS · silme cevabı ekranla aynı', () => {
  it('soru duruyor', () => {
    expect(answer).not.toBe('')
  })

  it('çalışma alanı silme yolu ve bekleme süresi ekrandakiyle aynı', () => {
    expect(answer).toMatch(/Ayarlar > Hesap ve veri > Veri işlemleri/)
    const settings = read('app/(dashboard)/teacher/ayarlar/page.tsx')
    expect(settings).toMatch(/title="Hesap ve veri"/)
    expect(settings).toMatch(/Veri işlemleri/)
    expect(answer).toMatch(/30 gün bekler/)
    expect(read('app/(dashboard)/teacher/ayarlar/veri/page.tsx')).toMatch(/30 günlük bekleme/)
  })

  it('Veri ekranı tek öğrenci silme talebi sunmuyor; SSS de öyle demiyor', () => {
    // Silme talebi web ve mobil için ortak serviste (F5).
    const actions = readFileSync(join(process.cwd(), '../../packages/shared/src/services/teacher-settings.ts'), 'utf8')
    expect(read('app/(dashboard)/teacher/ayarlar/veri/actions.ts')).toMatch(/requestWorkspaceDeletion/)
    expect(actions).toMatch(/p_scope: 'workspace'/)
    expect(actions).not.toMatch(/p_scope: 'student'/)
    expect(answer).not.toMatch(/Veri bölümünden[^.]*tek bir öğrenci/)
  })

  it('tek öğrenci yolu: düzenle > Arşivle, sonra Öğrenciler > Arşiv > kalıcı sil', () => {
    expect(answer).toMatch(/düzenleme sayfasından arşivler/)
    expect(answer).toMatch(/Öğrenciler > Arşiv sekmesinden adını yazarak kalıcı olarak silersiniz/)
    expect(read('app/(dashboard)/teacher/students/[studentId]/edit/archive-student-card.tsx')).toMatch(/confirmLabel="Arşivle"/)
    expect(read('app/(dashboard)/teacher/students/page.tsx')).toMatch(/label: 'Arşiv'/)
    const archived = read('app/(dashboard)/teacher/students/archived-students.tsx')
    expect(archived).toMatch(/kalıcı olarak silinsin mi\?/)
    // Adı yazarak onay, RPC'de de denetleniyor (134).
    expect(read('app/(dashboard)/teacher/students/actions.ts')).toMatch(/purgeStudentAction\(studentId: string, confirmName: string\)/)
  })
})
