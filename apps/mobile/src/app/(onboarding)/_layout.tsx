import { Stack } from 'expo-router'
import { useTheme } from '@/theme/tokens'

export default function OnboardingLayout() {
  const { c } = useTheme()
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.background } }} />
}
