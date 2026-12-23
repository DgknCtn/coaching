import { useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'
import Svg, { Circle, Path, Rect, Text as SvgText } from 'react-native-svg'
import type { ParentWeekView } from '@iz/shared/loaders/parent-week'
import { trailCurve, trailNodes, trailPoints, trailSolidSegments } from '@iz/shared/week-trail'
import { fonts } from '@iz/shared/design-tokens'
import { useTheme } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { Sheet } from '@/ui/sheet'
import { Text } from '@/ui/text'
import { toast } from '@/ui/toast'

const W = 1080
const H = 1080
const PAD = 90
// Kart paylaşılan bir görseldir: telefonun temasından bağımsız, hep açık renk.
const INK = { paper: '#F6EFE8', card: '#FFFFFF', text: '#241A14', soft: '#6B5A50', line: '#EC6528', rest: '#E3D3C6' }

/** "Elif bu hafta 12 çalışmanın 9'unu bitirdi." satırlara bölünür (SVG kendisi bölmez). */
function wrap(text: string, max: number): string[] {
  const lines: string[] = []
  for (const word of text.split(' ')) {
    const last = lines.at(-1)
    if (last !== undefined && `${last} ${word}`.length <= max) lines[lines.length - 1] = `${last} ${word}`
    else lines.push(word)
  }
  return lines
}

/**
 * HAFTALIK KART (docs/mobil-ux-plan.md §6.3): velinin paylaşabileceği görsel
 * özet. Çocuğun yalnız ilk adı yer alır; öğretmen ve kurum adı yazılmaz.
 */
export function WeekCardSheet({ visible, onClose, line, week }: { visible: boolean; onClose: () => void; line: string; week: ParentWeekView }) {
  const { c } = useTheme()
  const svg = useRef<Svg>(null)
  const [busy, setBusy] = useState(false)
  const [width, setWidth] = useState(0)

  async function share() {
    setBusy(true)
    try {
      const png = await new Promise<string>(done => svg.current!.toDataURL(done, { width: W, height: H }))
      const file = new File(Paths.cache, 'iz-haftalik-kart.png')
      if (file.exists) file.delete()
      file.create()
      file.write(Uint8Array.from(atob(png.replace(/\s/g, '')), ch => ch.charCodeAt(0)))
      if (!(await Sharing.isAvailableAsync())) throw new Error('Bu cihazda görsel paylaşımı kullanılamıyor.')
      await Sharing.shareAsync(file.uri, { mimeType: 'image/png', dialogTitle: 'Haftalık kart', UTI: 'public.png' })
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Kart hazırlanamadı.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet visible={visible} onClose={onClose} title="Haftalık kart">
      <View
        style={[styles.preview, { borderColor: c.border }]}
        onLayout={e => setWidth(e.nativeEvent.layout.width)}
        accessible
        accessibilityRole="image"
        accessibilityLabel={`Paylaşılacak kart: ${line}`}
      >
        {width ? (
          <Svg ref={svg} width={width} height={(width * H) / W} viewBox={`0 0 ${W} ${H}`}>
            <Drawing line={line} week={week} />
          </Svg>
        ) : null}
      </View>
      <Text variant="small" tone="muted">
        Kartta yalnız çocuğunuzun ilk adı yazar.
      </Text>
      <Button label="Paylaş" loading={busy} onPress={() => void share()} />
    </Sheet>
  )
}

function Drawing({ line, week }: { line: string; week: ParentWeekView }) {
  const nodes = week.trail ? trailNodes(week.trail, week.today) : []
  const points = trailPoints(nodes.length, { width: W - PAD * 2, height: 200, inset: 40 }).map(p => ({ x: p.x + PAD, y: p.y + 500 }))
  const solid = trailSolidSegments(nodes)
  const counts = week.weeks.map(w => w.delivered)
  const max = Math.max(...counts, 1)
  const bar = (W - PAD * 2 - 24 * (counts.length - 1)) / Math.max(counts.length, 1)
  return (
    <>
      <Rect width={W} height={H} fill={INK.paper} />
      <SvgText x={PAD} y={150} fill={INK.line} fontFamily={fonts.heading} fontWeight="700" fontSize={64}>
        İZ
      </SvgText>
      {wrap(line, 26).map((l, i) => (
        <SvgText key={i} x={PAD} y={270 + i * 78} fill={INK.text} fontFamily={fonts.heading} fontWeight="700" fontSize={62}>
          {l}
        </SvgText>
      ))}
      {points.slice(0, -1).map((p, i) => (
        <Path key={i} d={trailCurve(p, points[i + 1])} fill="none" stroke={solid.includes(i) ? INK.line : INK.rest} strokeWidth={12} strokeLinecap="round" strokeDasharray={solid.includes(i) ? undefined : '1 26'} />
      ))}
      {nodes.map((n, i) => (
        <Circle key={n.date} cx={points[i].x} cy={points[i].y} r={n.state === 'done' ? 28 : 20} fill={n.state === 'done' ? INK.line : INK.paper} stroke={n.state === 'done' || n.state === 'today' || n.state === 'partial' ? INK.line : INK.rest} strokeWidth={8} />
      ))}
      {counts.map((v, i) => {
        const h = Math.max(6, (v / max) * 150)
        return <Rect key={i} x={PAD + i * (bar + 24)} y={930 - h} width={bar} height={h} rx={12} fill={i === counts.length - 1 ? INK.line : INK.rest} />
      })}
      <SvgText x={PAD} y={1000} fill={INK.soft} fontFamily={fonts.text} fontSize={32}>
        {`Son ${counts.length} haftada biten çalışma`}
      </SvgText>
    </>
  )
}

const styles = StyleSheet.create({
  preview: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, borderCurve: 'continuous', overflow: 'hidden' },
})
