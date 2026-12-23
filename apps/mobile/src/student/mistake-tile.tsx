import { StyleSheet, View } from 'react-native'
import { formatIsoDayDate } from '@iz/shared/service-structure'
import type { MistakeView } from '@iz/shared/mistakes/load'
import { isDue } from '@iz/shared/mistakes/srs'
import { subjectTone } from '@iz/shared/subject-tone'
import { radius, space, subjectColors, useTheme } from '@/theme/tokens'
import { useLargeText } from '@/ui/action-row'
import { Icon } from '@/ui/icon'
import { PressableScale } from '@/ui/pressable-scale'
import { Text } from '@/ui/text'
import { PhotoThumb } from './mistake-photo'

/** Kaydın tekrar durumu, tek cümle. */
function reviewState(m: MistakeView, today: string): string {
  if (m.status === 'learned') return 'Öğrenildi'
  return isDue({ status: m.status, nextReviewOn: m.next_review_on }, today) ? 'Bugün tekrar et' : `Sıradaki tekrar ${formatIsoDayDate(m.next_review_on)}`
}

/** Defterin bir karesi: fotoğraf, konu, ders. Fotoğrafı olmayan kayıt kaynağını gösterir. */
export function MistakeTile({ mistake: m, today, onOpen }: { mistake: MistakeView; today: string; onOpen: () => void }) {
  const { c, scheme, surface } = useTheme()
  const large = useLargeText()
  const state = reviewState(m, today)
  const lines = large ? undefined : 1
  const badge = m.status === 'learned' ? 'Öğrenildi' : state === 'Bugün tekrar et' ? 'Bugün' : null
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${[m.topic, m.subject].filter(Boolean).join(', ')}. ${state}. Ayrıntıyı aç`}
      onPress={onOpen}
      style={[styles.tile, { backgroundColor: c.card }, surface]}
    >
      <View style={[styles.photo, large && styles.wide, { backgroundColor: c.muted }]}>
        {m.questionPhotoUrl ? (
          <PhotoThumb photo={{ url: m.questionPhotoUrl, path: m.question_photo_path }} />
        ) : (
          <View style={styles.noPhoto}>
            <Icon name={{ ios: 'text.page', android: 'description' }} size={28} color="mutedForeground" />
            <Text variant="small" tone="muted" numberOfLines={large ? undefined : 3} style={styles.center}>
              {[m.source, m.page_ref].filter(Boolean).join(' · ') || 'Fotoğraf yok'}
            </Text>
          </View>
        )}
        {badge ? (
          <View style={[styles.badge, { backgroundColor: m.status === 'learned' ? c.card : c.celebrate }]}>
            {m.status === 'learned' ? <Icon name={{ ios: 'checkmark', android: 'check' }} size={13} color="success" /> : null}
            <Text variant="caption" style={{ fontWeight: '600', color: m.status === 'learned' ? c.success : c.celebrateForeground }}>
              {badge}
            </Text>
          </View>
        ) : null}
      </View>
      <View style={styles.caption}>
        <View style={[styles.stripe, { backgroundColor: subjectColors[scheme][subjectTone(m.subject)] }]} />
        <View style={styles.flex}>
          <Text variant="small" numberOfLines={lines} style={{ fontWeight: '600' }}>
            {m.topic ?? m.subject}
          </Text>
          {m.topic ? (
            <Text variant="caption" tone="muted" numberOfLines={lines}>
              {m.subject}
            </Text>
          ) : null}
        </View>
      </View>
    </PressableScale>
  )
}

const styles = StyleSheet.create({
  tile: { flex: 1, borderRadius: radius.card, borderCurve: 'continuous' },
  photo: { aspectRatio: 1, borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden' },
  wide: { aspectRatio: 16 / 10 },
  noPhoto: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space[2], padding: space[3] },
  center: { textAlign: 'center' },
  badge: { position: 'absolute', bottom: space[2], right: space[2], flexDirection: 'row', alignItems: 'center', gap: space[1], borderRadius: radius.full, paddingHorizontal: space[2], paddingVertical: 3 },
  caption: { flexDirection: 'row', gap: space[2], padding: space[3] },
  stripe: { width: 5, borderRadius: radius.full },
  flex: { flex: 1 },
})
