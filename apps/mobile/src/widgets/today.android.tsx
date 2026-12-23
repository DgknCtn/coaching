import { createWidget, type WidgetEnvironment } from 'expo-widgets'
import { Box, Column, Row, Spacer, Text } from '@expo/ui/jetpack-compose'
import { background, cornerRadius, fillMaxSize, height, openURL, paddingAll, size, width } from '@expo/ui/jetpack-compose/modifiers'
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
    <Column verticalArrangement="center" modifiers={[fillMaxSize(), background(bg), cornerRadius(24), openURL('iz://'), paddingAll(16)]}>
      <Text color={soft} style={{ fontSize: 14, fontWeight: '600' }}>{props.title}</Text>
      {props.count ? <Text color={ink} style={{ fontSize: 30, fontWeight: 'bold' }}>{props.count}</Text> : null}
      <Text color={ink} style={{ fontSize: 14, fontWeight: '500' }}>{props.line}</Text>
      {props.streak ? <Text color={brand} style={{ fontSize: 13, fontWeight: '600' }}>{props.streak}</Text> : null}
      <Spacer modifiers={[height(8)]} />
      <Row>
        {(props.dots ?? []).map((s, i) => (
          <Row key={i}>
            <Box modifiers={[size(10, 10), background(s === 'done' ? brand : s === 'today' ? ink : rest), cornerRadius(5)]} />
            <Spacer modifiers={[width(6)]} />
          </Row>
        ))}
      </Row>
    </Column>
  )
}

export default createWidget<WidgetDay>('BugununIzi', Today)
