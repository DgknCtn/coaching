import { use, useEffect, useState } from 'react'
import { RefreshControl, type RefreshControlProps } from 'react-native'
import { NavigationContext } from 'expo-router/react-navigation'
import { useTheme } from '@/theme/tokens'

/**
 * Çekip yenileme. Simge YALNIZ kullanıcı çekince döner: arka planda tazelenen
 * veriye (`isRefetching`) bağlıyken uygulama her öne geldiğinde içerik zıplıyor,
 * ekranda olmayan sekmede de iOS "bitti"yi kaçırıp simgeyi asılı bırakıyordu
 * (simülatörde görüldü). Aynı nedenle sekmeden çıkılınca da durur.
 */
export function PullToRefresh({ onRefresh, ...props }: Omit<RefreshControlProps, 'refreshing' | 'onRefresh'> & { onRefresh: () => Promise<unknown> }) {
  const { c } = useTheme()
  const navigation = use(NavigationContext)
  const [pulled, setPulled] = useState(false)
  useEffect(() => navigation?.addListener('blur', () => setPulled(false)), [navigation])
  return (
    <RefreshControl
      {...props}
      tintColor={c.primary}
      refreshing={pulled}
      onRefresh={() => {
        setPulled(true)
        void onRefresh().finally(() => setPulled(false))
      }}
    />
  )
}
