import NetInfo from '@react-native-community/netinfo'

// P4 "BİTTİ" TANIMI: uçak modunda Bitirdim + hata fotoğrafı → çevrimiçinde
// senkron, TEKRARSIZ. Sahte sunucu tabloları ve depolamayı tutar; gerçek
// paylaşılan servisler (submitWorkItems, createMistake) ona karşı çalışır.

type Row = { id: string; [k: string]: unknown }
const mockServer = {
  online: false,
  loseNextInsertResponse: false,
  mistakes: [] as Row[],
  objects: new Set<string>(),
  submitted: new Map<string, string>(), // homework_item_id → status
  rpcCalls: 0,
  hang: false,
}
const netErr = { message: 'TypeError: Network request failed' }

jest.mock('@/lib/supabase', () => {
  const insertMistake = (row: Row) => {
    if (!mockServer.online) return { data: null, error: netErr }
    if (mockServer.mistakes.some(m => m.id === row.id)) return { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint "mistakes_pkey"' } }
    mockServer.mistakes.push(row)
    if (mockServer.loseNextInsertResponse) {
      mockServer.loseNextInsertResponse = false
      return { data: null, error: netErr } // yazıldı ama yanıt kayboldu
    }
    return { data: { id: row.id }, error: null }
  }
  return {
    supabase: {
      from: (table: string) => ({
        insert: (row: Row) => ({ select: () => ({ single: async () => (table === 'mistakes' ? insertMistake(row) : { data: null, error: netErr }) }) }),
      }),
      rpc: async (name: string, args: { p_homework_item_ids: string[] }) => {
        if (mockServer.hang) return new Promise(() => {})
        if (!mockServer.online) return { data: null, error: netErr }
        mockServer.rpcCalls++
        if (name !== 'submit_homework_items_by_ids') return { data: null, error: null }
        let n = 0
        for (const id of args.p_homework_item_ids) {
          if ((mockServer.submitted.get(id) ?? 'pending') === 'pending') {
            mockServer.submitted.set(id, 'pending_approval')
            n++
          }
        }
        return { data: { submitted_count: n }, error: null }
      },
    },
  }
})
jest.mock('@/student/photo', () => ({
  uploadPrepared: async (p: { path: string }) => {
    if (!mockServer.online) return { ok: false, message: 'Network request failed' }
    // Sabit yol: ikinci yükleme "zaten var" = başarı (gerçek uygulama gibi).
    mockServer.objects.add(p.path)
    return { ok: true }
  },
  discardLocal: jest.fn(),
}))
jest.mock('@/lib/cache-store', () => {
  const m = new Map<string, string>()
  return {
    cacheStore: {
      getItem: async (k: string) => m.get(k) ?? null,
      setItem: async (k: string, v: string) => void m.set(k, v),
      removeItem: async (k: string) => void m.delete(k),
    },
  }
})
let mockSeq = 0
jest.mock('expo-crypto', () => ({
  randomUUID: () => `eeeeeeee-eeee-4eee-8eee-${String(++mockSeq).padStart(12, '0')}`,
}))
jest.mock('@/ui/toast', () => ({ toast: { success: jest.fn(), error: jest.fn() } }))

import { discardLocal } from '@/student/photo'
import { enqueueAndFlush, haftamOp, mistakeOp, outbox, runOp, UI_WAIT_MS, workOp } from '@/student/outbox-sync'

const WS = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const STU = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const ITEM = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
const PHOTO = `${WS}/${STU}/dddddddd-dddd-4ddd-8ddd-dddddddddddd.jpg`

const setNet = (connected: boolean) =>
  jest.mocked(NetInfo.fetch).mockResolvedValue({ isConnected: connected, isInternetReachable: connected } as never)

test('uçak modu → bağlantı gelince Bitirdim ve fotoğraflı hata TEK KEZ senkronlanır', async () => {
  setNet(false)
  mockServer.online = false
  await outbox.enqueue(workOp(STU, [ITEM], 'Limit Kitabı Test 1'))
  await outbox.enqueue(
    mistakeOp(
      { studentId: STU, workspaceId: WS },
      { examTag: 'TYT', subjectText: 'Matematik', reason: 'bilgi_eksik', questionPhotoPath: PHOTO, solutionPhotoPath: null } as never,
      [{ path: PHOTO, localUri: 'file:///doc/outbox/dddd.jpg' }]
    )
  )

  // Uçak modunda boşaltma denemeleri: hiçbir şey kaybolmaz, deneme sayılmaz.
  await outbox.flush(STU, runOp)
  await outbox.flush(STU, runOp)
  expect(outbox.pending(STU)).toHaveLength(2)
  expect(outbox.pending(STU).every(o => !o.attempts)).toBe(true)
  expect(mockServer.mistakes).toHaveLength(0)

  // Bağlantı geldi; ama hata kaydının YANITI yolda kayboluyor.
  setNet(true)
  mockServer.online = true
  mockServer.loseNextInsertResponse = true
  await outbox.flush(STU, runOp)
  // Bitirdim gitti; hata satırı sunucuda VAR ama istemci bilmiyor → kuyrukta.
  expect(mockServer.submitted.get(ITEM)).toBe('pending_approval')
  expect(mockServer.mistakes).toHaveLength(1)
  expect(outbox.pending(STU).map(o => o.kind)).toEqual(['createMistake'])

  // Sonraki fırsatta yeniden gönderim: aynı kimlik → çakışma = başarı, KOPYA YOK.
  await outbox.flush(STU, runOp)
  expect(outbox.pending(STU)).toEqual([])
  expect(mockServer.mistakes).toHaveLength(1)
  expect(mockServer.mistakes[0]).toMatchObject({ student_id: STU, workspace_id: WS, question_photo_path: PHOTO })
  expect([...mockServer.objects]).toEqual([PHOTO])
  expect(discardLocal).toHaveBeenCalledWith('file:///doc/outbox/dddd.jpg')

  // Bitirdim'in tekrarı da zararsız: zaten teslim edilen kalem değişmez.
  await outbox.enqueue(workOp(STU, [ITEM], 'Limit Kitabı Test 1'))
  await outbox.flush(STU, runOp)
  expect(outbox.pending(STU)).toEqual([])
  expect(mockServer.submitted.get(ITEM)).toBe('pending_approval')
})

test('işaretleme günü işlemle saklanır: gece işaretlenip sabah gönderilen çalışma O GÜNE yazılır (162 kural 2)', () => {
  jest.useFakeTimers().setSystemTime(new Date('2026-12-16T22:30:00Z')) // İstanbul 17 Aralık 01:30
  const w = workOp(STU, [ITEM], 'x')
  jest.setSystemTime(new Date('2026-12-17T20:59:00Z')) // İstanbul 17 Aralık 23:59
  const late = workOp(STU, [ITEM], 'x')
  jest.useRealTimers()
  expect(w.kind === 'submitWork' && w.studiedOn).toBe('2026-12-17')
  expect(late.kind === 'submitWork' && late.studiedOn).toBe('2026-12-17')
})

// Tek kart gelmeden önce kuyruğa yazılmış teslimler (submitItem, submitBatch)
// uygulama güncellenince de gönderilir.
test('eski sürümün kuyrukta kalan teslimi kaybolmaz', async () => {
  setNet(true)
  mockServer.online = true
  const old = { id: 'o1', owner: STU, createdAt: '2026-12-17T10:00:00Z', studiedOn: '2026-12-17', label: 'x' }
  await expect(runOp({ ...old, kind: 'submitItem', itemId: ITEM })).resolves.toEqual({ kind: 'ok' })
  await expect(runOp({ ...old, kind: 'submitBatch', batchId: ITEM, itemIds: [ITEM] })).resolves.toEqual({ kind: 'ok' })
})

test('Haftam işlemleri doğru servise gider; kişisel madde cihaz kimliğiyle (tekrar kopya açmaz)', async () => {
  setNet(true)
  mockServer.online = true
  const haftam = jest.requireActual('@iz/shared/services/student-haftam')
  const homework = jest.requireActual('@iz/shared/services/student-homework')
  const spies = [
    jest.spyOn(haftam, 'setPlanDates').mockResolvedValue({ success: true }),
    jest.spyOn(haftam, 'setDayNote').mockResolvedValue({ success: true }),
    jest.spyOn(haftam, 'setItemNote').mockResolvedValue({ success: true }),
    jest.spyOn(haftam, 'addPersonalItem').mockResolvedValue({ success: true }),
    jest.spyOn(haftam, 'togglePersonalItem').mockResolvedValue({ success: true }),
    jest.spyOn(haftam, 'deletePersonalItem').mockResolvedValue({ success: true }),
    jest.spyOn(homework, 'submitCheckIn').mockResolvedValue({ success: true }),
  ]
  const ctx = { studentId: STU, workspaceId: WS }
  const ops = [
    haftamOp(ctx, { fn: 'setPlanDates', ids: [ITEM], date: '2026-12-18' }, 'x'),
    haftamOp(ctx, { fn: 'setDayNote', date: '2026-12-17', text: 'yorgunum' }, 'x'),
    haftamOp(ctx, { fn: 'setItemNote', itemId: ITEM, text: 'zordu' }, 'x'),
    haftamOp(ctx, { fn: 'addPersonalItem', itemId: PHOTO.slice(-40, -4), date: '2026-12-17', title: 'Kelime' }, 'x'),
    haftamOp(ctx, { fn: 'togglePersonalItem', itemId: ITEM, done: true }, 'x'),
    haftamOp(ctx, { fn: 'deletePersonalItem', itemId: ITEM }, 'x'),
    haftamOp(ctx, { fn: 'submitCheckIn', checkInId: ITEM, mood: 'iyi', message: '' }, 'x'),
  ]
  for (const op of ops) expect(await runOp(op)).toEqual({ kind: 'ok' })
  expect(haftam.setPlanDates).toHaveBeenCalledWith(expect.anything(), ctx, [ITEM], '2026-12-18')
  expect(haftam.addPersonalItem).toHaveBeenCalledWith(expect.anything(), ctx, '2026-12-17', 'Kelime', { id: PHOTO.slice(-40, -4) })
  expect(homework.submitCheckIn).toHaveBeenCalledWith(expect.anything(), ITEM, 'iyi', '')
  spies.forEach(s => s.mockRestore())
})

// Kaydet düğmesi askıdaki ağ isteğini sonsuza kadar beklemez: kısa süre
// sonra "kuyrukta" der (öğrenci "internet gelince eklenecek" mesajını görür).
test('askıda kalan gönderimde arayüz kısa sürede "kuyrukta" yanıtı alır', async () => {
  jest.useFakeTimers()
  try {
    mockServer.online = true
    mockServer.hang = true
    const p = enqueueAndFlush(workOp(STU, [ITEM], 'sayfa 4'))
    await jest.advanceTimersByTimeAsync(UI_WAIT_MS + 1)
    await expect(p).resolves.toBe(true)
    expect(outbox.pending(STU).some(o => o.kind === 'submitWork')).toBe(true)
  } finally {
    mockServer.hang = false
    jest.useRealTimers()
    await outbox.clear()
  }
})
