import { reportError } from '@/lib/observability'
import { setDataResultReporter } from '@iz/shared/data-result'

// Sorgu sonucu yardımcıları paylaşılan pakette (@iz/shared/data-result);
// web burada merkezî hata kaydını bağlar.
setDataResultReporter((error, context) => reportError(error, context))

export * from '@iz/shared/data-result'
