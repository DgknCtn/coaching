import { useEffect, useState } from 'react'
import { Pressable, Share, StyleSheet, View } from 'react-native'

import { PARENT_STEPS } from '@/demo/parent'
import { STUDENT_STEPS } from '@/demo/student'
import { TEACHER_STEPS } from '@/demo/teacher'
import { measureDemo } from '@/lib/measure'
import { onboarding, useOnboardingRole } from '@/lib/onboarding'
import { MIN_TOUCH, space, useTheme } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { Screen } from '@/ui/screen'
import { Text } from '@/ui/text'

const STEPS = { teacher: TEACHER_STEPS, student: STUDENT_STEPS, parent: PARENT_STEPS }

// Öğrenci ve veli hesap açmaz (öğretmeni açar); öğretmeni İZ'de değilse ona
// hazır mesajla haber verir (§5.4).
const INVITE = {
  student: { label: 'Öğretmenin henüz İZ kullanmıyor mu?', message: 'Hocam, ödevlerimi İZ’den takip etmek istiyorum. Bakar mısınız? https://www.matematiginmuhendisi.com' },
  parent: { label: 'Öğretmeniniz henüz İZ kullanmıyor mu?', message: 'Merhaba, çocuğumun ödevlerini İZ’den takip etmek isterim. Bakabilir misiniz? https://www.matematiginmuhendisi.com' },
}

// DOKUNARAK DENEME (docs/mobil-ux-plan.md §5.2): örnek veriyle, hesapsız ve
// ağsız. En çok 3 adım; "Geç" her adımda. Satış/fiyat yok
// (apps/web/tests/mobile-store-copy.test.ts).
export default function Demo() {
  const role = useOnboardingRole() ?? 'teacher'
  const steps = STEPS[role]
  const [i, setI] = useState(0)
  const [done, setDone] = useState(false)
  const { c } = useTheme()
  const { title, Body, free } = steps[i]
  const last = i === steps.length - 1
  const finish = () => {
    measureDemo(role, last && (done || free) ? 'bitti' : 'gec')
    void onboarding.complete()
  }
  useEffect(() => measureDemo(role, 'basla'), [role])

  return (
    <Screen>
      <View style={styles.top}>
        <View style={styles.bars} accessible accessibilityRole="progressbar" accessibilityLabel={`${i + 1}. adım, toplam ${steps.length}`}>
          {steps.map((s, n) => (
            <View key={s.title} style={[styles.bar, { backgroundColor: c.primary, opacity: n <= i ? 1 : 0.22 }]} />
          ))}
        </View>
        <Pressable accessibilityRole="button" onPress={finish} hitSlop={8} style={styles.skip}>
          <Text tone="primary" style={styles.bold}>
            Geç
          </Text>
        </Pressable>
      </View>
      <Text variant="heading" accessibilityRole="header">
        {title}
      </Text>
      <Body key={i} onDone={() => setDone(true)} />
      <View style={styles.actions}>
        {last ? (
          <>
            {done || free ? <Button label="Giriş yap" onPress={finish} /> : null}
            {role !== 'teacher' ? <Button label={INVITE[role].label} variant="ghost" onPress={() => void Share.share({ message: INVITE[role].message }).catch(() => {})} /> : null}
          </>
        ) : done || free ? (
          <Button
            label="Devam"
            onPress={() => {
              setDone(false)
              setI(i + 1)
            }}
          />
        ) : null}
      </View>
    </Screen>
  )
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: space[4] },
  bars: { flex: 1, flexDirection: 'row', gap: space[1] },
  bar: { flex: 1, height: 4, borderRadius: 2 },
  skip: { minHeight: MIN_TOUCH, justifyContent: 'center', paddingHorizontal: space[2] },
  bold: { fontWeight: '600' },
  actions: { marginTop: 'auto', gap: space[2] },
})
