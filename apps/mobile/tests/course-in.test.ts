import { courseIn } from '@/student/course-in'

// Yazıdaki dersi bulma: "+" sayfası ve soru girişi aynı kuralı kullanır.
const courses = [
  { id: 'tm', name: 'TYT Matematik' },
  { id: 'am', name: 'AYT Matematik' },
  { id: 'g', name: 'TYT Geometri' },
]

test('dersin tam adı geçiyorsa o ders', () => {
  expect(courseIn('AYT Matematik Soru Bankası', courses)).toBe('am')
  expect(courseIn('tyt matematik 20 soru', courses)).toBe('tm')
})

test('yalnız ders adı geçiyorsa ve tek ders uyuyorsa o ders', () => {
  expect(courseIn('geometri 45 dk', courses)).toBe('g')
})

test('birden çok ders uyuyorsa seçim öğrencinin', () => {
  expect(courseIn('matematik tekrar', courses)).toBeNull()
  expect(courseIn('kitap oku', courses)).toBeNull()
})
