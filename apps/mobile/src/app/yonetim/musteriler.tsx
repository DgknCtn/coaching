import { useState } from 'react'
import { Pressable, RefreshControl, StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { FlashList } from '@shopify/flash-list'
import { SafeAreaView } from 'react-native-safe-area-context'

import type { WorkspaceRow } from '@iz/shared/admin/types'
import { formatDateTr } from '@iz/shared/format'
import { useAdminWorkspaces } from '@/admin/queries'
import { PLAN_LABEL, STATUS_LABEL, label } from '@/admin/labels'
import { radius, space, useTheme } from '@/theme/tokens'
import { Chips } from '@/ui/chips'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'
import { queryFallback } from '@/ui/query-fallback'

// MÜŞTERİLER (P8b) — web /admin/musteriler'in cep hâli: arama, durum
// süzgeci, satıra dokununca çalışma alanı detayı ve işlemleri.
export default function AdminCustomers() {
  const { c } = useTheme()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<string | null>(null)
  const q = useAdminWorkspaces(search, status)
  const fb = queryFallback(q, { what: 'Müşteriler' })

  const row = ({ item: w }: { item: WorkspaceRow }) => {
    const ends = w.plan === 'trial' ? w.trial_ends_at : w.license_ends_at
    const flagged = w.status !== 'active'
    return (
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`${w.workspace_name}, ${label(PLAN_LABEL, w.plan)}, ${label(STATUS_LABEL, w.status)}`}
        onPress={() => router.push({ pathname: '/yonetim/calisma-alani', params: { id: w.workspace_id } })}
        style={({ pressed }) => [styles.card, { backgroundColor: c.card, borderColor: flagged ? c.destructive : c.border, opacity: pressed ? 0.85 : 1 }]}
      >
        <View style={styles.head}>
          <Text style={[styles.flex, { fontWeight: '600' }]} numberOfLines={1}>
            {w.workspace_name}
          </Text>
          <Text variant="small" tone={flagged ? 'destructive' : 'muted'}>
            {label(PLAN_LABEL, w.plan)} · {label(STATUS_LABEL, w.status)}
          </Text>
        </View>
        <Text variant="small" tone="muted" numberOfLines={1}>
          {w.owner_name ?? '—'}
          {w.owner_email ? ` · ${w.owner_email}` : ''}
        </Text>
        <Text variant="small" tone="muted">
          {w.active_students}
          {w.student_limit ? `/${w.student_limit}` : ''} öğrenci
          {ends ? ` · bitiş ${formatDateTr(ends)}` : ''}
          {w.teacher_last_login_at ? ` · son giriş ${formatDateTr(w.teacher_last_login_at)}` : ''}
        </Text>
      </Pressable>
    )
  }

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: c.background }]} edges={['top', 'left', 'right']}>
      <FlashList
        data={fb ? [] : (q.data ?? [])}
        keyExtractor={w => w.workspace_id}
        renderItem={row}
        contentContainerStyle={styles.content}
        ItemSeparatorComponent={() => <View style={{ height: space[3] }} />}
        refreshControl={<RefreshControl refreshing={q.isRefetching} tintColor={c.primary} onRefresh={() => void q.refetch()} />}
        ListHeaderComponent={
          <View style={styles.header}>
            <Text variant="heading" accessibilityRole="header">
              Müşteriler
            </Text>
            <TextField label="Ara" value={search} onChangeText={setSearch} placeholder="Alan adı, sahip ya da e-posta" autoCapitalize="none" autoCorrect={false} />
            <Chips
              label="Durum"
              options={[
                { value: 'active', label: 'Aktif' },
                { value: 'suspended', label: 'Askıda' },
                { value: 'archived', label: 'Arşivlendi' },
              ]}
              value={status}
              allowClear
              onChange={setStatus}
            />
            {fb}
          </View>
        }
        ListEmptyComponent={!fb && q.data ? <Text tone="muted">Eşleşen çalışma alanı yok.</Text> : null}
      />
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: space[5] },
  header: { gap: space[3], marginBottom: space[3] },
  card: { borderWidth: 1, borderRadius: radius.xl, padding: space[4], gap: space[1] },
  head: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  flex: { flex: 1 },
})
