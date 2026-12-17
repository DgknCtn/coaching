import { fireEvent, render, screen } from '@testing-library/react-native'
import { onlineManager } from '@tanstack/react-query'
import { StaleBanner, queryFallback } from '@/ui/query-fallback'

// "Hiç ölü ekran yok" (§1 ilke 4): bağlantı yok / hata / yükleniyor; veri varsa null.
const q = (over: Record<string, unknown> = {}) => ({ data: undefined, isPending: false, isError: false, fetchStatus: 'idle' as const, refetch: jest.fn(), ...over })

afterEach(() => onlineManager.setOnline(true))

test('çevrimdışında duraklatılmış sorgu "Yükleniyor…"da takılmaz: bağlantı yok + tekrar dene', async () => {
  const query = q({ isPending: true, fetchStatus: 'paused' })
  await render(<>{queryFallback(query, { what: 'Kitap haritası' })}</>)
  expect(screen.getByText('Bağlantı yok')).toBeTruthy()
  expect(screen.getByText(/Kitap haritası internet gelince yüklenecek/)).toBeTruthy()
  await fireEvent.press(screen.getByRole('button', { name: 'Yeniden dene' }))
  expect(query.refetch).toHaveBeenCalled()
})

test('hata boş veri gibi görünmez: açık hata mesajı', async () => {
  await render(<>{queryFallback(q({ isError: true }), { what: 'Akademik akışın' })}</>)
  expect(screen.getByText('Akademik akışın yüklenemedi')).toBeTruthy()
})

test('yükleniyor iskeleti; veri varsa hiçbir şey (ekran normal çizilir)', async () => {
  await render(<>{queryFallback(q({ isPending: true, fetchStatus: 'fetching' }))}</>)
  expect(screen.getByLabelText('Yükleniyor')).toBeTruthy()
  expect(queryFallback(q({ data: [], isError: true }))).toBeNull()
})

test('veri varken yenileme başarısızsa son görülen veri bandı', async () => {
  await render(<StaleBanner q={q({ data: { x: 1 }, isError: true })} />)
  expect(screen.getByText('Bağlantı yok. Son görülen bilgiler gösteriliyor.')).toBeTruthy()
})
