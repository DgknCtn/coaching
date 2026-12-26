import type { PackageMonths } from '@iz/shared/license-packages'
import { registerHref } from '@/lib/signup-source'

// "HEMEN SATIN AL": vitrinde seçilen paket kayıt ve giriş boyunca adreste
// taşınır (?paket=10&ay=12). Yalnız ekranı doldurur; ödenecek tutarı ve
// geçerli paketi SQL belirler.

export interface PackageChoice {
  studentLimit: number
  months: PackageMonths
}

type Params = Record<string, string | string[] | undefined>

export function packageChoice(params: Params): PackageChoice | null {
  const { paket, ay } = params
  if (typeof paket !== 'string' || !/^[1-9]\d{0,3}$/.test(paket)) return null
  if (ay !== '1' && ay !== '12') return null
  return { studentLimit: Number(paket), months: ay === '1' ? 1 : 12 }
}

export function choiceHref(path: string, c: PackageChoice): string {
  return `${path}${path.includes('?') ? '&' : '?'}paket=${c.studentLimit}&ay=${c.months}`
}

export const buyHref = (c: PackageChoice) => choiceHref(registerHref('fiyat'), c)

/** Hesabı olan öğretmenin satın alma sayfası. */
export const PLAN_PATH = '/teacher/ayarlar/abonelik'
