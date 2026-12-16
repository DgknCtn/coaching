import * as ImagePicker from 'expo-image-picker'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import { Directory, File, Paths } from 'expo-file-system'
import { randomUUID } from 'expo-crypto'

import { PHOTO_BUCKET } from '@iz/shared/mistakes/load'
import { MAX_BYTES, QUALITY_STEPS, TARGET_BYTES, fitWithin } from '@iz/shared/mistakes/photo'
import { supabase } from '@/lib/supabase'

// HATA DEFTERİ FOTOĞRAFI (161, docs/mobile-plan.md §3.8).
//
// İzin İLK KULLANIMDA istenir (açılışta değil). Fotoğraf web ile aynı
// sınırlarla sıkıştırılır (en uzun kenar 1280, hedef 200 KB, üst sınır
// 600 KB) ve öğrencinin KENDİ klasörüne yüklenir (giden kutusu üzerinden,
// src/student/outbox-sync.ts):
// {çalışma alanı}/{öğrenci}/{uuid}.jpg — depolama politikası (161) ve
// photoPathAllowed başka bir yolu kabul etmez.

export type Uploaded = { path: string; localUri: string }

export class PhotoError extends Error {}

async function pick(source: 'camera' | 'library'): Promise<ImagePicker.ImagePickerAsset | null> {
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync()
    if (!perm.granted) throw new PhotoError('Kamera izni verilmedi. Ayarlar > İZ bölümünden açabilirsin.')
    const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 })
    return r.canceled ? null : r.assets[0]
  }
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, selectionLimit: 1 })
  return r.canceled ? null : r.assets[0]
}

async function compress(asset: ImagePicker.ImagePickerAsset): Promise<{ uri: string; bytes: ArrayBuffer }> {
  const size = fitWithin(asset.width, asset.height)
  const ref = await ImageManipulator.manipulate(asset.uri).resize(size).renderAsync()
  let last: { uri: string; bytes: ArrayBuffer } | null = null
  for (const q of QUALITY_STEPS) {
    const out = await ref.saveAsync({ compress: q, format: SaveFormat.JPEG })
    const bytes = await new File(out.uri).arrayBuffer()
    last = { uri: out.uri, bytes }
    if (bytes.byteLength <= TARGET_BYTES) break
  }
  if (!last || last.bytes.byteLength > MAX_BYTES) throw new PhotoError('Fotoğraf çok büyük; daha yakından ya da daha az ayrıntıyla çek.')
  return last
}

/**
 * Fotoğrafı seçer/çeker, sıkıştırır ve CİHAZDA kalıcı klasöre koyar —
 * YÜKLEMEZ. Yükleme hata kaydıyla birlikte giden kutusundan yapılır
 * (çevrimdışında da çekilebilsin diye). Vazgeçilirse null.
 *
 * Depolama yolu dosya adıyla aynı UUID'yi taşır; tekrar yükleme aynı
 * yola gider ve "zaten var" başarı sayılır (tekrarsız).
 */
export async function pickAndPrepare(
  source: 'camera' | 'library',
  ctx: { workspaceId: string; studentId: string }
): Promise<Uploaded | null> {
  const asset = await pick(source)
  if (!asset) return null
  const { uri } = await compress(asset)
  const id = randomUUID()
  const dir = new Directory(Paths.document, 'outbox')
  dir.create({ idempotent: true, intermediates: true })
  const dest = new File(dir, `${id}.jpg`)
  await new File(uri).copy(dest)
  return { path: `${ctx.workspaceId}/${ctx.studentId}/${id}.jpg`, localUri: dest.uri }
}

/** Giden kutusundan: hazırlanmış fotoğrafı yükler. "Zaten var" = daha önce yüklenmiş. */
export async function uploadPrepared(p: Uploaded): Promise<{ ok: true } | { ok: false; missing?: boolean; message: string }> {
  const file = new File(p.localUri)
  if (!file.exists) return { ok: false, missing: true, message: 'Fotoğraf dosyası cihazda bulunamadı.' }
  const { error } = await supabase.storage.from(PHOTO_BUCKET).upload(p.path, await file.arrayBuffer(), { contentType: 'image/jpeg' })
  if (!error) return { ok: true }
  const status = String((error as { statusCode?: string | number }).statusCode ?? '')
  if (status === '409' || /already exists|duplicate/i.test(error.message)) return { ok: true }
  return { ok: false, message: error.message }
}

export { discardLocal } from '@/lib/outbox-store'
