import { StyleSheet } from 'react-native'
import { router, type Href } from 'expo-router'
import type { SymbolViewProps } from 'expo-symbols'

import { useAuth } from '@/auth/session'
import { adminMode } from '@/lib/admin-mode'
import { usePurchaseKey } from '@/lib/remote-config'
import { confirmBiometric } from '@/features/biometric-lock'
import { useTeacher } from '@/teacher/use-teacher'
import { WebOnlyHeader, WebOnlyLink } from '@/features/web-only'
import { space } from '@/theme/tokens'
import { Icon } from '@/ui/icon'
import { ListGroup } from '@/ui/list-group'
import { ListRow } from '@/ui/list-row'
import { ScreenRoot, ScreenScroll } from '@/ui/screen'
import { Text } from '@/ui/text'

// DAHA — öğretmenin ikincil ekranları. "Planım" yalnız sahibe ve mağaza
// satışı açıkken; web'e yönlendirme yok (Apple 3.1.1).
type Item = { href: Href; title: string; body: string; icon: SymbolViewProps['name']; ownerOnly?: boolean; storeOnly?: boolean }
const ITEMS: Item[] = [
  { href: '/kitaplar', title: 'Kitaplar', body: 'Çalışma alanının kitapları', icon: { ios: 'books.vertical', android: 'library_books' } },
  { href: '/ayarlar', title: 'Ayarlar', body: 'Adınız, çalışma alanı adı, bildirimler ve şifre', icon: { ios: 'gearshape', android: 'settings' } },
  { href: '/donemler', title: 'Dönemler', body: 'Aktif dönem ve dönem tarihleri', icon: { ios: 'calendar.badge.clock', android: 'date_range' } },
  { href: '/destek', title: 'Destek', body: 'Talep açın, yanıtları görün', icon: { ios: 'questionmark.bubble', android: 'support_agent' } },
  { href: '/finans', title: 'Finans', body: 'Ders ücretleri, bakiyeler ve tahsilatlar', icon: { ios: 'banknote', android: 'payments' }, ownerOnly: true },
  { href: '/planim', title: 'Planım', body: 'Öğrenci sınırınız ve bitiş tarihi', icon: { ios: 'creditcard', android: 'credit_card' }, ownerOnly: true, storeOnly: true },
  { href: '/hesap-veri', title: 'Hesap ve veri', body: 'Çalışma alanının ve hesabın silinmesi', icon: { ios: 'trash', android: 'delete' }, ownerOnly: true },
  { href: '/guvenlik', title: 'Hesap hareketleri', body: 'Giriş, çıkış ve şifre olayları', icon: { ios: 'list.bullet.rectangle', android: 'history' } },
  { href: '/hesap', title: 'Güvenlik ve hukuki', body: 'Biyometrik kilit, gizlilik, koşullar, çıkış', icon: { ios: 'lock.shield', android: 'shield' } },
]

export default function More() {
  const t = useTeacher()
  const { state } = useAuth()
  const storeOpen = !!usePurchaseKey()
  const isAdmin = state.status === 'signedIn' && !!state.isAdmin
  return (
    <ScreenRoot>
      <ScreenScroll contentContainerStyle={styles.content}>
        <Text variant="heading" accessibilityRole="header">
          Daha
        </Text>
        <ListGroup>
          {ITEMS.filter(i => (!i.ownerOnly || t?.role === 'owner') && (!i.storeOnly || storeOpen)).map(i => (
            <ListRow key={i.title} role="link" title={i.title} subtitle={i.body} leading={<Icon name={i.icon} size={24} color="primary" />} onPress={() => router.push(i.href)} />
          ))}
        </ListGroup>
        {isAdmin ? (
          // Yalnız platform yöneticisi görür (sunucu: is_platform_admin, aal2).
          // Geçiş biyometrik onay ister (plan §8).
          <ListGroup>
            <ListRow
              title="Yönetici paneli"
              subtitle="Platformun durumu, müşteriler ve sistem"
              leading={<Icon name={{ ios: 'gauge.with.dots.needle.33percent', android: 'monitoring' }} size={24} color="primary" />}
              onPress={() => void confirmBiometric('Yönetici paneline geç').then(ok => ok && adminMode.enter())}
            />
          </ListGroup>
        ) : null}
        {/* F5 → v1.1: ağır editörler web panelinde (features/web-only.tsx). */}
        <WebOnlyHeader />
        <ListGroup>
          <WebOnlyLink
            title="Kitap yapısı ve eşleme"
            body="Bölümler, sayfa aralıkları, müfredat eşlemesi ve kitap yedeği"
            path="/teacher/books"
            icon={{ ios: 'text.book.closed', android: 'menu_book' }}
          />
          <WebOnlyLink
            title="Müfredat şablonları"
            body="Konu listeleri ve resmî müfredat bağları"
            path="/teacher/curriculum"
            icon={{ ios: 'list.bullet.indent', android: 'format_list_bulleted' }}
          />
        </ListGroup>
      </ScreenScroll>
    </ScreenRoot>
  )
}

const styles = StyleSheet.create({
  content: { padding: space[5], gap: space[3] },
})
