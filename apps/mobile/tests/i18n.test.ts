import { t, tn } from '@/i18n'
import { tr } from '@/i18n/tr'

test('anahtar metni döndürür', () => {
  expect(t('common.retry')).toBe('Yeniden dene')
  expect(t('error.title')).toBe(tr.error.title)
})

test('sayılı metin Türkçe biçimle', () => {
  expect(tn('count.homework', 1)).toBe('1 ödev')
  expect(tn('count.student', 1250)).toBe('1.250 öğrenci')
})

test('sözlükte boş metin yok', () => {
  const walk = (node: unknown): string[] =>
    typeof node === 'string' ? [node] : Object.values(node as object).flatMap(walk)
  for (const s of walk(tr)) expect(s.trim().length).toBeGreaterThan(0)
})
