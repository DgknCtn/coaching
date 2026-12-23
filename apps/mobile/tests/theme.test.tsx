/// <reference types="node" />
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { ReactNode } from 'react'
import { StyleSheet, type TextStyle, type ViewStyle } from 'react-native'
import { fireEvent, render, renderHook, screen } from '@testing-library/react-native'
import { brandColors, colors, fonts, radius, shadows, type } from '@iz/shared/design-tokens'
import config from '../app.config'
import { SurfaceTone, useTheme } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { Card } from '@/ui/card'
import { Text } from '@/ui/text'

// TASARIM SİSTEMİ v2 (docs/mobil-ux-plan.md §4): tema, yazı tipi, kart, düğme.

const flat = <T,>(style: unknown) => StyleSheet.flatten(style as never) as T

test('nötr zemin web ile aynı; marka renkleri temanın içinde', async () => {
  const { c } = (await renderHook(useTheme)).result.current
  expect(c.background).toBe(colors.light.background)
  expect(c.trail).toBe(brandColors.light.trail)
})

test('sıcak zemin (öğrenci, karşılama) kart, çizgi ve soluk yüzeyi birlikte değiştirir', async () => {
  const wrapper = ({ children }: { children: ReactNode }) => <SurfaceTone value="warm">{children}</SurfaceTone>
  const { c } = (await renderHook(useTheme, { wrapper })).result.current
  const { canvasWarm, cardWarm, borderWarm, mutedWarm } = brandColors.light
  expect(c).toMatchObject({ background: canvasWarm, card: cardWarm, border: borderWarm, muted: mutedWarm })
  expect(c.foreground).toBe(colors.light.foreground)
})

test('metin gömülü yazı tipini kullanır; başlık Bricolage, gövde Inter', async () => {
  await render(
    <>
      <Text variant="heading">Başlık</Text>
      <Text>Gövde</Text>
      <Text tone="success">Tamam</Text>
    </>,
  )
  expect(flat<TextStyle>(screen.getByText('Başlık').props.style).fontFamily).toBe(fonts.heading)
  expect(flat<TextStyle>(screen.getByText('Gövde').props.style).fontFamily).toBe(fonts.text)
  // Dolgu yeşili metin rengi değil: krem zeminde AA'nın altında kalıyor.
  expect(flat<TextStyle>(screen.getByText('Tamam').props.style).color).toBe(colors.light.successForeground)
})

test('kart kenarlıksız: açık temada iki katmanlı gölge, köşe 20', async () => {
  await render(
    <Card testID="kart">
      <Text>İçerik</Text>
    </Card>,
  )
  const s = flat<ViewStyle>(screen.getByTestId('kart').props.style)
  expect(s.borderWidth ?? 0).toBe(0)
  expect(s.borderRadius).toBe(radius.card)
  expect(s.boxShadow).toBe(shadows.card)
})

test('düğme köşesi 16; basınca küçülür, bırakınca döner', async () => {
  const onPress = jest.fn()
  await render(<Button label="Kaydet" onPress={onPress} />)
  const scale = () => flat<ViewStyle>(screen.getByLabelText('Kaydet').props.style).transform
  expect(flat<ViewStyle>(screen.getByLabelText('Kaydet').props.style).borderRadius).toBe(radius.button)
  await fireEvent(screen.getByLabelText('Kaydet'), 'pressIn')
  expect(scale()).toEqual([{ scale: 0.97 }])
  await fireEvent(screen.getByLabelText('Kaydet'), 'pressOut')
  expect(scale()).toEqual([{ scale: 1 }])
  await fireEvent.press(screen.getByLabelText('Kaydet'))
  expect(onPress).toHaveBeenCalledTimes(1)
})

test('yazı tipleri derlemeye gömülür: ölçekteki her ağırlığın dosyası var', () => {
  const plugin = config.plugins?.find(p => Array.isArray(p) && p[0] === 'expo-font') as
    | [string, { ios: { fonts: string[] }; android: { fonts: { fontFamily: string; fontDefinitions: { path: string; weight: number }[] }[] } }]
    | undefined
  expect(plugin).toBeTruthy()
  const { ios, android } = plugin![1]
  for (const path of [...ios.fonts, ...android.fonts.flatMap(f => f.fontDefinitions.map(d => d.path))]) {
    expect([path, existsSync(join(__dirname, '..', path))]).toEqual([path, true])
  }
  const weights = Object.fromEntries(android.fonts.map(f => [f.fontFamily, f.fontDefinitions.map(d => d.weight)]))
  // Gövdede 400 yanında elle verilen 500/600/700 de var ("fontWeight: '600'").
  expect(weights[fonts.text]).toEqual([400, 500, 600, 700])
  for (const v of Object.values(type)) if ('fontWeight' in v) expect(weights[v.fontFamily]).toContain(Number(v.fontWeight))
})
