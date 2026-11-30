import { AppState } from 'react-native'
import { createClient } from '@supabase/supabase-js'
import { env } from './env'
import { largeSecureStore } from './large-secure-store'

// Kullanıcının kendi oturumuyla, RLS altında çalışan istemci. Servis
// anahtarı yok ve olamaz.
export const supabase = createClient(env.supabaseUrl, env.supabaseAnonKey, {
  auth: {
    storage: largeSecureStore,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    flowType: 'pkce',
  },
})

// Uygulama ön plandayken belirteç arka planda yenilenir; arka plana
// düşünce durdurulur (pil ve gereksiz istek).
AppState.addEventListener('change', state => {
  if (state === 'active') void supabase.auth.startAutoRefresh()
  else void supabase.auth.stopAutoRefresh()
})
