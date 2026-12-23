import { useEffect, useSyncExternalStore } from 'react'
import { AppState } from 'react-native'
import NetInfo from '@react-native-community/netinfo'
import { useQueryClient } from '@tanstack/react-query'
import { randomUUID } from 'expo-crypto'

import { GENERIC_DB_ERROR } from '@iz/shared/errors'
import { localDateString } from '@iz/shared/homework-status'
import type { MistakeInput } from '@iz/shared/mistakes/schema'
import * as haftam from '@iz/shared/services/student-haftam'
import * as homework from '@iz/shared/services/student-homework'
import * as mistakes from '@iz/shared/services/student-mistakes'
import { type HaftamAction, type OutboxFailure, type OutboxOp, type RunResult } from '@/lib/outbox'
import { outbox } from '@/lib/outbox-store'
import { supabase } from '@/lib/supabase'
import { toast } from '@/ui/toast'
import { discardLocal, uploadPrepared, type Uploaded } from './photo'

// GİDEN KUTUSUNUN UYGULAMA BAĞLANTISI (src/lib/outbox.ts kuralları).
// Öğrenci düzeni (_layout) `useOutboxSync`'i bağlar: açılışta, bağlantı
// geri gelince ve uygulama öne gelince kuyruk boşaltılır.

export { outbox }

async function offline(): Promise<boolean> {
  try {
    const s = await NetInfo.fetch()
    return !s.isConnected || s.isInternetReachable === false
  } catch {
    return false
  }
}

/**
 * Servis hatasını sınıflar. Paylaşılan katman ağ kopukluğunu da genel
 * mesaja çevirdiği için karar bağlantı yoklamasıyla verilir: bağlantı yoksa
 * `offline` (deneme sayılmaz); genel mesaj `retry`; açık iş kuralı / yetki
 * mesajı `reject` (tekrar denemek sonucu değiştirmez).
 */
export async function classify(message: string): Promise<RunResult> {
  if (await offline()) return { kind: 'offline' }
  return message === GENERIC_DB_ERROR ? { kind: 'retry', message } : { kind: 'reject', message }
}

async function runHaftam(op: Extract<OutboxOp, { kind: 'haftam' }>): Promise<{ error?: string }> {
  const ctx = { studentId: op.owner, workspaceId: op.workspaceId }
  const a = op.action
  switch (a.fn) {
    case 'setPlanDates':
      return haftam.setPlanDates(supabase, ctx, a.ids, a.date)
    case 'setDayNote':
      return haftam.setDayNote(supabase, ctx, a.date, a.text)
    case 'setItemNote':
      return haftam.setItemNote(supabase, ctx, a.itemId, a.text)
    case 'addPersonalItem':
      return haftam.addPersonalItem(supabase, ctx, a.date, a.title, { id: a.itemId })
    case 'togglePersonalItem':
      return haftam.togglePersonalItem(supabase, ctx, a.itemId, a.done)
    case 'deletePersonalItem':
      return haftam.deletePersonalItem(supabase, ctx, a.itemId)
    case 'submitCheckIn':
      return homework.submitCheckIn(supabase, a.checkInId, a.mood, a.message)
  }
}

export async function runOp(op: OutboxOp): Promise<RunResult> {
  if (op.kind === 'haftam') {
    const r = await runHaftam(op)
    return r.error ? classify(r.error) : { kind: 'ok' }
  }
  if (op.kind === 'submitWork') {
    const r = await haftam.submitWorkItems(supabase, op.ids, op.studiedOn)
    return r.error ? classify(r.error) : { kind: 'ok' }
  }
  // submitItem ve submitBatch artık yazılmıyor (ödev kartı da submitWork
  // kullanır); eski sürümde kuyruğa girmiş olanlar burada gönderilir.
  if (op.kind === 'submitItem') {
    const r = await homework.submitHomeworkItem(supabase, op.itemId, op.studiedOn)
    // Beklerken öğretmen "tamamlandı" işaretlediyse iş zaten bitmiş: başarı.
    if (r.error && /mevcut durum: completed/i.test(r.error)) return { kind: 'ok' }
    return r.error ? classify(r.error) : { kind: 'ok' }
  }
  if (op.kind === 'submitBatch') {
    const r = await homework.submitHomeworkBatch(supabase, op.batchId, undefined, op.studiedOn)
    return r.error ? classify(r.error) : { kind: 'ok' }
  }
  const input = { ...op.input } as MistakeInput
  for (const p of op.photos) {
    const up = await uploadPrepared(p)
    if (up.ok) continue
    // Dosya cihazdan silinmişse kayıt fotoğrafsız gider; hata kaybolmaz.
    if (up.missing) {
      if (input.questionPhotoPath === p.path) input.questionPhotoPath = null
      if (input.solutionPhotoPath === p.path) input.solutionPhotoPath = null
      continue
    }
    return (await offline()) ? { kind: 'offline' } : { kind: 'retry', message: 'Fotoğraf yüklenemedi.' }
  }
  const r = await mistakes.createMistake(supabase, { studentId: op.owner, workspaceId: op.workspaceId }, input, { id: op.id })
  if (r.error) return classify(r.error)
  op.photos.forEach(p => discardLocal(p.localUri))
  return { kind: 'ok' }
}

/** Kuyruğa al ve hemen göndermeyi dene. Dönen değer: hâlâ kuyrukta mı? */
/** Ekranın beklediği işlemler: reddi ekran gösterir, genel toast susar (çift mesaj yok). */
const awaited = new Set<string>()
const toastReject = (f: OutboxFailure) => {
  if (!awaited.has(f.id)) toast.error(`${f.label}: ${f.message}`)
}

export class RejectedError extends Error {}

/**
 * Kuyruğa al ve hemen göndermeyi dene. `true` = hâlâ kuyrukta (bağlantı
 * yok), `false` = gönderildi. Sunucu REDDETTİYSE fırlatır (RejectedError):
 * ekran "tamamlandı" demesin. Arka plan senkronu zaten koşuyorsa onun
 * sonucu beklenir; red bilgisi kuyruğun `failed` listesinden okunur.
 */
/**
 * Kaydet düğmesinin gönderimi en çok bu kadar beklemesi. Ağ askıda kalırsa
 * işlem kuyrukta kalır, arayüz "internet gelince gönderilecek" der;
 * boşaltma arka planda sürer (sonucu kuyruk bildirimleriyle gelir).
 */
export const UI_WAIT_MS = 8_000

export async function enqueueAndFlush(op: OutboxOp): Promise<boolean> {
  awaited.add(op.id)
  try {
    await outbox.enqueue(op)
    let timer: ReturnType<typeof setTimeout> | undefined
    const settled = await Promise.race([
      outbox.flush(op.owner, runOp, undefined, toastReject).then(() => true),
      new Promise<false>(resolve => {
        timer = setTimeout(() => resolve(false), UI_WAIT_MS)
      }),
    ]).finally(() => clearTimeout(timer))
    if (!settled) return true
    const failed = outbox.failed().find(f => f.id === op.id)
    if (failed) {
      void outbox.dismissFailed(op.id)
      throw new RejectedError(failed.message)
    }
    return outbox.pending(op.owner).some(o => o.id === op.id)
  } finally {
    awaited.delete(op.id)
  }
}

const base = (owner: string) => {
  const now = new Date()
  return { id: randomUUID(), owner, createdAt: now.toISOString(), studiedOn: localDateString(now) }
}

export function haftamOp(ctx: { studentId: string; workspaceId: string }, action: HaftamAction, label: string): OutboxOp {
  const now = new Date()
  return { kind: 'haftam', id: randomUUID(), owner: ctx.studentId, workspaceId: ctx.workspaceId, createdAt: now.toISOString(), action, label }
}

export function workOp(owner: string, ids: string[], label: string): OutboxOp {
  return { kind: 'submitWork', ...base(owner), ids, label }
}

export function mistakeOp(ctx: { studentId: string; workspaceId: string }, input: MistakeInput, photos: Uploaded[]): OutboxOp {
  return {
    kind: 'createMistake',
    // Kayıt kimliği = işlem kimliği: tekrar gönderim aynı satıra çarpar.
    id: randomUUID(),
    owner: ctx.studentId,
    workspaceId: ctx.workspaceId,
    createdAt: new Date().toISOString(),
    input: input as unknown as Record<string, unknown>,
    photos,
    label: 'Hata kaydı',
  }
}

export function useOutboxPending(owner: string | undefined): OutboxOp[] {
  const snap = useSyncExternalStore(outbox.subscribe, outbox.snapshot)
  return owner ? snap.ops.filter(o => o.owner === owner) : []
}

/** Bekleyen "Bitirdim" kalem kimlikleri (kart "gönderilecek" görünsün). */
export function usePendingWorkIds(owner: string | undefined): Set<string> {
  const ops = useOutboxPending(owner)
  return new Set(ops.flatMap(o => (o.kind === 'submitWork' ? o.ids : o.kind === 'submitItem' ? [o.itemId] : o.kind === 'submitBatch' ? o.itemIds : [])))
}

const RETRY_EVERY_MS = 30_000

export function useOutboxSync(owner: string | undefined) {
  const qc = useQueryClient()
  useEffect(() => {
    if (!owner) return
    let sent = 0
    let rejected = false
    const flush = () =>
      void outbox
        .flush(
          owner,
          runOp,
          () => {
            sent++
          },
          f => {
            rejected = true
            toastReject(f)
          }
        )
        .then(() => {
          if (sent > 0) toast.success(sent === 1 ? 'Bekleyen işlem gönderildi.' : `${sent} bekleyen işlem gönderildi.`)
          // Reddedilen iş ekranda bitmiş durmasın: iyimser görünüm sunucuyla değişir.
          if (sent > 0 || rejected) void qc.invalidateQueries({ queryKey: ['student'] })
          sent = 0
          rejected = false
        })
    flush()
    let wasOffline = false
    const net = NetInfo.addEventListener(s => {
      const off = !s.isConnected || s.isInternetReachable === false
      if (wasOffline && !off) flush()
      wasOffline = off
    })
    const app = AppState.addEventListener('change', s => s === 'active' && flush())
    // Bağlantı varken kuyrukta kalan işlem (ör. bağlantı geldiğinde hâlâ
    // askıda olup sonra zaman aşımına düşen yükleme) bir sonraki açılışı
    // beklemesin: işlem varken ve çevrimiçiyken arada bir yeniden dene.
    const retry = setInterval(() => {
      if (!wasOffline && outbox.pending(owner).length > 0) flush()
    }, RETRY_EVERY_MS)
    return () => {
      net()
      app.remove()
      clearInterval(retry)
    }
  }, [owner, qc])
}
