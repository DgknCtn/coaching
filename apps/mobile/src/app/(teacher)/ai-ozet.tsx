import { useState } from 'react'
import { Share, StyleSheet, View } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import * as WebBrowser from 'expo-web-browser'

import { SITE_URL } from '@/lib/env'
import { useAcceptAiConsent, useAiConsent, useAiSummary } from '@/teacher/ai-queries'
import { radius, space, useTheme } from '@/theme/tokens'
import { BackLink } from '@/ui/back-link'
import { Button } from '@/ui/button'
import { Screen } from '@/ui/screen'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'
import { queryFallback } from '@/ui/query-fallback'

// YAPAY ZEKÂ ÖZETİ — web rapor panelinin aynısı. AÇIK ONAY (167 · Apple
// 5.1.2(i)): sağlayıcı adı ve giden veri ilk kullanımdan önce gösterilir;
// onaylanmadan üretim düğmeleri görünmez. Metin kaydedilmez; öğretmen
// düzenler, isterse paylaşım sayfasıyla kendisi iletir.
const KIND = { coach: 'Koç için haftalık özet', parent: 'Veli mesajı taslağı' } as const

export default function AiSummary() {
  const { c } = useTheme()
  const { id } = useLocalSearchParams<{ id: string }>()
  const consent = useAiConsent()
  const accept = useAcceptAiConsent()
  const gen = useAiSummary()
  const [text, setText] = useState('')
  const [remaining, setRemaining] = useState<number | null>(null)

  const run = (kind: 'coach' | 'parent') =>
    gen.mutate(
      { studentId: id!, kind },
      {
        onSuccess: r => {
          setText(r.text)
          setRemaining(r.remaining)
        },
      }
    )

  return (
    <Screen>
      <BackLink label="Öğrenci" />
      <Text variant="heading" accessibilityRole="header">
        Yapay zekâ özeti
      </Text>
      <Text variant="small" tone="muted">
        Son haftanın ödev, teslim, onay, durum bildirimi ve kitap ilerlemesi sayılarından taslak üretir. Taslağı kontrol edip düzenledikten sonra kullanın.
      </Text>

      {queryFallback(consent, { what: 'Yapay zekâ izni' })}
      {consent.data === false ? (
        <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
          <Text variant="small">
            Özet oluşturduğunuzda öğrencinin son haftasına ait sayılar (ödev, teslim, onay, durum bildirimi), sınav türü, sınıf düzeyi ve kitap adları{' '}
            <Text variant="small" style={{ fontWeight: '600' }}>
              Vercel AI Gateway aracılığıyla Anthropic (Claude) modeline
            </Text>{' '}
            gönderilir. Öğrencinin adı, mesajları ve notlarınız gönderilmez. Üretilen metin kaydedilmez.
          </Text>
          <Button label="Gizlilik Politikası" variant="ghost" onPress={() => void WebBrowser.openBrowserAsync(`${SITE_URL}/gizlilik`)} />
          <Button label="Anladım, onaylıyorum" loading={accept.isPending} onPress={() => accept.mutate()} />
        </View>
      ) : consent.data ? (
        <>
          <View style={styles.row}>
            {(Object.keys(KIND) as (keyof typeof KIND)[]).map(k => (
              <View key={k} style={styles.flex}>
                <Button label={KIND[k]} variant={k === 'coach' ? 'primary' : 'secondary'} loading={gen.isPending && gen.variables?.kind === k} disabled={gen.isPending} onPress={() => run(k)} />
              </View>
            ))}
          </View>
          {text ? (
            <>
              <TextField label="Taslak" value={text} onChangeText={setText} multiline />
              {remaining !== null ? (
                <Text variant="caption" tone="muted">
                  Bu ay kalan hak: {remaining}
                </Text>
              ) : null}
              <Button label="Paylaş" variant="secondary" onPress={() => void Share.share({ message: text })} />
            </>
          ) : null}
        </>
      ) : (
        <Text tone="muted">Yükleniyor…</Text>
      )}
    </Screen>
  )
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.xl, padding: space[4], gap: space[3] },
  row: { flexDirection: 'row', gap: space[2] },
  flex: { flex: 1 },
})
