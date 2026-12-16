import { File } from 'expo-file-system'
import { cacheStore } from './cache-store'
import { createOutbox } from './outbox'

// Giden kutusunun tek örneği (şifreli depoda). Oturum katmanı çıkışta
// buradan temizler; işleyiciler src/student/outbox-sync.ts'te.
export const outbox = createOutbox(cacheStore)

/** Yerel kopyayı siler (gönderildikten ya da vazgeçildikten sonra). */
export function discardLocal(localUri: string) {
  try {
    const f = new File(localUri)
    if (f.exists) f.delete()
  } catch {
    // Silinemeyen geçici dosya işlevi bozmaz.
  }
}

/** Çıkışta: kuyruk ve bekleyen fotoğrafların yerel kopyaları silinir. */
export async function clearOutbox() {
  const dropped = await outbox.clear()
  for (const op of dropped) if (op.kind === 'createMistake') op.photos.forEach(p => discardLocal(p.localUri))
}
