import { createContext, use, useState, type ReactNode, type Ref } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, useWindowDimensions, type ScrollViewInstance, type ScrollViewProps } from 'react-native'
import { HeaderHeightContext, HeaderShownContext } from 'expo-router/react-navigation'
import { SafeAreaView, useSafeAreaInsets, type Edge } from 'react-native-safe-area-context'
import { space, useTheme } from '@/theme/tokens'

/** Ekran alt sekmelerin içinde mi (features/role-tabs verir). */
export const InTabs = createContext(false)

/** iOS 26+: başlık saydam camdır, içerik altından geçer. */
export const GLASS_HEADER = Platform.OS === 'ios' && Number.parseInt(String(Platform.Version), 10) >= 26

/**
 * Ekranın kökü: zemin ve güvenli alan. Yerel başlık varsa üstü o verir.
 * Altı iOS'ta kaydırma alanı verir (`contentInsetAdjustmentBehavior`;
 * içerik cam çubuğun altından geçer), Android'de sekme çubuğu, sekme yoksa
 * burası. Android klavye açılınca pencereyi küçültmez: kök küçülmezse alttaki
 * kutu klavyenin arkasında kalır, yazılan görünmez (öykünücüde görüldü).
 */
export function ScreenRoot({ children }: { children: ReactNode }) {
  const { c } = useTheme()
  const header = use(HeaderShownContext)
  const headerHeight = use(HeaderHeightContext) ?? 0
  const inTabs = use(InTabs)
  const edges: Edge[] = ['left', 'right']
  if (!header) edges.push('top')
  if (Platform.OS === 'android' && !inTabs) edges.push('bottom')
  return (
    <SafeAreaView style={[styles.root, { backgroundColor: c.background }]} edges={edges}>
      {Platform.OS === 'android' ? (
        <KeyboardAvoidingView style={styles.root} behavior="padding" keyboardVerticalOffset={header ? headerHeight : 0}>
          {children}
        </KeyboardAvoidingView>
      ) : (
        children
      )}
    </SafeAreaView>
  )
}

/**
 * Ekranın kaydırılan içeriği. iOS'ta başlığın ve sekme çubuğunun payını
 * kaydırma alanı kendisi ekler; içerik en az geriye kalan yükseklik
 * kadardır. `flexGrow: 1` bu payı saymaz: kısa sayfa boşuna kayar, ortadaki
 * boş durum aşağı kaçardı. Yükseklik ölçülür, çünkü alttan açılan form
 * pencereden kısadır.
 */
export function ScreenScroll({ contentContainerStyle, ...props }: Omit<ScrollViewProps, 'onLayout'> & { ref?: Ref<ScrollViewInstance> }) {
  const header = use(HeaderShownContext)
  const headerHeight = use(HeaderHeightContext) ?? 0
  const insets = useSafeAreaInsets()
  const window = useWindowDimensions()
  const [measured, setMeasured] = useState<number | null>(null)
  const height = measured ?? window.height - (header ? 0 : insets.top)
  const fill = Platform.OS === 'ios' ? { minHeight: height - (header ? headerHeight : 0) - insets.bottom } : { flexGrow: 1 }
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      automaticallyAdjustKeyboardInsets
      {...props}
      onLayout={e => setMeasured(e.nativeEvent.layout.height)}
      contentContainerStyle={[contentContainerStyle, fill]}
    />
  )
}

/** Güvenli alan + klavye kaçınma + kaydırma; her ekranın kabı. */
export function Screen({
  children,
  scroll = true,
  center = false,
  scrollRef,
}: {
  children: ReactNode
  scroll?: boolean
  center?: boolean
  scrollRef?: Ref<ScrollViewInstance>
}) {
  return (
    <ScreenRoot>
      {scroll ? (
        <ScreenScroll ref={scrollRef} contentContainerStyle={[styles.content, center && styles.center]} keyboardShouldPersistTaps="handled">
          {children}
        </ScreenScroll>
      ) : (
        <>{children}</>
      )}
    </ScreenRoot>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: space[5], gap: space[4] },
  center: { justifyContent: 'center' },
})
