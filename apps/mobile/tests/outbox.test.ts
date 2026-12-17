import { createOutbox, MAX_ATTEMPTS, OP_TIMEOUT_MS, type OutboxOp, type RunResult } from '@/lib/outbox'

function memStorage() {
  const m = new Map<string, string>()
  return {
    m,
    getItem: async (k: string) => m.get(k) ?? null,
    setItem: async (k: string, v: string) => void m.set(k, v),
    removeItem: async (k: string) => void m.delete(k),
  }
}

const work = (id: string, owner = 'stu-1'): OutboxOp => ({
  kind: 'submitWork',
  id,
  owner,
  createdAt: '2026-12-16T10:00:00Z',
  ids: [`item-${id}`],
  studiedOn: '2026-12-16',
  label: `Kart ${id}`,
})

test('kuyruk kalıcı: yeni örnek aynı depodan işlemleri geri okur', async () => {
  const st = memStorage()
  const a = createOutbox(st)
  await a.enqueue(work('1'))
  await a.enqueue(work('1')) // çift dokunuş
  await a.enqueue(work('2'))
  const b = createOutbox(st)
  await b.load()
  expect(b.pending().map(o => o.id)).toEqual(['1', '2'])
})

test('uçak modu: çevrimdışı sonuç kuyruğu durdurur, deneme saymaz; bağlantı gelince sırayla ve TEK KEZ gönderilir', async () => {
  const ob = createOutbox(memStorage())
  await ob.enqueue(work('1'))
  await ob.enqueue(work('2'))

  // Sunucu tarafı: Bitirdim yalnız `pending` kalemi değiştirir (tekrar zararsız).
  const server = new Map<string, number>()
  let online = false
  const calls: string[] = []
  const run = async (op: OutboxOp): Promise<RunResult> => {
    calls.push(op.id)
    if (!online) return { kind: 'offline' }
    server.set(op.id, (server.get(op.id) ?? 0) + 1)
    return { kind: 'ok' }
  }

  await ob.flush('stu-1', run)
  await ob.flush('stu-1', run)
  expect(ob.pending().map(o => [o.id, o.attempts ?? 0])).toEqual([['1', 0], ['2', 0]])
  expect(calls).toEqual(['1', '1']) // ilk işlemde durdu, ikinciye geçmedi

  online = true
  const done: string[] = []
  await ob.flush('stu-1', run, op => done.push(op.id))
  expect(done).toEqual(['1', '2'])
  expect(ob.pending()).toEqual([])
  expect([...server.values()]).toEqual([1, 1])

  await ob.flush('stu-1', run)
  expect([...server.values()]).toEqual([1, 1])
})

test('bağlantı varken belirsiz hata deneme sayar, sınırda red olur; red kuyruğu tıkamaz', async () => {
  const ob = createOutbox(memStorage())
  await ob.enqueue(work('kötü'))
  await ob.enqueue(work('iyi'))
  const run = async (op: OutboxOp): Promise<RunResult> =>
    op.id === 'kötü' ? { kind: 'retry', message: 'İşlem tamamlanamadı.' } : { kind: 'ok' }
  const rejected: string[] = []
  for (let i = 0; i < MAX_ATTEMPTS - 1; i++) await ob.flush('stu-1', run)
  expect(ob.pending()[0]).toMatchObject({ id: 'kötü', attempts: MAX_ATTEMPTS - 1 })
  await ob.flush('stu-1', run, undefined, f => rejected.push(f.id))
  expect(rejected).toEqual(['kötü'])
  expect(ob.pending()).toEqual([]) // "iyi" aynı turda gitti
  expect(ob.failed()[0]).toMatchObject({ id: 'kötü', label: 'Kart kötü' })
})

test('sunucu reddi hemen düşer; fırlatılan ağ hatası çevrimdışı sayılır', async () => {
  const ob = createOutbox(memStorage())
  await ob.enqueue(work('1'))
  await ob.flush('stu-1', async () => {
    throw new TypeError('Network request failed')
  })
  expect(ob.pending()).toHaveLength(1)
  await ob.flush('stu-1', async () => ({ kind: 'reject', message: 'Bu işlem için yetkiniz yok.' }))
  expect(ob.pending()).toHaveLength(0)
  expect(ob.failed()[0].message).toBe('Bu işlem için yetkiniz yok.')
})

test('başka hesabın işlemi çalıştırılmaz; çıkışta temizlenir', async () => {
  const ob = createOutbox(memStorage())
  await ob.enqueue(work('a', 'stu-1'))
  await ob.enqueue(work('b', 'stu-2'))
  const seen: string[] = []
  await ob.flush('stu-2', async op => (seen.push(op.id), { kind: 'ok' }))
  expect(seen).toEqual(['b'])
  expect(ob.pending().map(o => o.id)).toEqual(['a'])
  expect((await ob.clear()).map(o => o.id)).toEqual(['a'])
  expect(ob.pending()).toEqual([])
})

test('eşzamanlı flush aynı işlemi iki kez çalıştırmaz', async () => {
  const ob = createOutbox(memStorage())
  await ob.enqueue(work('1'))
  let n = 0
  const run = async (): Promise<RunResult> => {
    n++
    await new Promise(r => setTimeout(r, 5))
    return { kind: 'ok' }
  }
  await Promise.all([ob.flush('stu-1', run), ob.flush('stu-1', run)])
  expect(n).toBe(1)
})

// Simülatörde görüldü: çevrimdışıyken başlayan fotoğraf yüklemesi hata
// vermeden askıda kaldı; tek "çalışan" boşaltma onu beklediği için bağlantı
// gelince de kuyruk ilerlemedi. Askıdaki işlem zaman aşımında çevrimdışı
// sayılır (deneme sayılmaz, kuyrukta kalır), sonraki boşaltma gönderir.
test('askıda kalan işlem kuyruğu kilitlemez: zaman aşımı çevrimdışı sayılır', async () => {
  jest.useFakeTimers()
  try {
    const ob = createOutbox(memStorage())
    await ob.enqueue(work('1'))
    const hung = ob.flush('stu-1', () => new Promise<RunResult>(() => {}))
    await jest.advanceTimersByTimeAsync(OP_TIMEOUT_MS + 1)
    await hung
    expect(ob.pending().map(o => o.id)).toEqual(['1'])
    expect(ob.pending()[0].attempts).toBeUndefined()
    await ob.flush('stu-1', async () => ({ kind: 'ok' }))
    expect(ob.pending()).toEqual([])
  } finally {
    jest.useRealTimers()
  }
})
