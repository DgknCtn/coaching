import type { SupabaseClient } from '@supabase/supabase-js'
import { dbErrorToTr } from '@iz/shared/errors'
import { waLink } from '@iz/shared/wa-link'
import { slugify } from './blog-slug'

// KOÇ TANITIM SAYFASI (203): /koc/<adres>. Yayın koçun kararıdır, varsayılan
// kapalı. Ziyaretçi tablolara erişemez; sayfayı coach_page_public işlevi
// verir, isteği yalnız sunucu (submit_coach_lead) yazar.

export interface CoachPage {
  slug: string
  displayName: string
  headline: string
  about: string
  tags: string[]
  city: string
  online: boolean
  published: boolean
}
export type PublicCoachPage = Omit<CoachPage, 'published'>
export type CoachPageInput = Omit<CoachPage, 'tags'> & { tags: string }

export type LeadStatus = 'new' | 'contacted' | 'closed'
export interface CoachLead {
  id: string
  name: string
  phone: string
  applicant: 'parent' | 'student'
  grade: string | null
  note: string | null
  status: LeadStatus
  created_at: string
}
export interface LeadInput {
  name: string
  phone: string
  applicant: string
  grade: string
  note: string
  consent: boolean
  /** Görünmeyen alan: yalnız botlar doldurur. */
  website: string
}

/** 203'teki CHECK ile aynı liste. */
const RESERVED = new Set(['admin', 'destek', 'iz', 'yonetim', 'resmi', 'koc'])
const TAG_MAX = 8

type Ctx = { workspaceId: string; profileId: string }

export function validateCoachPage(input: CoachPageInput): { value: CoachPage } | { error: string } {
  const displayName = input.displayName.trim()
  const headline = input.headline.trim()
  const about = input.about.trim()
  const city = input.city.trim()
  const slug = slugify((input.slug.trim() || displayName).replace(/-/g, ' '))
  const tags = [...new Set(input.tags.split(',').map(t => t.trim()).filter(Boolean))]
  if (displayName.length < 2 || displayName.length > 80) return { error: 'Adınızı 2 ile 80 karakter arasında yazın.' }
  if (slug.length < 3 || slug.length > 60) return { error: 'Adres 3 ile 60 karakter arasında olmalı.' }
  if (RESERVED.has(slug)) return { error: 'Bu adres kullanılamaz. Başka bir adres deneyin.' }
  if (headline.length > 120) return { error: 'Kısa cümle en fazla 120 karakter olabilir.' }
  if (about.length > 1500) return { error: 'Tanıtım yazısı en fazla 1500 karakter olabilir.' }
  if (input.published && about.length < 30) return { error: 'Yayınlamak için en az 30 karakterlik bir tanıtım yazısı ekleyin.' }
  if (tags.length > TAG_MAX || tags.some(t => t.length > 30)) return { error: `En fazla ${TAG_MAX} alan yazın; her biri en fazla 30 karakter olsun.` }
  if (city.length > 60) return { error: 'Şehir en fazla 60 karakter olabilir.' }
  return { value: { slug, displayName, headline, about, tags, city, online: input.online, published: input.published } }
}

export function validateLead(input: LeadInput): { value: Omit<LeadInput, 'consent' | 'website'> } | { error: string } | { bot: true } {
  if (input.website) return { bot: true }
  const v = { name: input.name.trim(), phone: input.phone.trim(), applicant: input.applicant, grade: input.grade.trim(), note: input.note.trim() }
  if (v.name.length < 2 || v.name.length > 80) return { error: 'Adınızı ve soyadınızı yazın.' }
  if (v.phone.length > 20 || !waLink(v.phone)) return { error: 'Telefon numarası anlaşılamadı. Örnek: 05xx xxx xx xx' }
  if (v.applicant !== 'parent' && v.applicant !== 'student') return { error: 'Veli mi, öğrenci mi olduğunuzu seçin.' }
  if (v.grade.length > 40) return { error: 'Sınıf ya da sınav en fazla 40 karakter olabilir.' }
  if (v.note.length > 500) return { error: 'Notunuz en fazla 500 karakter olabilir.' }
  if (!input.consent) return { error: 'Devam etmek için onay kutusunu işaretleyin.' }
  return { value: v }
}

type Row = { slug: string; display_name: string; headline: string | null; about: string | null; tags: string[] | null; city: string | null; online: boolean }
const fromRow = (r: Row): PublicCoachPage => ({
  slug: r.slug,
  displayName: r.display_name,
  headline: r.headline ?? '',
  about: r.about ?? '',
  tags: r.tags ?? [],
  city: r.city ?? '',
  online: r.online,
})

const MISSING = new Set(['PGRST205', '42P01'])

export async function loadOwnCoachPage(db: SupabaseClient, ctx: Ctx): Promise<{ available: boolean; page: CoachPage | null }> {
  const { data, error } = await db
    .from('coach_pages')
    .select('slug, display_name, headline, about, tags, city, online, published')
    .eq('workspace_id', ctx.workspaceId)
    .eq('profile_id', ctx.profileId)
    .maybeSingle()
  if (error) {
    if (MISSING.has(error.code)) return { available: false, page: null }
    throw new Error('Tanıtım sayfası alınamadı.')
  }
  return { available: true, page: data ? { ...fromRow(data as Row), published: Boolean(data.published) } : null }
}

export async function saveCoachPage(db: SupabaseClient, ctx: Ctx, input: CoachPageInput): Promise<{ error: string } | { success: true; slug: string }> {
  const r = validateCoachPage(input)
  if ('error' in r) return r
  const v = r.value
  const { error } = await db.from('coach_pages').upsert(
    {
      workspace_id: ctx.workspaceId,
      profile_id: ctx.profileId,
      slug: v.slug,
      display_name: v.displayName,
      headline: v.headline || null,
      about: v.about || null,
      tags: v.tags,
      city: v.city || null,
      online: v.online,
      published: v.published,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'workspace_id,profile_id' }
  )
  if (error) return { error: error.code === '23505' ? 'Bu adres kullanılıyor. Başka bir adres deneyin.' : dbErrorToTr(error.message) }
  return { success: true, slug: v.slug }
}

export async function loadPublicCoachPage(db: SupabaseClient, slug: string): Promise<PublicCoachPage | null> {
  const { data, error } = await db.rpc('coach_page_public', { p_slug: slug })
  return error || !data ? null : fromRow(data as Row)
}

/** Satır güvenliği yalnız koçun kendi sayfasına gelen istekleri verir. */
export async function loadLeads(db: SupabaseClient): Promise<CoachLead[]> {
  const { data, error } = await db
    .from('coach_leads')
    .select('id, name, phone, applicant, grade, note, status, created_at')
    .order('created_at', { ascending: false })
    .limit(100)
  if (error) throw new Error('İstekler alınamadı.')
  return (data ?? []) as CoachLead[]
}

/** Bugün ekranındaki sayı; okunamazsa 0 (tablo henüz yoksa da). */
export async function countNewLeads(db: SupabaseClient): Promise<number> {
  const { count, error } = await db.from('coach_leads').select('id', { count: 'exact', head: true }).eq('status', 'new')
  return error ? 0 : (count ?? 0)
}
