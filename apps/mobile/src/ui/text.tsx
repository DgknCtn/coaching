import { Text as RNText, type TextProps } from 'react-native'
import { MAX_FONT_SCALE, type, useTheme } from '@/theme/tokens'

type Variant = keyof typeof type
type Tone = 'default' | 'muted' | 'primary' | 'destructive' | 'success' | 'warning' | 'info'

export function Text({
  variant = 'body',
  tone = 'default',
  style,
  ...rest
}: TextProps & { variant?: Variant; tone?: Tone }) {
  const { c } = useTheme()
  const color = {
    default: c.foreground,
    muted: c.mutedForeground,
    primary: c.primary,
    destructive: c.destructive,
    success: c.successForeground,
    warning: c.warningForeground,
    info: c.infoForeground,
  }[tone]
  return <RNText maxFontSizeMultiplier={MAX_FONT_SCALE} style={[type[variant], { color }, style]} {...rest} />
}
