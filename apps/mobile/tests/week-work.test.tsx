import { fireEvent, render, screen } from '@testing-library/react-native'
import { weekCard, weekDays, weekTask, weekWork } from './helpers-week'

const mockComplete = jest.fn()
const mockUndo = jest.fn()
const mockMove = jest.fn()
const mockItemNote = jest.fn()
const mockTaskDone = jest.fn()
const mockMinutes = jest.fn()
const mockTick = jest.fn()
const mockTaskMove = jest.fn()
jest.mock('@/student/haftam-queries', () => ({
  useCompleteCard: () => ({ mutate: mockComplete, isPending: false }),
  useUndoCard: () => ({ mutate: mockUndo, isPending: false }),
  useMoveCard: () => ({ mutate: mockMove, isPending: false }),
  useTaskDone: () => ({ mutate: mockTaskDone, isPending: false }),
  useChecklistItem: () => ({ mutate: mockTick, isPending: false }),
  useTaskMinutes: () => ({ mutate: mockMinutes, isPending: false }),
  useMoveTask: () => ({ mutate: mockTaskMove, isPending: false }),
  useDeleteOwnTask: () => ({ mutate: jest.fn(), isPending: false }),
  useItemNote: () => ({ mutate: mockItemNote, isPending: false }),
}))
const mockPush = jest.fn()
jest.mock('expo-router', () => ({ router: { push: (r: unknown) => mockPush(r) } }))
let mockPending = new Set<string>()
jest.mock('@/student/use-student', () => ({ useStudent: () => ({ data: { studentId: 'stu-1', workspaceId: 'w' } }) }))
jest.mock('@/student/outbox-sync', () => ({ usePendingWorkIds: () => mockPending }))
import { TaskSheet, WorkSheet } from '@/student/week-sheets'
import { WeekTask, WeekWork } from '@/student/week-work'

beforeEach(() => {
  jest.clearAllMocks()
  mockPending = new Set()
})

// Web Haftam kartıyla aynı kurallar (R8 §8-§11).
describe('haftanın çalışması', () => {
  test('çevrimdışı kuyruktaki kart bitmiş görünür, "gönderilecek" der, tekrar işaretlenemez', async () => {
    mockPending = new Set(['1'])
    await render(<WeekWork card={weekCard()} onOpen={jest.fn()} />)
    expect(screen.getByText('İnternet gelince gönderilecek')).toBeTruthy()
    expect(screen.getByRole('checkbox').props.accessibilityState).toMatchObject({ checked: true, disabled: true })
    await fireEvent.press(screen.getByRole('checkbox'))
    expect(mockComplete).not.toHaveBeenCalled()
  })

  test('daire kartın bütün kalemlerini teslim eder; bitince haber verir', async () => {
    const onDone = jest.fn()
    await render(<WeekWork card={weekCard()} onOpen={jest.fn()} onDone={onDone} />)
    await fireEvent.press(screen.getByRole('checkbox'))
    expect(mockComplete).toHaveBeenCalledWith({ ids: ['1', '2'], label: 'Limit Kitabı Test 1-2' }, { onSuccess: onDone })
  })

  test('biten kartın dairesi geri alır', async () => {
    await render(<WeekWork card={weekCard({ submitted: true })} onOpen={jest.fn()} />)
    await fireEvent.press(screen.getByRole('checkbox'))
    expect(mockUndo).toHaveBeenCalledWith(['1', '2'])
  })

  test('onaylanan kartın dairesi kapalı', async () => {
    await render(<WeekWork card={weekCard({ submitted: true, approved: true })} onOpen={jest.fn()} />)
    expect(screen.getByRole('checkbox').props.accessibilityState.disabled).toBe(true)
    expect(screen.getByText('Öğretmenin onayladı')).toBeTruthy()
  })

  test('iade: "Tekrar bak" ve öğretmenin notu; "red" dili yok', async () => {
    const works = [weekWork('1', { teacherNote: 'Son soruları tekrar çöz.' }), weekWork('2')]
    await render(<WeekWork card={weekCard({ hasReturned: true, works })} onOpen={jest.fn()} />)
    expect(screen.getByText('Tekrar bak')).toBeTruthy()
    expect(screen.getByText('Son soruları tekrar çöz.')).toBeTruthy()
    expect(screen.queryByText(/reddedildi|red/i)).toBeNull()
  })

  test('karta dokununca ayrıntı açılır; ders adı yazılı', async () => {
    const onOpen = jest.fn()
    await render(<WeekWork card={weekCard()} onOpen={onOpen} />)
    expect(screen.getByText('Matematik')).toBeTruthy()
    await fireEvent.press(screen.getByRole('button', { name: /Limit Kitabı, Türev · Test 1-2/ }))
    expect(onOpen).toHaveBeenCalledTimes(1)
  })
})

describe('akademik görev', () => {
  test('görevin dairesi görevi bitirir', async () => {
    const onDone = jest.fn()
    await render(<WeekTask task={weekTask()} onOpen={jest.fn()} onDone={onDone} />)
    await fireEvent.press(screen.getByRole('checkbox'))
    expect(mockTaskDone).toHaveBeenCalledWith({ id: 't1', done: true }, { onSuccess: onDone })
  })

  test('kontrol listesi ve süre hedefinde daire yok; ilerleme yazılı', async () => {
    const checklist = [
      { id: 'a', title: 'Harita', done: true },
      { id: 'b', title: 'Tablo', done: false },
    ]
    const { rerender } = await render(<WeekTask task={weekTask({ kind: 'checklist', checklist })} onOpen={jest.fn()} />)
    expect(screen.queryByRole('checkbox')).toBeNull()
    expect(screen.getByText('1/2 madde')).toBeTruthy()
    await rerender(<WeekTask task={weekTask({ kind: 'sure', targetMinutes: 60, doneMinutes: 20 })} onOpen={jest.fn()} />)
    expect(screen.getByText('20/60 dk')).toBeTruthy()
  })
})

describe('çalışmanın ayrıntı sayfası', () => {
  const sheet = (extra = {}, currentDate: string | null = '2026-12-01') => (
    <WorkSheet card={weekCard(extra)} days={weekDays} today="2026-12-01" currentDate={currentDate} onClose={jest.fn()} />
  )

  test('"Bitirdim" teslim eder, "Geri al" geri alır, onaylanınca ikisi de yok', async () => {
    const { rerender } = await render(sheet())
    await fireEvent.press(screen.getByRole('button', { name: 'Bitirdim' }))
    expect(mockComplete.mock.calls[0][0]).toEqual({ ids: ['1', '2'], label: 'Limit Kitabı Test 1-2' })
    await rerender(sheet({ submitted: true }))
    await fireEvent.press(screen.getByRole('button', { name: 'Geri al' }))
    expect(mockUndo).toHaveBeenCalledWith(['1', '2'])
    await rerender(sheet({ submitted: true, approved: true }))
    expect(screen.queryByRole('button', { name: 'Geri al' })).toBeNull()
    expect(screen.queryByRole('radio')).toBeNull()
  })

  test('internet bekleyen kart gönderilene kadar geri alınamaz', async () => {
    mockPending = new Set(['1', '2'])
    await render(sheet({ submitted: true }))
    expect(screen.queryByRole('button', { name: 'Geri al' })).toBeNull()
    expect(screen.getByText('İnternet gelince gönderilecek')).toBeTruthy()
  })

  test('günü değiştir ve plandan çıkar', async () => {
    await render(sheet())
    await fireEvent.press(screen.getByRole('radio', { name: 'Çarşamba' }))
    expect(mockMove).toHaveBeenCalledWith({ ids: ['1', '2'], date: '2026-12-02' })
    await fireEvent.press(screen.getByRole('radio', { name: 'Günsüz' }))
    expect(mockMove).toHaveBeenLastCalledWith({ ids: ['1', '2'], date: null })
  })

  // Tek dokunuş yeter: iş yeni gününe gider, sayfa onu görmeye izin verir.
  test('gün seçilince sayfa kapanır; yazılmakta olan not varsa kapanmaz', async () => {
    const onClose = jest.fn()
    await render(<WorkSheet card={weekCard({ works: [weekWork('1')] })} currentDate="2026-12-01" days={weekDays} today="2026-12-01" onClose={onClose} />)
    await fireEvent.changeText(screen.getByLabelText('Notun'), 'İşlem hatası yaptım')
    await fireEvent.press(screen.getByRole('radio', { name: 'Çarşamba' }))
    expect(onClose).not.toHaveBeenCalled()
    await fireEvent.changeText(screen.getByLabelText('Notun'), '')
    await fireEvent.press(screen.getByRole('radio', { name: 'Günsüz' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  test('tek çalışmalık kartta not; boşaltmak da kaydedilir (boş = sil)', async () => {
    await render(sheet({ works: [weekWork('1', { note: 'Eski not' })] }))
    await fireEvent.changeText(screen.getByLabelText('Notun'), '')
    await fireEvent.press(screen.getByRole('button', { name: 'Notu kaydet' }))
    expect(mockItemNote.mock.calls[0][0]).toEqual({ id: '1', text: '' })
  })

  test('soru sayısı: Soru Takibim kitabın dersi ve adıyla açılır', async () => {
    await render(sheet())
    await fireEvent.press(screen.getByRole('button', { name: /Soru sayını gir/ }))
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/soru', params: { ders: 'Matematik', kaynak: 'Limit Kitabı' } })
  })
})

describe('görevin ayrıntı sayfası', () => {
  test('kontrol listesi maddeleri işaretlenir', async () => {
    const checklist = [{ id: 'a', title: 'Harita', done: false }]
    await render(<TaskSheet task={weekTask({ kind: 'checklist', checklist })} days={weekDays} today="2026-12-01" onClose={jest.fn()} />)
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Harita' }))
    expect(mockTick.mock.calls[0][0]).toEqual({ id: 'a', done: true })
  })

  test('süre eklenir: toplam gönderilir', async () => {
    await render(<TaskSheet task={weekTask({ kind: 'sure', targetMinutes: 60, doneMinutes: 20 })} days={weekDays} today="2026-12-01" onClose={jest.fn()} />)
    await fireEvent.changeText(screen.getByLabelText('Eklenecek dakika'), '15')
    await fireEvent.press(screen.getByRole('button', { name: 'Süreyi ekle' }))
    expect(mockMinutes.mock.calls[0][0]).toEqual({ id: 't1', total: 35, added: 15 })
  })

  test('görev de güne konur ve sayfa kapanır', async () => {
    const onClose = jest.fn()
    await render(<TaskSheet task={weekTask()} days={weekDays} today="2026-12-01" onClose={onClose} />)
    await fireEvent.press(screen.getByRole('radio', { name: 'Çarşamba' }))
    expect(mockTaskMove).toHaveBeenCalledWith({ id: 't1', date: '2026-12-02' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
