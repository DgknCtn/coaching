import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

// DEPO KÖKÜ (F0 monorepo). Web uygulaması apps/web'de; migration'lar
// (supabase/), CI tanımları (.github/) ve dokümanlar depo kökünde kalıyor.
// Testler web kökünden koştuğu için o dosyalara buradan ulaşılır.
export const REPO_ROOT = resolve(__dirname, '..', '..', '..', '..')

export function readRepo(path: string): string {
  return readFileSync(join(REPO_ROOT, path), 'utf8')
}
