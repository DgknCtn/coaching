import { useState } from 'react'
import { Modal, StyleSheet, View } from 'react-native'
import { radius, space, useTheme } from '@/theme/tokens'
import { Button } from './button'
import { Text } from './text'
import { TextField } from './text-field'

// ONAY PENCERESİ. Kalıcı silme gibi geri alınamaz işlerde `confirmText`
// verilir: kullanıcı o kelimeyi yazmadan onay düğmesi açılmaz (§5.3).
export function Dialog({
  visible,
  title,
  message,
  confirmLabel,
  destructive = false,
  confirmText,
  onConfirm,
  onCancel,
}: {
  visible: boolean
  title: string
  message: string
  confirmLabel: string
  destructive?: boolean
  confirmText?: string
  onConfirm: () => void
  onCancel: () => void
}) {
  const { c } = useTheme()
  const [typed, setTyped] = useState('')
  const ok = !confirmText || typed.trim().toLocaleUpperCase('tr') === confirmText.toLocaleUpperCase('tr')
  const close = (fn: () => void) => {
    setTyped('')
    fn()
  }
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={() => close(onCancel)}>
      <View style={styles.dim}>
        <View accessibilityViewIsModal style={[styles.box, { backgroundColor: c.card }]}>
          <Text variant="title" accessibilityRole="header">
            {title}
          </Text>
          <Text tone="muted">{message}</Text>
          {confirmText ? (
            <TextField label={`Onaylamak için "${confirmText}" yazın`} value={typed} onChangeText={setTyped} autoCapitalize="characters" />
          ) : null}
          <View style={styles.actions}>
            <Button label="Vazgeç" variant="secondary" onPress={() => close(onCancel)} />
            <Button label={confirmLabel} variant={destructive ? 'destructive' : 'primary'} disabled={!ok} onPress={() => close(onConfirm)} />
          </View>
        </View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  dim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: space[6] },
  box: { borderRadius: radius.sheet, padding: space[5], gap: space[3] },
  actions: { gap: space[2], marginTop: space[2] },
})
