import { Image } from 'expo-image'
import { mascotAsset, type MascotPose } from '@iz/shared/mascot'

const SOURCES = {
  wave: { source: require('../../assets/images/mascot/wave.webp') as number, ratio: 849 / 720 },
  hold: { source: require('../../assets/images/mascot/hold.webp') as number, ratio: 772 / 720 },
  cheer: { source: require('../../assets/images/mascot/cheer.webp') as number, ratio: 735 / 720 },
}

/** Sincap: karşılama, boş ekran ve başarı anında; listelerde görünmez. `label` yoksa süstür. */
export function Mascot({ pose, height = 120, label }: { pose: MascotPose; height?: number; label?: string }) {
  const { source, ratio } = SOURCES[mascotAsset(pose)]
  return (
    <Image
      source={source}
      style={{ height, width: height * ratio }}
      contentFit="contain"
      accessible={!!label}
      accessibilityRole="image"
      accessibilityLabel={label}
      accessibilityElementsHidden={!label}
      importantForAccessibility={label ? 'yes' : 'no-hide-descendants'}
    />
  )
}
