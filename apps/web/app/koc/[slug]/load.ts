import 'server-only'
import { cache } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createPublicClient } from '@/lib/supabase/public'
import { loadPublicCoachPage } from '@/lib/coach-page'

/** Başlık ve gövde aynı istekte bir kez okur. */
export const getCoachPage = cache((slug: string) => loadPublicCoachPage(createPublicClient() as unknown as SupabaseClient, slug))
