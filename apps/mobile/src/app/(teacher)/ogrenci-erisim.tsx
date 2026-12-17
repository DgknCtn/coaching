import { useState } from 'react'
import { Pressable, Share, StyleSheet, Switch, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { usePreventScreenCapture } from 'expo-screen-capture'

import { formatDateTr } from '@iz/shared/format'
import { SITE_URL } from '@/lib/env'
import { useAccessOp, useStudentAccess, type Issued, type MemberLoginRow } from '@/teacher/access-queries'
import { useStudentDetail } from '@/teacher/student-queries'
import { radius, space, useTheme } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { Chips } from '@/ui/chips'
import { Screen } from '@/ui/screen'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'
import { toast } from '@/ui/toast'
import { queryFallback } from '@/ui/query-fallback'
import { ActionItem, ActionRow } from '@/ui/action-row'

// GİRİŞ VE DAVET — web öğrenci sayfasındaki "Giriş bilgileri" ile aynı
// kurallar (lib/member-logins-core). PIN YALNIZ üretildiği yanıtta var;
// veritabanında özeti durur, bir daha gösterilemez. Bu ekranın görüntüsü
// alınamaz.

function IssuedBox({ issued }: { issued: Issued }) {
  const { c } = useTheme()
  const text =
    `Merhaba ${issued.name.split(' ')[0]}, İZ'e giriş bilgilerin:\n` +
    `Uygulama ya da ${SITE_URL}/login\n` +
    `Kullanıcı adı: ${issued.username}\nPIN: ${issued.pin}\nPIN'ini kimseyle paylaşma.`
  return (
    <View style={[styles.issued, { borderColor: c.primary, backgroundColor: c.muted }]}>
      <Text style={{ fontWeight: '600' }}>{issued.created ? 'Giriş oluşturuldu' : 'Yeni PIN oluşturuldu; eskisi artık çalışmaz'}</Text>
      <Text>Kullanıcı adı: <Text style={{ fontWeight: '700' }}>{issued.username}</Text></Text>
      <Text>PIN: <Text style={{ fontWeight: '700', letterSpacing: 2 }}>{issued.pin}</Text></Text>
      <Text variant="caption" tone="muted">PIN yalnız şimdi görünür. Öğrenciye ya da veliye iletin.</Text>
      <Button label="Paylaş" variant="secondary" onPress={() => void Share.share({ message: text })} />
    </View>
  )
}

export default function StudentAccess() {
  usePreventScreenCapture('ogrenci-erisim')
  const { c } = useTheme()
  const { id } = useLocalSearchParams<{ id: string }>()
  const detail = useStudentDetail(id)
  const q = useStudentAccess(id)
  const op = useAccessOp()
  const [consent, setConsent] = useState(false)
  const [issued, setIssued] = useState<Issued | null>(null)
  const [parentName, setParentName] = useState('')
  const [inviteRole, setInviteRole] = useState<'student' | 'parent'>('parent')
  const [inviteEmail, setInviteEmail] = useState('')
  const d = q.data
  const name = detail.data?.student?.full_name ?? 'Öğrenci'

  function run(body: Record<string, unknown>, who: string, success?: string) {
    op.mutate(body, {
      onSuccess: r => {
        if (typeof r.pin === 'string' && typeof r.username === 'string') setIssued({ username: r.username, pin: r.pin, created: !!r.created, name: who })
        else if (typeof r.link === 'string') {
          void Share.share({ message: r.link })
          toast.success('Davet bağlantısı oluşturuldu.')
        } else if (success) toast.success(success)
      },
    })
  }

  const row = (r: MemberLoginRow) => (
    <View key={r.profile_id} style={[styles.card, { borderColor: c.border, backgroundColor: c.card }]}>
      <Text style={{ fontWeight: '600' }}>{r.full_name}</Text>
      <Text variant="small" tone="muted">
        {r.has_code ? `Kullanıcı adı: ${r.username}` : 'E-posta ile giriş'}
        {r.has_code && !r.active ? ' · Kapalı' : ''}
        {r.active && r.locked ? ' · Geçici kilit (yanlış PIN)' : ''}
        {d?.requested.has(r.profile_id) ? ' · Yeni PIN istiyor' : ''}
      </Text>
      <ActionRow>
        {r.has_code ? (
          <>
            <ActionItem>
              <Button label="Yeni PIN" variant="secondary" loading={op.isPending} onPress={() => run({ op: 'renew', studentId: id, profileId: r.profile_id }, r.full_name)} />
            </ActionItem>
            {r.active ? (
              <ActionItem>
                <Button label="Girişi kapat" variant="ghost" onPress={() => run({ op: 'disable', studentId: id, profileId: r.profile_id }, r.full_name, 'Kullanıcı adı + PIN girişi kapatıldı.')} />
              </ActionItem>
            ) : null}
          </>
        ) : (
          <ActionItem>
            <Button label="Kullanıcı adı + PIN'e çevir" variant="secondary" onPress={() => run({ op: 'convert', studentId: id, profileId: r.profile_id, consent }, r.full_name)} />
          </ActionItem>
        )}
      </ActionRow>
    </View>
  )

  return (
    <Screen>
      <Pressable accessibilityRole="button" onPress={() => router.back()} hitSlop={12}>
        <Text tone="primary">‹ Öğrenci</Text>
      </Pressable>
      <Text variant="heading" accessibilityRole="header">
        Giriş ve davet
      </Text>
      <Text tone="muted">Öğrenciye ve veliye kullanıcı adı + 6 haneli PIN verin. PIN'ini unutan size giriş ekranından istek gönderir.</Text>
      {issued ? <IssuedBox issued={issued} /> : null}
      {queryFallback(q, { what: 'Giriş bilgileri' }) ?? (!d ? (
        <Text tone="muted">Giriş bilgileri alınamadı.</Text>
      ) : (
        <View style={styles.block}>
          {!d.consentGiven ? (
            <View style={styles.consent}>
              <Switch value={consent} onValueChange={setConsent} accessibilityLabel="Veli onayı" trackColor={{ true: c.primary }} />
              <Text variant="small" style={styles.flex}>
                <Text variant="small" style={{ fontWeight: '600' }}>Veli onayı: </Text>
                Velinin, öğrencinin çalışma verilerinin İZ&apos;de işlenmesine onay verdiğini teyit ediyorum. (Bir kez istenir; kayıt altına alınır.)
              </Text>
            </View>
          ) : null}

          <Text style={{ fontWeight: '600' }}>Öğrenci</Text>
          {d.rows.filter(r => r.role === 'student').map(row)}
          {!d.rows.some(r => r.role === 'student' && r.has_code) ? (
            <Button label="Öğrenciye giriş oluştur" loading={op.isPending} onPress={() => run({ op: 'issueStudent', studentId: id, consent }, name)} />
          ) : null}

          <Text style={{ fontWeight: '600' }}>Veliler</Text>
          {d.rows.filter(r => r.role === 'parent').length === 0 ? <Text variant="small" tone="muted">Bu öğrenciye bağlı veli yok.</Text> : null}
          {d.rows.filter(r => r.role === 'parent').map(row)}
          <TextField label="Velinin adı soyadı" value={parentName} onChangeText={setParentName} maxLength={120} />
          {parentName.trim() ? (
            <Button
              label="Veli girişi oluştur"
              variant="secondary"
              loading={op.isPending}
              onPress={() => run({ op: 'issueParent', studentId: id, parentName, consent }, parentName)}
            />
          ) : null}

          <View style={[styles.card, { borderColor: c.border, backgroundColor: c.card }]}>
            <Text style={{ fontWeight: '600' }}>Davet bağlantısı</Text>
            <Text variant="small" tone="muted">E-postasıyla girmek isteyen için. E-posta girilirse davet o adrese kilitlenir.</Text>
            <Chips label="Kime" options={[{ value: 'parent', label: 'Veli' }, { value: 'student', label: 'Öğrenci' }]} value={inviteRole} onChange={v => v && setInviteRole(v)} />
            {inviteRole === 'parent' ? (
              <TextField label="Velinin e-postası (isteğe bağlı)" value={inviteEmail} onChangeText={setInviteEmail} keyboardType="email-address" autoCapitalize="none" />
            ) : null}
            <Button label="Bağlantı oluştur ve paylaş" variant="secondary" loading={op.isPending} onPress={() => run({ op: 'invite', studentId: id, role: inviteRole, email: inviteEmail || undefined }, name)} />
            {d.invites.map(inv => (
              <View key={inv.id} style={styles.row}>
                <Text variant="small" style={styles.flex}>
                  {inv.role === 'parent' ? 'Veli' : 'Öğrenci'}
                  {inv.invited_email ? ` · ${inv.invited_email}` : ''} · {formatDateTr(inv.expires_at)} tarihine kadar
                </Text>
                <Button label="İptal" variant="ghost" onPress={() => run({ op: 'revokeInvite', studentId: id, invitationId: inv.id }, name, 'Davet iptal edildi.')} />
              </View>
            ))}
          </View>
        </View>
      ))}
    </Screen>
  )
}

const styles = StyleSheet.create({
  block: { gap: space[3] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  flex: { flex: 1 },
  card: { borderWidth: 1, borderRadius: radius.lg, padding: space[3], gap: space[2] },
  issued: { borderWidth: 2, borderRadius: radius.xl, padding: space[4], gap: space[2] },
  consent: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
})
