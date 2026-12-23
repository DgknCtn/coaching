import { useEffect, useState } from 'react'
import NetInfo from '@react-native-community/netinfo'

import { Banner } from '@/ui/banner'
import { useOutboxPending } from './outbox-sync'
import { useStudent } from './use-student'

/** Gönderim bundan uzun sürerse söylenir; "Bitti" çoğu zaman yarım saniyede gider. */
const SLOW_MS = 2_000

// Çevrimdışı bandı + kuyrukta bekleyen işlem sayısı (mobile-app-plan §6.1).
// Bağlantı varken kuyruk boşsa hiçbir şey göstermez.
export function OutboxBanner() {
  const pending = useOutboxPending(useStudent().data?.studentId).length
  const [offline, setOffline] = useState(false)
  useEffect(() => NetInfo.addEventListener(s => setOffline(!s.isConnected || s.isInternetReachable === false)), [])
  if (offline) {
    return (
      <Banner
        tone="warning"
        title="Çevrimdışısın"
        message={
          pending
            ? `${pending} işlem cihazında bekliyor; internet gelince kendiliğinden gönderilecek.`
            : 'İşaretlediklerin cihazında saklanır, internet gelince gönderilir.'
        }
      />
    )
  }
  return pending > 0 ? <Sending count={pending} /> : null
}

/** Kısa süren gönderimde görünmez: bant açılıp kapanınca bütün ekran zıplar. */
function Sending({ count }: { count: number }) {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), SLOW_MS)
    return () => clearTimeout(t)
  }, [])
  return slow ? <Banner tone="info" message={`${count} bekleyen işlem gönderiliyor…`} /> : null
}
