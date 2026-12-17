import { useState } from 'react'
import { RefreshControl, StyleSheet, View } from 'react-native'
import { FlashList } from '@shopify/flash-list'
import { SafeAreaView } from 'react-native-safe-area-context'

import type { AdminAccountRow } from '@iz/shared/admin/types'
import { formatDateTr } from '@iz/shared/format'
import { useAdminUsers } from '@/admin/queries'
import { radius, space, useTheme } from '@/theme/tokens'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'
import { queryFallback } from '@/ui/query-fallback'

// KULLANICILAR (P8c) — web /admin/kullanicilar ile aynı kapsam: arama ve
// liste, salt okunur. Rol, sahip olunan alan sayısı, yönetici/partner
// işareti, son giriş.
const ROLE: Record<string, string> = { owner: 'Sahip', teacher: 'Öğretmen', assistant: 'Asistan', student: 'Öğrenci', parent: 'Veli' }

export default function AdminUsers() {
  const { c } = useTheme()
  const [search, setSearch] = useState('')
  const q = useAdminUsers(search)
  const fb = queryFallback(q, { what: 'Kullanıcılar' })

  const row = ({ item: u }: { item: AdminAccountRow }) => {
    const tags = [...new Set(u.roles.map(r => ROLE[r] ?? r))]
    if (u.is_platform_admin) tags.unshift('Yönetici')
    if (u.is_partner) tags.push('Partner')
    return (
      <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]} accessible accessibilityLabel={`${u.full_name ?? 'Adsız'}, ${tags.join(', ') || 'rol yok'}`}>
        <Text style={{ fontWeight: '600' }} numberOfLines={1}>
          {u.full_name ?? 'Adsız'}
        </Text>
        <Text variant="small" tone="muted" numberOfLines={1}>
          {u.email ?? '—'}
        </Text>
        <Text variant="small" tone="muted">
          {tags.join(' · ') || 'Rol yok'}
          {u.owned_workspaces ? ` · ${u.owned_workspaces} alan` : ''} · son giriş {u.last_sign_in_at ? formatDateTr(u.last_sign_in_at) : 'yok'}
        </Text>
      </View>
    )
  }

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: c.background }]} edges={['top', 'left', 'right']}>
      <FlashList
        data={fb ? [] : (q.data ?? [])}
        keyExtractor={u => u.profile_id}
        renderItem={row}
        contentContainerStyle={styles.content}
        ItemSeparatorComponent={() => <View style={{ height: space[3] }} />}
        refreshControl={<RefreshControl refreshing={q.isRefetching} tintColor={c.primary} onRefresh={() => void q.refetch()} />}
        ListHeaderComponent={
          <View style={styles.header}>
            <Text variant="heading" accessibilityRole="header">
              Kullanıcılar
            </Text>
            <TextField label="Ara" value={search} onChangeText={setSearch} placeholder="Ad ya da e-posta" autoCapitalize="none" autoCorrect={false} />
            {fb}
          </View>
        }
        ListEmptyComponent={!fb && q.data ? <Text tone="muted">Eşleşen kullanıcı yok.</Text> : null}
      />
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: space[5] },
  header: { gap: space[3], marginBottom: space[3] },
  card: { borderWidth: 1, borderRadius: radius.xl, padding: space[4], gap: space[1] },
})
