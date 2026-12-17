import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useLocalSearchParams } from 'expo-router'

import { PAYMENT_METHOD_LABEL, PAYMENT_METHODS, parseLiraToKurus, type PaymentMethod } from '@iz/shared/finance'
import { ACCRUAL_KIND_LABEL, monthLabel } from '@iz/shared/finance-ledger'
import { formatDateTr } from '@iz/shared/format'
import { todayDateString } from '@iz/shared/homework-status'
import { formatTl, useAddPayment, useDeleteNotice, useStudentFinance } from '@/teacher/finance-queries'
import { radius, space, useTheme } from '@/theme/tokens'
import { BackLink } from '@/ui/back-link'
import { Button } from '@/ui/button'
import { Chips } from '@/ui/chips'
import { Screen } from '@/ui/screen'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'
import { queryFallback } from '@/ui/query-fallback'

// ÖĞRENCİ FİNANSI — bakiye, tahsilat girişi, veli ödeme bildirimleri ve son
// hareketler. Web /teacher/finans/[id] ile aynı defter. Ücret modeli,
// fiyat sürümü ve tahakkuk düzeltme web'de.
const NOTICE: Record<string, string> = { pending: 'Bekliyor', confirmed: 'Onaylandı', rejected: 'Reddedildi' }

export default function StudentFinance() {
  const { c } = useTheme()
  const { id, ay } = useLocalSearchParams<{ id: string; ay?: string }>()
  const month = ay && /^\d{4}-\d{2}$/.test(ay) ? ay : todayDateString().slice(0, 7)
  const q = useStudentFinance(id, month)
  const add = useAddPayment()
  const del = useDeleteNotice()
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<PaymentMethod>('havale')
  const [note, setNote] = useState('')
  const kurus = parseLiraToKurus(amount)
  const d = q.data

  const moves = d
    ? [
        ...d.accruals.slice(0, 15).map(a => ({ id: `a${a.id}`, date: a.date, label: ACCRUAL_KIND_LABEL[a.kind], kurus: a.amountKurus, sign: 1 })),
        ...d.payments.slice(0, 15).map(p => ({ id: `p${p.id}`, date: p.date, label: `Tahsilat · ${PAYMENT_METHOD_LABEL[p.method] ?? p.method}`, kurus: p.amountKurus, sign: -1 })),
      ]
        .sort((x, y) => y.date.localeCompare(x.date))
        .slice(0, 20)
    : []

  return (
    <Screen>
      <BackLink label="Finans" />
      {queryFallback(q, { what: 'Finans bilgileri' }) ?? (!d ? (
        <Text tone="muted">Öğrenci bulunamadı.</Text>
      ) : (
        <>
          <Text variant="heading" accessibilityRole="header">
            {d.fullName}
          </Text>
          <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
            <Text variant="caption" tone="muted">
              Güncel bakiye
            </Text>
            <Text variant="title" style={{ fontVariant: ['tabular-nums'], color: d.summary.currentBalanceKurus > 0 ? c.destructive : c.success }}>
              {d.summary.currentBalanceKurus < 0 ? `${formatTl(-d.summary.currentBalanceKurus)} alacaklı` : formatTl(d.summary.currentBalanceKurus)}
            </Text>
            <Text variant="small" tone="muted">
              {monthLabel(month)}: tahakkuk {formatTl(d.summary.periodAccruedKurus)} · tahsil {formatTl(d.summary.periodCollectedKurus)}
            </Text>
          </View>

          <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
            <Text style={{ fontWeight: '600' }} accessibilityRole="header">
              Tahsilat ekle
            </Text>
            <TextField label="Tutar (TL)" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="ör. 1.250" />
            <Chips label="Yöntem" options={PAYMENT_METHODS.map(m => ({ value: m, label: PAYMENT_METHOD_LABEL[m] }))} value={method} onChange={v => v && setMethod(v as PaymentMethod)} />
            <TextField label="Not (isteğe bağlı)" value={note} onChangeText={setNote} maxLength={500} />
            <Button
              label="Kaydet"
              disabled={!kurus}
              loading={add.isPending}
              onPress={() =>
                add.mutate(
                  { studentId: id!, paidOn: todayDateString(), amountKurus: kurus!, method, note },
                  {
                    onSuccess: () => {
                      setAmount('')
                      setNote('')
                    },
                  }
                )
              }
            />
            <Text variant="caption" tone="muted">
              Tahsilat en eski açık borçtan başlayarak kapatır.
            </Text>
          </View>

          {d.notices.length ? (
            <View style={styles.block}>
              <Text style={{ fontWeight: '600' }} accessibilityRole="header">
                Veli ödeme bildirimleri
              </Text>
              {d.notices.map(n => (
                <View key={n.id} style={[styles.card, styles.row, { backgroundColor: c.card, borderColor: c.border }]}>
                  <View style={styles.flex}>
                    <Text>{monthLabel(n.monthStart.slice(0, 7))}</Text>
                    <Text variant="caption" tone="muted">
                      {NOTICE[n.status] ?? n.status}
                      {n.note ? ` · ${n.note}` : ''}
                    </Text>
                  </View>
                  <Button label="Sil" variant="ghost" onPress={() => del.mutate(n.id)} />
                </View>
              ))}
              <Text variant="caption" tone="muted">
                Bildirim para kaydı değildir; ödeme geldiyse yukarıdan tahsilat olarak girin.
              </Text>
            </View>
          ) : null}

          <View style={styles.block}>
            <Text style={{ fontWeight: '600' }} accessibilityRole="header">
              Son hareketler
            </Text>
            {moves.length === 0 ? <Text tone="muted">Kayıt yok.</Text> : null}
            {moves.map(m => (
              <View key={m.id} style={[styles.row, styles.line, { borderColor: c.border }]}>
                <Text variant="small" tone="muted" style={{ width: 92 }}>
                  {formatDateTr(m.date)}
                </Text>
                <Text variant="small" style={styles.flex}>
                  {m.label}
                </Text>
                <Text variant="small" style={{ fontVariant: ['tabular-nums'], color: m.sign < 0 ? c.success : c.foreground }}>
                  {m.sign < 0 ? '−' : ''}
                  {formatTl(m.kurus)}
                </Text>
              </View>
            ))}
          </View>
        </>
      ))}
    </Screen>
  )
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.lg, padding: space[3], gap: space[2] },
  block: { gap: space[2] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  line: { borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: space[2] },
  flex: { flex: 1 },
})
