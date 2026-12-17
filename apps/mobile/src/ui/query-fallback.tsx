import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { onlineManager } from '@tanstack/react-query'

import { Banner } from './banner'
import { ErrorState } from './error-state'
import { SkeletonList } from './skeleton'

// "HİÇ ÖLÜ EKRAN YOK" (mobile-app-plan §1 ilke 4): her sorgulu ekran
// yükleniyor / bağlantı yok / hata durumlarını gösterir.
//
// Asıl tuzak: çevrimdışıyken ve önbellekte veri yokken TanStack sorguyu
// DURAKLATIR (fetchStatus 'paused'); isPending sonsuza dek true kalır ve
// "Yükleniyor…" hiç bitmez. Burada o durum "bağlantı yok" olarak gösterilir.

type QueryLike = {
  data?: unknown
  isPending: boolean
  isError: boolean
  fetchStatus?: 'fetching' | 'paused' | 'idle'
  refetch: () => unknown
}

/**
 * Veri YOKKEN gösterilecek durum; veri varsa null (ekran normal çizilir).
 * Kullanım: `const fb = queryFallback(q); if (fb) return <Screen>{fb}</Screen>`
 */
export function queryFallback(q: QueryLike, opts: { what?: string; /** Öğrenci ekranı: "sen" hitabı (§13). */ sen?: boolean } = {}): ReactNode | null {
  if (q.data !== undefined) return null
  const what = opts.what ?? 'Bilgiler'
  if (q.fetchStatus === 'paused' || (!onlineManager.isOnline() && !q.isError)) {
    return (
      <ErrorState
        title="Bağlantı yok"
        message={`${what} internet gelince yüklenecek. Bu ekran daha önce açılmamış, cihazda kayıtlı hâli yok.`}
        onRetry={() => void q.refetch()}
      />
    )
  }
  if (q.isError) {
    return (
      <ErrorState
        title={`${what} yüklenemedi`}
        message={opts.sen ? 'İnternet bağlantını kontrol edip tekrar dene.' : 'İnternet bağlantısını kontrol edip tekrar deneyin.'}
        onRetry={() => void q.refetch()}
      />
    )
  }
  if (q.isPending) {
    return (
      // SkeletonList kendi "Yükleniyor" etiketini taşır; burada ikinci kez verilmez.
      <View style={styles.pad}>
        <SkeletonList rows={4} />
      </View>
    )
  }
  return null
}

/** Veri VARKEN yenileme başarısızsa: eski veri kalır, üstte açıklama. */
export function StaleBanner({ q }: { q: QueryLike }) {
  if (q.data === undefined || !(q.isError || q.fetchStatus === 'paused')) return null
  return <Banner tone="warning" message="Bağlantı yok. Son görülen bilgiler gösteriliyor." />
}

const styles = StyleSheet.create({ pad: { paddingVertical: 8 } })
