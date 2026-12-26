import { useState } from 'react'
import { Linking, Platform, Pressable, StyleSheet, View } from 'react-native'
import { useQuery, useQueryClient } from '@tanstack/react-query'

import { formatDateTr } from '@iz/shared/format'
import { packageForStudents, productId, type LicensePackage, type PackageMonths, type PurchaseState } from '@iz/shared/license-packages'
import { api } from '@/lib/api'
import { SITE_URL } from '@/lib/env'
import { usePurchaseKey } from '@/lib/remote-config'
import { MIN_TOUCH, radius, space, useTheme } from '@/theme/tokens'
import { Banner } from '@/ui/banner'
import { Button } from '@/ui/button'
import { Card } from '@/ui/card'
import { ErrorState } from '@/ui/error-state'
import { Icon } from '@/ui/icon'
import { SegmentedControl } from '@/ui/segmented-control'
import { SkeletonList } from '@/ui/skeleton'
import { Text } from '@/ui/text'
import { canBuy, usePackages, usePurchaseState } from './queries'
import { buy, connectStore, loadProducts, manage, restore } from './store'

// PLAN EKRANI (docs/mobil-ux-plan.md §9.3). Yalnız alan sahibine. Sahte geri
// sayım, indirim ya da yorum yok; fiyat mağazanın verdiği yazıyla gösterilir.
// Paketler web ile aynı (license_packages).

const STORE_NAME = Platform.OS === 'ios' ? 'App Store' : 'Google Play'
const storeLabel = { app_store: 'App Store', play_store: 'Google Play' } as const
const openSite = (path: string) => void Linking.openURL(`${SITE_URL}${path}`)

export function PlanScreen({ workspaceId, onActive }: { workspaceId: string; onActive: () => void }) {
  const state = usePurchaseState(workspaceId)
  const packages = usePackages()

  if (state.isError || packages.isError) {
    return <ErrorState message="Bağlantınızı kontrol edip tekrar deneyin." onRetry={() => void Promise.all([state.refetch(), packages.refetch()])} />
  }
  if (state.data === undefined || !packages.data) return <SkeletonList rows={3} />
  if (!state.data) return <Banner message="Planı yalnız çalışma alanının sahibi yönetir." />

  const s = state.data
  const otherStore = s.store && s.store.store !== (Platform.OS === 'ios' ? 'app_store' : 'play_store')
  return (
    <View style={styles.stack}>
      <Status s={s} />
      {canBuy(s) && !otherStore ? <Offer s={s} packages={packages.data} workspaceId={workspaceId} onActive={onActive} /> : null}
      {otherStore ? <Banner message={`Bu plan ${storeLabel[s.store!.store]} üzerinden alındı; değişikliği orada yapın.`} /> : null}
    </View>
  )
}

function Status({ s }: { s: PurchaseState }) {
  const trialOver = s.plan === 'trial' && !!s.trialEndsAt && Date.parse(s.trialEndsAt) <= Date.now()
  const over = !s.store && !!s.licenseEndsAt && Date.parse(s.licenseEndsAt) <= Date.now()
  let title: string
  let body: string
  if (s.store) {
    title = `${s.store.studentLimit} öğrencilik ${s.store.months === 12 ? 'yıllık' : 'aylık'} plan`
    body = s.store.willRenew
      ? `${formatDateTr(s.store.expiresAt)} tarihinde kendiliğinden yenilenir.`
      : `İptal edildi. ${formatDateTr(s.store.expiresAt)} tarihine kadar kullanırsınız.`
  } else if (trialOver) {
    title = 'Deneme süreniz bitti'
    body = 'Verileriniz duruyor. Bir plan alınca kaldığınız yerden devam edersiniz.'
  } else if (over) {
    title = 'Planınızın süresi bitti'
    body = 'Verileriniz duruyor. Yenileyince kaldığınız yerden devam edersiniz.'
  } else if (s.plan === 'trial') {
    title = 'Ücretsiz deneme'
    body = s.trialEndsAt ? `${formatDateTr(s.trialEndsAt)} tarihine kadar sürer.` : 'Deneme sürüyor.'
  } else {
    title = 'Planınız sürüyor'
    body = s.licenseEndsAt ? `${formatDateTr(s.licenseEndsAt)} tarihine kadar geçerli.` : 'Süre sınırı yok.'
  }
  return (
    <Card style={styles.card}>
      <Text variant="title" accessibilityRole="header">
        {title}
      </Text>
      <Text tone="muted">{body}</Text>
      <Text tone="muted">
        {s.activeStudents} aktif öğrenci{s.studentLimit ? `, sınır ${s.studentLimit}` : ''}
      </Text>
    </Card>
  )
}

function Offer({ s, packages, workspaceId, onActive }: { s: PurchaseState; packages: LicensePackage[]; workspaceId: string; onActive: () => void }) {
  const { c } = useTheme()
  const apiKey = usePurchaseKey()!
  const qc = useQueryClient()
  const fitting = packageForStudents(packages, s.activeStudents)
  const [months, setMonths] = useState<PackageMonths>(s.store?.months === 1 ? 1 : 12)
  const [limit, setLimit] = useState(Math.max(fitting?.studentLimit ?? 0, s.store?.studentLimit ?? 0))
  const [busy, setBusy] = useState<'buy' | 'restore' | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const products = useQuery({
    queryKey: ['purchase', 'products', workspaceId],
    enabled: !!fitting,
    // Fiyat nesnesi cihazda kalır, kalıcı önbelleğe yazılmaz.
    meta: { persist: false },
    queryFn: async () => {
      await connectStore(apiKey, workspaceId)
      return loadProducts(packages)
    },
  })

  if (!fitting) {
    return <Banner title={`${s.activeStudents} aktif öğrenciniz var`} message="Paketlerimiz bu sayıyı karşılamıyor. Daha › Destek'ten bize yazın." />
  }
  if (products.isError) return <ErrorState title={`${STORE_NAME} paketleri yüklenemedi`} message="Bağlantınızı kontrol edip tekrar deneyin." onRetry={() => void products.refetch()} />
  if (!products.data) return <SkeletonList rows={3} />

  const chosen = products.data[productId(limit, months)]
  const isCurrent = !!s.store?.willRenew && s.store.studentLimit === limit && s.store.months === months

  /** Mağaza "tamam" dese de plan ancak sunucu doğrulayınca açılır. */
  async function confirm() {
    const res = await api<{ state: PurchaseState | null }>('/api/mobile/purchase', { body: { workspaceId }, auth: true })
    void qc.invalidateQueries({ queryKey: ['purchase', 'state'] })
    if (!res.ok) setProblem(res.error)
    else if (!res.data.state?.store) setProblem('Bu mağaza hesabında süren bir plan bulunamadı.')
    else onActive()
  }

  async function run(kind: 'buy' | 'restore') {
    setBusy(kind)
    setProblem(null)
    try {
      if (kind === 'buy') {
        if (await buy(chosen, s.store)) await confirm()
      } else {
        await restore()
        await confirm()
      }
    } catch {
      setProblem(kind === 'buy' ? `Satın alma tamamlanamadı. ${STORE_NAME} hesabınızı kontrol edip tekrar deneyin.` : 'Geri yüklenemedi. Tekrar deneyin.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <SegmentedControl
        label="Ödeme dönemi"
        options={[
          { value: '12', label: 'Yıllık' },
          { value: '1', label: 'Aylık' },
        ]}
        value={String(months) as '1' | '12'}
        onChange={v => setMonths(v === '12' ? 12 : 1)}
      />
      <View accessibilityRole="radiogroup" accessibilityLabel="Paket" style={styles.options}>
        {packages.map(p => {
          const product = products.data[productId(p.studentLimit, months)]
          if (!product) return null
          const small = s.activeStudents > p.studentLimit
          const selected = limit === p.studentLimit
          const name = `${p.studentLimit} öğrenciye kadar`
          return (
            <Pressable
              key={p.studentLimit}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected, disabled: small }}
              accessibilityLabel={`${name}, ${product.priceString} ${months === 12 ? 'yıllık' : 'aylık'}`}
              disabled={small}
              onPress={() => setLimit(p.studentLimit)}
              style={[styles.option, { borderColor: selected ? c.primary : c.border, backgroundColor: c.card, borderWidth: selected ? 2 : 1, padding: space[4] - (selected ? 1 : 0) }, small && styles.dim]}
            >
              <View style={styles.flex}>
                <Text style={styles.strong}>{name}</Text>
                {small ? (
                  <Text variant="small" tone="muted">
                    {s.activeStudents} aktif öğrenciniz sığmıyor
                  </Text>
                ) : null}
              </View>
              <View style={styles.price}>
                <Text variant="title">{product.priceString}</Text>
                <Text variant="small" tone="muted">
                  {months === 12 ? 'yıllık' : 'aylık'}
                </Text>
              </View>
            </Pressable>
          )
        })}
      </View>

      <View style={styles.points}>
        {['Bütün özellikler her pakette var.', 'Öğrenci ve veli hesapları ücretsiz.', 'Aynı hesapla web panelinde de geçerli.'].map(point => (
          <View key={point} style={styles.point}>
            <Icon name={{ ios: 'checkmark', android: 'check' }} size={18} color="primary" />
            <Text style={styles.flex}>{point}</Text>
          </View>
        ))}
      </View>

      {problem ? <Banner tone="warning" message={problem} /> : null}
      <Button
        label={isCurrent ? 'Şu anki planınız' : 'Devam et'}
        disabled={!chosen || isCurrent || busy !== null}
        loading={busy === 'buy'}
        onPress={() => void run('buy')}
      />
      <Text variant="small" tone="muted">
        Plan {months === 12 ? 'her yıl' : 'her ay'} kendiliğinden yenilenir. Bitiş tarihinden en az 24 saat önce {STORE_NAME}{' '}
        aboneliklerinizden iptal edebilirsiniz. Ödeme {STORE_NAME} hesabınızdan alınır.
      </Text>
      {s.store ? <Button label="Aboneliği yönet" variant="secondary" onPress={() => void manage()} /> : null}
      <Button label="Satın alımı geri yükle" variant="ghost" loading={busy === 'restore'} disabled={busy !== null} onPress={() => void run('restore')} />
      <View style={styles.links}>
        {(
          [
            ['Koşullar', '/kosullar'],
            ['Gizlilik', '/gizlilik'],
          ] as const
        ).map(([label, path]) => (
          <Pressable key={path} accessibilityRole="link" accessibilityLabel={label} onPress={() => openSite(path)} style={styles.link}>
            <Text variant="small" tone="muted" style={styles.underline}>
              {label}
            </Text>
          </Pressable>
        ))}
      </View>
    </>
  )
}

const styles = StyleSheet.create({
  stack: { gap: space[4] },
  card: { gap: space[1] },
  options: { gap: space[3] },
  option: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: MIN_TOUCH, borderRadius: radius.lg, borderCurve: 'continuous' },
  dim: { opacity: 0.55 },
  flex: { flex: 1 },
  strong: { fontWeight: '600' },
  points: { gap: space[2] },
  point: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  price: { alignItems: 'flex-end' },
  links: { flexDirection: 'row', justifyContent: 'center', gap: space[6] },
  link: { minHeight: MIN_TOUCH, justifyContent: 'center' },
  underline: { textDecorationLine: 'underline' },
})
