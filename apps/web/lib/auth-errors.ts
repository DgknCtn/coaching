import { reportError } from '@/lib/observability'
import { setErrorReporter } from '@iz/shared/errors'

// Hata çevirisi paylaşılan pakette (@iz/shared/errors; mobil de aynı
// Türkçe mesajları kullanır). Web burada merkezî hata kaydını bağlar.
// Vitest altında raporlama yapılmaz: örnek girdiler gerçek hata değildir.
const isTestEnv = process.env.NODE_ENV === 'test' || process.env.VITEST === 'true'
if (!isTestEnv) setErrorReporter((error, context) => reportError(error, context))

export * from '@iz/shared/errors'
