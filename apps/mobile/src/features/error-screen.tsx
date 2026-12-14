import { useEffect } from 'react'
import type { ErrorBoundaryProps } from 'expo-router'
import { Button } from '@/ui/button'
import { Screen } from '@/ui/screen'
import { Text } from '@/ui/text'
import { reportError } from '@/lib/sentry'
import { t } from '@/i18n'

// GENEL HATA EKRANI. Bir ekran çökerse beyaz sayfa ya da kırmızı geliştirici
// ekranı yerine anlaşılır bir mesaj ve "Yeniden dene". Teknik ayrıntı
// kullanıcıya gösterilmez; hata (temizlenmiş olarak) Sentry'ye gider.
// expo-router bunu kök _layout'tan dışa aktarılan ErrorBoundary ile kullanır.
export function ErrorScreen({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    reportError(error)
  }, [error])

  return (
    <Screen scroll={false} center>
      <Text variant="title" accessibilityRole="header">
        {t('error.title')}
      </Text>
      <Text tone="muted">{t('error.body')}</Text>
      <Button label={t('common.retry')} onPress={() => void retry()} />
    </Screen>
  )
}
