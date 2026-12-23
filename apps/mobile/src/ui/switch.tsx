import { Platform, Switch as RNSwitch, type SwitchProps } from 'react-native'
import { useTheme } from '@/theme/tokens'

/** Aç/kapa anahtarı. Android topuzu renk verilmezse Material'ın camgöbeğinde çıkıyor. */
export function Switch({ style, ...props }: SwitchProps & { accessibilityLabel: string }) {
  const { c } = useTheme()
  // RN iOS'ta anahtarı `flex-start` ile satırın üstüne yaslıyor; uzun satırda ortada dursun.
  return <RNSwitch trackColor={{ true: c.primary }} thumbColor={Platform.OS === 'android' ? '#FFFFFF' : undefined} style={[{ alignSelf: 'center' }, style]} {...props} />
}
