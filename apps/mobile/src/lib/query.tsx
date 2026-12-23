import { useEffect, type ReactNode } from 'react'
import { AppState } from 'react-native'
import NetInfo from '@react-native-community/netinfo'
import { QueryClient, focusManager, onlineManager } from '@tanstack/react-query'
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister'

import { cacheStore } from './cache-store'
import { CACHE_VERSION } from './cache-version'
import { supabase } from './supabase'
import { clearWidget } from '@/widgets/sync'

// VERİ KATMANI (docs/mobile-plan.md §7.1).
//
// Okumalar önbelleğe alınır ve cihazda saklanır: bağlantı yokken son
// görülen ödevler okunabilir. Depo şifreli MMKV (cache-store.ts). Hassas veriler (finans, öğretmen notları)
// sorgunun `meta.persist = false` işaretiyle diske YAZILMAZ. Çıkışta
// önbellek tamamen silinir; başka bir hesabın verisi cihazda kalmaz.

const PERSIST_KEY = 'iz.query.v1'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, gcTime: 24 * 60 * 60_000, retry: 2 },
    mutations: { retry: 0 },
  },
})

const persister = createAsyncStoragePersister({ storage: cacheStore, key: PERSIST_KEY, throttleTime: 2_000 })

// Bağlantı durumu: çevrimdışıyken sorgular beklemeye alınır.
onlineManager.setEventListener(setOnline =>
  NetInfo.addEventListener(state => setOnline(!!state.isConnected))
)

export async function clearQueryCache() {
  queryClient.clear()
  // Ana ekrandaki sayı da o hesabın verisidir.
  clearWidget()
  await cacheStore.removeItem(PERSIST_KEY)
}

export function QueryProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    // Uygulama ön plana dönünce bayat veri yenilenir.
    const app = AppState.addEventListener('change', s => focusManager.setFocused(s === 'active'))
    const auth = supabase.auth.onAuthStateChange(event => {
      if (event === 'SIGNED_OUT') void clearQueryCache()
    })
    return () => {
      app.remove()
      auth.data.subscription.unsubscribe()
    }
  }, [])

  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister,
        maxAge: 24 * 60 * 60_000,
        buster: CACHE_VERSION,
        dehydrateOptions: {
          shouldDehydrateQuery: q => q.state.status === 'success' && q.meta?.persist !== false,
        },
      }}
    >
      {children}
    </PersistQueryClientProvider>
  )
}
