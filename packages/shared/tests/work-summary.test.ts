import { describe, expect, it } from 'vitest'
import { countWithSuffix, overdueSentence, summarizeBatch, summarizeWork, workSentence, type WorkItem } from '../src/work-summary'

// ORTAK İŞ ÖZETİ (web-ux-plan §2.0): aynı ödeve bakan öğretmen, öğrenci ve
// veli aynı cümleyi okur. Örnek, planın kendi örneğidir.

const NOW = new Date('2026-12-22T12:00:00+03:00')
const items = (count: number, over: Partial<WorkItem> = {}): WorkItem[] =>
  Array.from({ length: count }, () => ({ status: 'pending', dueDate: '2026-12-18', trackingMode: 'page', ...over }))
const sentence = (list: WorkItem[]) => workSentence(summarizeWork(list, NOW))

const PLAN_EXAMPLE = [...items(5, { status: 'pending_approval' }), ...items(19)]

describe('summarizeWork', () => {
  it('planın örneği: 5 sayfa onayda, 19 sayfa gecikmiş', () => {
    expect(summarizeWork(PLAN_EXAMPLE, NOW)).toEqual({
      total: 24,
      approved: 0,
      submitted: 5,
      overdue: 19,
      upcoming: 0,
      unit: 'page',
      approvedPercent: 0,
      submittedPercent: 21,
    })
  })

  it('yüzde yalnız onaylananı sayar; gönderilen ayrı durur', () => {
    const s = summarizeWork([...items(6, { status: 'completed' }), ...items(3, { status: 'pending_approval' }), ...items(3)], NOW)
    expect([s.approvedPercent, s.submittedPercent]).toEqual([50, 25])
  })

  it('iki pay yuvarlanınca çubuk 100’ü aşmaz', () => {
    const s = summarizeWork([...items(1, { status: 'completed' }), ...items(199, { status: 'pending_approval' })], NOW)
    expect(s.approvedPercent + s.submittedPercent).toBeLessThanOrEqual(100)
  })

  it('iptal edilen iş hiç sayılmaz', () => {
    expect(summarizeWork([...items(2), ...items(9, { status: 'cancelled' })], NOW).total).toBe(2)
  })

  it('teslim gününün tamamı kullanılabilir: bugün biten iş gecikmiş değildir', () => {
    const s = summarizeWork(items(4, { dueDate: '2026-12-22' }), NOW)
    expect([s.overdue, s.upcoming]).toEqual([0, 4])
  })

  it('test ve sayfa karışıksa birim "çalışma" olur', () => {
    const s = summarizeWork([...items(1), ...items(1, { trackingMode: 'test' })], NOW)
    expect(s.unit).toBeNull()
    expect(workSentence(s)).toBe('2 çalışmanın hepsi gecikti.')
  })
})

describe('workSentence', () => {
  it('planın cümlesi', () => {
    expect(sentence(PLAN_EXAMPLE)).toBe("24 sayfanın 5'i gönderildi, onay bekliyor. 19 sayfa gecikti.")
  })

  it.each<[string, WorkItem[]]>([
    ['24 sayfanın hepsi tamamlandı.', items(24, { status: 'completed' })],
    ['24 sayfanın hepsi gönderildi, onay bekliyor.', items(24, { status: 'pending_approval' })],
    ['24 sayfanın hepsi gecikti.', items(24)],
    ['24 sayfa yapılacak.', items(24, { dueDate: '2026-12-28' })],
    ['1 sayfa gecikti.', items(1)],
    ['1 test gönderildi, onay bekliyor.', items(1, { status: 'pending_approval', trackingMode: 'test' })],
    [
      "10 testin 6'sı tamamlandı, 4'ü gönderildi, onay bekliyor.",
      [...items(6, { status: 'completed', trackingMode: 'test' }), ...items(4, { status: 'pending_approval', trackingMode: 'test' })],
    ],
    ["12 sayfanın 9'u tamamlandı. 3 sayfa yapılacak.", [...items(9, { status: 'completed' }), ...items(3, { dueDate: '2026-12-28' })]],
    ["12 sayfanın 2'si gecikti, 10'u yapılacak.", [...items(2), ...items(10, { dueDate: '2026-12-28' })]],
    [
      "20 sayfanın 5'i tamamlandı. 5 sayfa gecikti, 10 sayfa yapılacak.",
      [...items(5, { status: 'completed' }), ...items(5), ...items(10, { dueDate: '2026-12-28' })],
    ],
  ])('%s', (expected, list) => {
    expect(sentence(list)).toBe(expected)
  })

  it('iş yoksa cümle de yok', () => {
    expect(sentence([])).toBeNull()
  })
})

describe('summarizeBatch', () => {
  it('sorgu satırından: teslim günü ödevde, birim kitapta (nesne ya da dizi)', () => {
    const s = summarizeBatch(
      {
        due_date: '2026-12-19',
        homework_items: [
          { status: 'pending_approval', books: { tracking_mode: 'page' } },
          { status: 'pending', books: [{ tracking_mode: 'page' }] },
          { status: 'cancelled', books: null },
        ],
      },
      NOW
    )
    expect(workSentence(s)).toBe("2 sayfanın 1'i gönderildi, onay bekliyor. 1 sayfa gecikti.")
  })
  it('kalemi okunamayan ödevde iş yok', () => {
    expect(summarizeBatch({ due_date: null, homework_items: null }, NOW).total).toBe(0)
  })
})

describe('overdueSentence (V2)', () => {
  it('ne kadar geciktiğini ödevin adıyla söyler', () => {
    expect(overdueSentence({ name: 'Biyoloji', count: 19, unit: 'page', days: 4 })).toBe(
      'Biyoloji ödevinin 19 sayfası 4 gündür gecikiyor.'
    )
  })
  it('birimin iyelik eki doğru', () => {
    const of = (unit: string | null) => overdueSentence({ name: 'Fizik', count: 2, unit, days: 1 })
    expect([of('test'), of('section'), of('step'), of('trial'), of(null)]).toEqual([
      'Fizik ödevinin 2 testi 1 gündür gecikiyor.',
      'Fizik ödevinin 2 bölümü 1 gündür gecikiyor.',
      'Fizik ödevinin 2 adımı 1 gündür gecikiyor.',
      'Fizik ödevinin 2 denemesi 1 gündür gecikiyor.',
      'Fizik ödevinin 2 çalışması 1 gündür gecikiyor.',
    ])
  })
})

describe('countWithSuffix: sayının okunuşuna uyan ek', () => {
  it.each([
    [0, "0'ı"], [1, "1'i"], [2, "2'si"], [3, "3'ü"], [4, "4'ü"], [5, "5'i"], [6, "6'sı"], [7, "7'si"], [8, "8'i"], [9, "9'u"],
    [10, "10'u"], [20, "20'si"], [30, "30'u"], [40, "40'ı"], [50, "50'si"], [60, "60'ı"], [70, "70'i"], [80, "80'i"], [90, "90'ı"],
    [100, "100'ü"], [119, "119'u"], [260, "260'ı"], [1000, "1.000'i"], [1300, "1.300'ü"], [1002, "1.002'si"],
  ])('%i → %s', (n, expected) => {
    expect(countWithSuffix(n)).toBe(expected)
  })
})
