import { useEffect, useState } from 'react'
import NetInfo from '@react-native-community/netinfo'

import { Banner } from '@/ui/banner'
import { useOutboxPending } from './outbox-sync'
import { useStudent } from './use-student'

// Çevrimdışı bandı + kuyrukta bekleyen işlem sayısı (mobile-app-plan §6.1).
// Bağlantı varken kuyruk boşsa hiçbir şey göstermez.
export function OutboxBanner() {
  const pending = useOutboxPending(useStudent().data?.studentId).length
  const [offline, setOffline] = useState(false)
  useEffect(() => NetInfo.addEventListener(s => setOffline(!s.isConnected || s.isInternetReachable === false)), [])
  if (!offline && pending === 0) return null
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
  return <Banner tone="info" message={`${pending} bekleyen işlem gönderiliyor…`} />
}
