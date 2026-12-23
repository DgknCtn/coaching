import { createWidget, type WidgetEnvironment } from 'expo-widgets'
import { Circle, HStack, Spacer, Text, VStack } from '@expo/ui/swift-ui'
import { containerBackground, font, foregroundStyle, frame, lineLimit, minimumScaleFactor } from '@expo/ui/swift-ui/modifiers'
import type { WidgetDay } from '@iz/shared/student-widget'

function Today(props: WidgetDay, env: WidgetEnvironment) {
  'widget'
  // Bu gövde ayrı bir çalışma ortamında çalışır: dışarıdaki sabitler görünmez.
  const dark = env.colorScheme === 'dark'
  const bg = dark ? '#14100D' : '#F6EFE8'
  const ink = dark ? '#F5EFEA' : '#1F1611'
  const soft = dark ? '#C9BCB1' : '#6B5B50'
  const brand = dark ? '#F0834E' : '#B8430F'
  const rest = dark ? '#3B332C' : '#E2D3C5'
  return (
    <VStack alignment="leading" spacing={4} modifiers={[containerBackground(bg, 'widget'), frame({ maxWidth: 9999, maxHeight: 9999, alignment: 'topLeading' })]}>
      <Text modifiers={[font({ size: 14, weight: 'semibold' }), foregroundStyle(soft)]}>{props.title}</Text>
      {props.count ? <Text modifiers={[font({ size: 34, weight: 'bold' }), foregroundStyle(ink)]}>{props.count}</Text> : null}
      <Text modifiers={[font({ size: 14, weight: 'medium' }), foregroundStyle(ink), lineLimit(3), minimumScaleFactor(0.8)]}>{props.line}</Text>
      <Spacer />
      {props.streak ? <Text modifiers={[font({ size: 13, weight: 'semibold' }), foregroundStyle(brand)]}>{props.streak}</Text> : null}
      <HStack spacing={6}>
        {(props.dots ?? []).map((s, i) => (
          <Circle key={i} modifiers={[foregroundStyle(s === 'done' ? brand : s === 'today' ? ink : rest), frame({ width: 10, height: 10 })]} />
        ))}
      </HStack>
    </VStack>
  )
}

export default createWidget<WidgetDay>('BugununIzi', Today)
