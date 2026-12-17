// ÇEVRİMDIŞI GİDEN KUTUSU (mobile-app-plan §6.1/§6.3, P4 "bitti" tanımı:
// uçak modunda Bitirdim + hata fotoğrafı → çevrimiçinde senkron, TEKRARSIZ).
//
// Kurallar:
// - Kuyruk şifreli depoda (cache-store) kalıcıdır; uygulama kapansa da durur.
// - Sırayla işlenir (FIFO). Bir işlem ağ hatası verirse kuyruk orada DURUR
//   ve sonraki fırsatta (bağlantı geri gelince / uygulama öne gelince)
//   kaldığı yerden devam eder.
// - TEKRARSIZLIK işleyicinin sözleşmesidir: her işlem aynı girdiyle iki kez
//   çalışsa da tek sonuç doğurmalı (Bitirdim RPC'si yalnız `pending`
//   kalemlere dokunur; hata kaydı istemci UUID'siyle açılır, çakışma
//   "zaten var" sayılır; fotoğraf yolu sabit, "zaten var" başarıdır).
// - Sunucu REDDİ (yetki, doğrulama) kalıcıdır: işlem düşürülür ve
//   `failed` listesine yazılır. Bağlantı varken belirsiz hata `retry`
//   sayılır ve MAX_ATTEMPTS'te red olur; bağlantı yokken (`offline`)
//   deneme SAYILMAZ. Sonsuz tekrar döngüsü olmaz.
// - Her işlem sahibinin öğrenci kimliğini taşır; başka hesabın işlemi
//   çalıştırılmaz. Çıkışta kuyruk temizlenir (çıkış ekranı önce uyarır).

/**
 * Haftam ve check-in yazımları (P4c). Hepsi tekrara dayanıklı: tarih/not
 * "son değer kazanır", işaretle/sil hedef duruma götürür, madde ekleme
 * istemci UUID'siyle (23505 = zaten eklendi), check-in ikinci çağrıda
 * "already_submitted" döner.
 */
export type HaftamAction =
  | { fn: 'setPlanDates'; ids: string[]; date: string | null }
  | { fn: 'setDayNote'; date: string; text: string }
  | { fn: 'setItemNote'; itemId: string; text: string }
  | { fn: 'addPersonalItem'; itemId: string; date: string; title: string }
  | { fn: 'togglePersonalItem'; itemId: string; done: boolean }
  | { fn: 'deletePersonalItem'; itemId: string }
  | { fn: 'submitCheckIn'; checkInId: string; mood: string; message: string }

export type OutboxOp =
  | { kind: 'haftam'; id: string; owner: string; createdAt: string; attempts?: number; workspaceId: string; action: HaftamAction; label: string }
  // `studiedOn`: İŞARETLENDİĞİ İstanbul günü (162 kural 2: "öğrenci yaptım
  // dediyse o gün"). Gönderilmezse sunucu SENKRON gününü yazardı — gece
  // işaretlenip sabah gönderilen çalışma yanlış güne düşerdi.
  | { kind: 'submitWork'; id: string; owner: string; createdAt: string; attempts?: number; ids: string[]; studiedOn?: string; label: string }
  | { kind: 'submitItem'; id: string; owner: string; createdAt: string; attempts?: number; itemId: string; studiedOn?: string; label: string }
  | { kind: 'submitBatch'; id: string; owner: string; createdAt: string; attempts?: number; batchId: string; itemIds: string[]; studiedOn?: string; label: string }
  | {
      kind: 'createMistake'
      id: string
      owner: string
      createdAt: string
      attempts?: number
      workspaceId: string
      input: Record<string, unknown>
      photos: { path: string; localUri: string }[]
      label: string
    }

export type OutboxFailure = { id: string; label: string; message: string; at: string }
type State = { ops: OutboxOp[]; failed: OutboxFailure[] }

/**
 * İşleyici sonucu: ok → kuyruktan çıkar · offline → kuyruk durur (deneme
 * sayılmaz) · retry → kuyruk durur, deneme sayılır · reject → düşür.
 */
export type RunResult = { kind: 'ok' } | { kind: 'offline' } | { kind: 'retry'; message: string } | { kind: 'reject'; message: string }
export type Runner = (op: OutboxOp) => Promise<RunResult>

export type Storage = {
  getItem(key: string): Promise<string | null>
  setItem(key: string, value: string): Promise<void>
  removeItem(key: string): Promise<void>
}

const KEY = 'iz.outbox.v1'
const MAX_FAILED = 20
export const MAX_ATTEMPTS = 6
/**
 * Tek işlemin üst süresi. Çevrimdışıyken başlayan bir istek (özellikle
 * fotoğraf yüklemesi) hata vermeden askıda kalabiliyor; boşaltma tek
 * çalışan olduğundan bütün kuyruk onu beklerdi (simülatörde görüldü).
 * Süre dolunca işlem çevrimdışı sayılır ve kuyrukta kalır; işlemler
 * cihaz kimliği taşıdığından sonraki gönderim kopya açmaz.
 */
export const OP_TIMEOUT_MS = 45_000

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('zaman aşımı')), ms)
    p.then(
      v => {
        clearTimeout(t)
        resolve(v)
      },
      e => {
        clearTimeout(t)
        reject(e)
      }
    )
  })
}

/** Ağ kaynaklı (tekrar denenebilir) hata mı? Sunucu cevabı geldiyse değildir. */
export function isTransient(message: string): boolean {
  return /network|fetch|timed? ?out|zaman aşımı|bağlant|offline|ECONN|socket|abort/i.test(message)
}

export function createOutbox(storage: Storage) {
  let state: State = { ops: [], failed: [] }
  let loaded: Promise<void> | null = null
  let running: Promise<void> | null = null
  const listeners = new Set<() => void>()

  const emit = () => listeners.forEach(l => l())
  const save = () => storage.setItem(KEY, JSON.stringify(state)).catch(() => {})

  function load() {
    loaded ??= storage
      .getItem(KEY)
      .then(raw => {
        if (!raw) return
        const parsed = JSON.parse(raw) as Partial<State>
        state = { ops: Array.isArray(parsed.ops) ? parsed.ops : [], failed: Array.isArray(parsed.failed) ? parsed.failed : [] }
        emit()
      })
      .catch(() => {})
    return loaded
  }

  async function enqueue(op: OutboxOp) {
    await load()
    // Aynı kimlik iki kez kuyruğa girmez (çift dokunuş).
    if (state.ops.some(o => o.id === op.id)) return
    state = { ...state, ops: [...state.ops, op] }
    emit()
    await save()
  }

  async function drain(owner: string, run: Runner, onDone?: (op: OutboxOp) => void, onReject?: (f: OutboxFailure) => void) {
    await load()
    for (;;) {
      const op = state.ops.find(o => o.owner === owner)
      if (!op) return
      let r: RunResult
      try {
        r = await withTimeout(run(op), OP_TIMEOUT_MS)
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e)
        r = isTransient(message) ? { kind: 'offline' } : { kind: 'retry', message }
      }
      if (r.kind === 'offline') return
      if (r.kind === 'retry') {
        const attempts = (op.attempts ?? 0) + 1
        if (attempts < MAX_ATTEMPTS) {
          state = { ...state, ops: state.ops.map(o => (o.id === op.id ? { ...o, attempts } : o)) }
          emit()
          await save()
          return
        }
        r = { kind: 'reject', message: r.message }
      }
      state = { ...state, ops: state.ops.filter(o => o.id !== op.id) }
      if (r.kind === 'reject') {
        const f = { id: op.id, label: op.label, message: r.message, at: new Date().toISOString() }
        state = { ...state, failed: [f, ...state.failed].slice(0, MAX_FAILED) }
        onReject?.(f)
      } else {
        onDone?.(op)
      }
      emit()
      await save()
    }
  }

  return {
    load,
    enqueue,
    /** Sahibin işlemlerini sırayla çalıştırır; eşzamanlı ikinci çağrı ilkini bekler. */
    flush(owner: string, run: Runner, onDone?: (op: OutboxOp) => void, onReject?: (f: OutboxFailure) => void) {
      running ??= drain(owner, run, onDone, onReject).finally(() => {
        running = null
      })
      return running
    },
    pending: (owner?: string) => state.ops.filter(o => !owner || o.owner === owner),
    failed: () => state.failed,
    async dismissFailed(id: string) {
      state = { ...state, failed: state.failed.filter(f => f.id !== id) }
      emit()
      await save()
    },
    /** Çıkışta: kuyruk ve hatalar silinir; silinen işlemler döner (yerel dosya temizliği için). */
    async clear(): Promise<OutboxOp[]> {
      await load()
      const dropped = state.ops
      state = { ops: [], failed: [] }
      emit()
      await storage.removeItem(KEY).catch(() => {})
      return dropped
    },
    subscribe(l: () => void) {
      listeners.add(l)
      return () => {
        listeners.delete(l)
      }
    },
    snapshot: () => state,
  }
}

export type Outbox = ReturnType<typeof createOutbox>
