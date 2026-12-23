import { useState } from 'react'
import { StyleSheet, useWindowDimensions, type ImageStyle, type StyleProp } from 'react-native'
import { Image, type ImageLoadEventData } from 'expo-image'
import { radius, useTheme } from '@/theme/tokens'

/** Görülen fotoğrafların oranı: ızgarada yüklenen, ayrıntıda yerini baştan bilir; sayfa zıplamaz. */
const ratios = new Map<string, number>()

type Photo = { /** Süreli imzalı adres. */ url: string; /** Depodaki yolu: adres yenilense de önbellek aynı kalır. */ path: string | null }

const source = (p: Photo) => ({ uri: p.url, cacheKey: p.path ?? undefined })
const key = (p: Photo) => p.path ?? p.url
const remember = (p: Photo, e: ImageLoadEventData) => {
  if (e.source.width > 0 && e.source.height > 0) ratios.set(key(p), e.source.width / e.source.height)
}

/** Izgaradaki kare: sorunun başı görünsün diye üstten kırpılır. */
export function PhotoThumb({ photo, style }: { photo: Photo; style?: StyleProp<ImageStyle> }) {
  return (
    <Image
      source={source(photo)}
      recyclingKey={key(photo)}
      contentFit="cover"
      contentPosition="top"
      transition={150}
      onLoad={e => remember(photo, e)}
      accessible={false}
      style={[StyleSheet.absoluteFill, style]}
    />
  )
}

/** Tamamı görünen fotoğraf; ekranın yarısından uzun olmaz. */
export function PhotoFull({ photo, label }: { photo: Photo; label: string }) {
  const { c } = useTheme()
  const window = useWindowDimensions()
  const [ratio, setRatio] = useState(ratios.get(key(photo)) ?? 4 / 3)
  return (
    <Image
      source={source(photo)}
      contentFit="contain"
      onLoad={e => {
        remember(photo, e)
        setRatio(ratios.get(key(photo)) ?? ratio)
      }}
      accessibilityLabel={label}
      style={{ width: '100%', aspectRatio: ratio, maxHeight: window.height * 0.45, borderRadius: radius.lg, backgroundColor: c.muted }}
    />
  )
}
