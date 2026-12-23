import { useState } from 'react'
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native'
import Animated, { cubicBezier } from 'react-native-reanimated'
import { motion } from '@/theme/tokens'
import { useReducedMotion } from './motion'

const AnimatedPressable = Animated.createAnimatedComponent(Pressable)
const EASE_OUT = cubicBezier(0.23, 1, 0.32, 1)

/**
 * Basınca hafifçe küçülen düğme; geri bildirim parmak değince gelir.
 * "Hareketi azalt" açıkken yalnız soluklaşır. Tam genişlik satırda
 * kullanılmaz: satır küçülünce bütün ekran eziliyor gibi durur (Card).
 */
export function PressableScale({ style, onPressIn, onPressOut, ...rest }: Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle> }) {
  const [pressed, setPressed] = useState(false)
  const reduced = useReducedMotion()
  return (
    <AnimatedPressable
      onPressIn={e => {
        setPressed(true)
        onPressIn?.(e)
      }}
      onPressOut={e => {
        setPressed(false)
        onPressOut?.(e)
      }}
      style={[
        style,
        {
          transform: [{ scale: pressed && !reduced ? 0.97 : 1 }],
          transitionProperty: 'transform',
          transitionDuration: motion.fast,
          transitionTimingFunction: EASE_OUT,
        },
        pressed && reduced && { opacity: 0.85 },
      ]}
      {...rest}
    />
  )
}
