import { useState } from 'react'
import { Image, Pressable, StyleSheet, View } from 'react-native'
import { toast } from '@/ui/toast'
import { Text } from '@/ui/text'
import { MIN_TOUCH, space, useTheme } from '@/theme/tokens'

// SEÇENEKLİ UYGULAMA SİMGESİ (mobil-ux-plan U7). Adlar app.config.ts ile aynı.

const ICONS = [
  { name: null, label: 'Krem', source: require('../../assets/images/simge/krem-kucuk.png') },
  { name: 'Gece', label: 'Gece', source: require('../../assets/images/simge/gece-kucuk.png') },
  { name: 'Seftali', label: 'Şeftali', source: require('../../assets/images/simge/seftali-kucuk.png') },
] as const

type Module = typeof import('expo-alternate-app-icons')

/** Modülü içermeyen eski derlemede bölüm hiç çizilmez. */
function load(): Module | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const m = require('expo-alternate-app-icons') as Module
    return m.supportsAlternateIcons ? m : null
  } catch {
    return null
  }
}

export function IconPicker() {
  const { c } = useTheme()
  const [icons] = useState(load)
  const [current, setCurrent] = useState<string | null>(() => icons?.getAppIconName() ?? null)
  if (!icons) return null

  async function choose(name: (typeof ICONS)[number]['name']) {
    if (name === current) return
    try {
      await icons!.setAlternateAppIcon(name)
      setCurrent(name)
    } catch {
      toast.error('Simge değiştirilemedi; tekrar deneyin.')
    }
  }

  return (
    <View style={styles.root} accessibilityRole="radiogroup" accessibilityLabel="Uygulama simgesi">
      <Text variant="heading" accessibilityRole="header">
        Uygulama simgesi
      </Text>
      <View style={styles.row}>
        {ICONS.map(i => {
          const on = i.name === current
          return (
            <Pressable key={i.label} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={i.label} onPress={() => void choose(i.name)} style={styles.item}>
              <View style={[styles.frame, { borderColor: on ? c.primary : 'transparent' }]}>
                <Image source={i.source} style={[styles.icon, { borderColor: c.border }]} />
              </View>
              <Text style={on ? styles.on : undefined}>{i.label}</Text>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  root: { gap: space[2] },
  row: { flexDirection: 'row', gap: space[4] },
  item: { minWidth: MIN_TOUCH, alignItems: 'center', gap: space[1] },
  frame: { borderWidth: 2, borderRadius: 20, padding: 3 },
  icon: { width: 60, height: 60, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth },
  on: { fontWeight: '600' },
})
