import { StyleSheet } from 'react-native'
import { router, type Href } from 'expo-router'
import type { SymbolViewProps } from 'expo-symbols'

import { useAuth } from '@/auth/session'
import { adminMode } from '@/lib/admin-mode'
import { WebOnlyHeader, WebOnlyLink } from '@/features/web-only'
import { space } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { Icon } from '@/ui/icon'
import { ListGroup } from '@/ui/list-group'
import { ListRow } from '@/ui/list-row'
import { ScreenRoot, ScreenScroll } from '@/ui/screen'
import { Text } from '@/ui/text'

// DAHA — yönetimin ikincil ekranları. Ağır editörler (blog, kütüphane,
// müfredat, fiyat tablosu, partner düzenleme) web panelinde (plan §8).
const ITEMS: { href: Href; title: string; body: string; icon: SymbolViewProps['name'] }[] = [
  { href: '/yonetim/gelir', title: 'Gelir', body: 'Aylık gelir, bekleyen ve başarısız ödemeler', icon: { ios: 'banknote', android: 'payments' } },
  { href: '/yonetim/guvenlik', title: 'Güvenlik', body: 'Giriş özeti, şüpheli kaynaklar, son olaylar', icon: { ios: 'lock.shield', android: 'shield' } },
  { href: '/yonetim/sistem', title: 'Sistem', body: 'Zamanlanmış işler, silme talepleri, veritabanı', icon: { ios: 'server.rack', android: 'dns' } },
  { href: '/yonetim/partnerler', title: 'Partnerler', body: 'Partnerler ve hakedişler', icon: { ios: 'person.2', android: 'handshake' } },
]

export default function AdminMore() {
  const { state, signOut } = useAuth()
  const hasPanel = state.status === 'signedIn' && state.access.kind === 'ok'
  return (
    <ScreenRoot>
      <ScreenScroll contentContainerStyle={styles.content}>
        <Text variant="heading" accessibilityRole="header">
          Daha
        </Text>
        <ListGroup>
          {ITEMS.map(i => (
            <ListRow key={i.title} role="link" title={i.title} subtitle={i.body} leading={<Icon name={i.icon} size={24} color="primary" />} onPress={() => router.push(i.href)} />
          ))}
        </ListGroup>
        <WebOnlyHeader />
        <ListGroup>
          <WebOnlyLink
            title="Web yönetim paneli"
            body="Blog, kütüphane, müfredat, partner düzenleme ve ayrıntılı raporlar"
            path="/admin"
            icon={{ ios: 'safari', android: 'open_in_browser' }}
          />
        </ListGroup>
        {hasPanel ? <Button label="Öğretmen paneline dön" variant="secondary" onPress={() => adminMode.exit()} /> : null}
        <Button label="Çıkış yap" variant="ghost" onPress={() => void signOut()} />
      </ScreenScroll>
    </ScreenRoot>
  )
}

const styles = StyleSheet.create({
  content: { padding: space[5], gap: space[3] },
})
