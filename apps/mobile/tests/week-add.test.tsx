import { fireEvent, render, screen } from '@testing-library/react-native'
import { weekCard, weekDays, weekTask } from './helpers-week'

const mockTask = jest.fn()
const mockPersonal = jest.fn()
const mockNote = jest.fn()
const mockMove = jest.fn()
const mockMoveTask = jest.fn()
jest.mock('@/student/haftam-queries', () => ({
  useAddOwnTask: () => ({ mutate: mockTask, isPending: false }),
  useAddPersonal: () => ({ mutate: mockPersonal, isPending: false }),
  useDayNote: () => ({ mutate: mockNote, isPending: false }),
  useMoveCard: () => ({ mutate: mockMove, isPending: false }),
  useMoveTask: () => ({ mutate: mockMoveTask, isPending: false }),
}))
const mockError = jest.fn()
jest.mock('@/ui/toast', () => ({ toast: { error: (m: string) => mockError(m), success: jest.fn() } }))
import { AddSheet } from '@/student/add-sheet'
import { PlaceSheet } from '@/student/place-sheet'

beforeEach(() => jest.clearAllMocks())

describe('"+" sayfası: çalışma, kişisel madde, gün notu tek yerde', () => {
  const courses = [
    { id: 'mat', name: 'TYT Matematik' },
    { id: 'cog', name: 'TYT Coğrafya' },
  ]
  const day = { ...weekDays[0], dayNote: 'Eski not' }
  const sheet = (props = {}) => <AddSheet visible day={day} today="2026-12-01" courses={courses} onClose={jest.fn()} {...props} />

  test('çalışma: ders yazıdan bulunur', async () => {
    await render(sheet())
    await fireEvent.changeText(screen.getByLabelText('Ne çalışacaksın?'), 'coğrafya okul notlarını tekrar et')
    await fireEvent.press(screen.getByRole('button', { name: 'Ekle' }))
    expect(mockTask.mock.calls[0][0]).toMatchObject({ scopeId: 'cog', kind: 'gorev', title: expect.stringContaining('okul notlarını') })
    expect(mockError).not.toHaveBeenCalled()
  })

  test('çalışma: ders bulunamazsa seçilmesi istenir', async () => {
    await render(sheet())
    await fireEvent.changeText(screen.getByLabelText('Ne çalışacaksın?'), 'deneme çöz')
    await fireEvent.press(screen.getByRole('button', { name: 'Ekle' }))
    expect(mockTask).not.toHaveBeenCalled()
    expect(mockError).toHaveBeenCalledWith('Hangi ders için? Ders seç.')
    await fireEvent.press(screen.getByRole('radio', { name: 'TYT Matematik' }))
    await fireEvent.press(screen.getByRole('button', { name: 'Ekle' }))
    expect(mockTask.mock.calls[0][0]).toMatchObject({ scopeId: 'mat' })
  })

  test('dersi olmayan öğrencide çalışma seçeneği yok; kişisel madde açılır', async () => {
    await render(sheet({ courses: [] }))
    expect(screen.queryByText('Çalışma')).toBeNull()
    await fireEvent.changeText(screen.getByLabelText('Kendine not'), 'Kurs 17.00')
    await fireEvent.press(screen.getByRole('button', { name: 'Ekle' }))
    expect(mockPersonal.mock.calls[0][0]).toEqual({ date: '2026-12-01', title: 'Kurs 17.00' })
  })

  test('günün notu: eskisi durur, boş kaydetmek siler; öğretmenin gördüğü yazılı', async () => {
    await render(sheet({ initial: 'note' }))
    expect(screen.getByLabelText('Günün notu').props.value).toBe('Eski not')
    expect(screen.getByText('Öğretmenin de görür.')).toBeTruthy()
    await fireEvent.changeText(screen.getByLabelText('Günün notu'), '')
    await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }))
    expect(mockNote.mock.calls[0][0]).toEqual({ date: '2026-12-01', text: '' })
  })
})

describe('güne yerleştirme', () => {
  const sheet = (props = {}) => (
    <PlaceSheet visible cards={[weekCard()]} tasks={[weekTask({ plannedForDate: null })]} days={weekDays} today="2026-12-01" onClose={jest.fn()} {...props} />
  )

  test('gün seçilir, işe dokununca o güne girer', async () => {
    await render(sheet())
    await fireEvent.press(screen.getByRole('button', { name: /Limit Kitabı.*bugüne ekle/ }))
    expect(mockMove).toHaveBeenCalledWith({ ids: ['1', '2'], date: '2026-12-01' })
    await fireEvent.press(screen.getByRole('radio', { name: 'Çarşamba' }))
    await fireEvent.press(screen.getByRole('button', { name: /Okul notlarını.*Çarşamba gününe ekle/ }))
    expect(mockMoveTask).toHaveBeenCalledWith({ id: 't1', date: '2026-12-02' })
  })

  test('son iş de yerleşince sayfa kapanır', async () => {
    const onClose = jest.fn()
    const { rerender } = await render(sheet({ onClose }))
    expect(onClose).not.toHaveBeenCalled()
    await rerender(sheet({ onClose, cards: [], tasks: [] }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
