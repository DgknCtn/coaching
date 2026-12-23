import type { Metadata } from 'next'
import Link from 'next/link'
import { ChevronRight, Search } from 'lucide-react'
import type { AdminTicketRow, TeacherActivity, WorkspaceRow } from '@iz/shared/admin/types'
import { AdminSearch } from '@/components/admin/admin-search'
import { adminNav } from '@/components/nav-config'
import { EmptyState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { Section } from '@/components/shared/section'
import { SectionUnavailable } from '@/components/shared/section-unavailable'
import { matches } from '@/lib/admin/search'
import { planLabel } from '@/lib/plans'
import { createClient } from '@/lib/supabase/server'
import { ticketStatusLabel } from '@/lib/support'

export const metadata: Metadata = { title: 'Ara' }
export const dynamic = 'force-dynamic'

// PANEL ARAMASI: müşteri, öğretmen, talep ve sayfa tek kutudan. Öğrenci ve
// veli adı aranmaz (yönetim ekranları onları yalnız sayı olarak görür).

interface Hit {
  id: string
  href: string
  title: string
  detail?: string
}

function Hits({ title, hits, failed, retryHref }: { title: string; hits: Hit[]; failed?: boolean; retryHref: string }) {
  if (failed) return <SectionUnavailable title={`${title}: arama yapılamadı`} retryHref={retryHref} />
  if (hits.length === 0) return null
  return (
    <Section title={`${title} (${hits.length})`} variant="card">
      <ul className="divide-y">
        {hits.map((h) => (
          <li key={h.id}>
            <Link
              href={h.href}
              className="flex min-h-12 items-center gap-3 px-4 py-2.5 text-sm outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
            >
              <span className="min-w-0 flex-1">
                <span className="font-medium break-words">{h.title}</span>
                {h.detail && <span className="block break-words text-muted-foreground">{h.detail}</span>}
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </Section>
  )
}

export default async function AdminSearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = (await searchParams).q?.trim().slice(0, 100) ?? ''
  const header = (
    <>
      <PageHeader title="Ara" subtitle="Müşteri, öğretmen, destek talebi ya da sayfa" />
      <AdminSearch key={q} defaultValue={q} autoFocus={!q} />
    </>
  )
  if (q.length < 2) return <div className="space-y-6">{header}<p className="text-sm text-muted-foreground">En az iki harf yazın.</p></div>

  const supabase = await createClient()
  const [workspacesRes, teachersRes, ticketsRes] = await Promise.all([
    supabase.rpc('admin_list_workspaces', { p_search: q, p_limit: 20, p_status: null, p_plan: null, p_partner: null }),
    supabase.rpc('admin_teacher_activity', { p_days: 30, p_search: q, p_limit: 20 }),
    supabase.rpc('admin_list_tickets', { p_status: null, p_limit: 500 }),
  ])
  const retryHref = `/admin/ara?q=${encodeURIComponent(q)}`
  const workspaces: Hit[] = ((workspacesRes.data ?? []) as unknown as WorkspaceRow[]).map((w) => ({
    id: w.workspace_id,
    href: `/admin/calisma-alanlari/${w.workspace_id}`,
    title: w.workspace_name,
    detail: [w.owner_name, w.owner_email, planLabel(w.plan), `${w.active_students} öğrenci`].filter(Boolean).join(' · '),
  }))
  const teachers: Hit[] = ((teachersRes.data ?? []) as unknown as TeacherActivity[]).map((t) => ({
    id: `${t.profile_id}-${t.workspace_id}`,
    href: `/admin/calisma-alanlari/${t.workspace_id}`,
    title: t.teacher_name ?? t.teacher_email ?? '—',
    detail: [t.teacher_email, t.workspace_name].filter(Boolean).join(' · '),
  }))
  const tickets: Hit[] = ((ticketsRes.data ?? []) as unknown as AdminTicketRow[])
    .filter((t) => matches(q, t.subject, t.workspace_name, t.opened_by))
    .slice(0, 20)
    .map((t) => ({
      id: t.ticket_id,
      href: `/admin/talepler?talep=${t.ticket_id}#talep-${t.ticket_id}`,
      title: t.subject,
      detail: `${t.workspace_name} · ${ticketStatusLabel(t.status)}`,
    }))
  const pages: Hit[] = adminNav.filter((l) => matches(q, l.label, l.description)).map((l) => ({ id: l.href, href: l.href, title: l.label, detail: l.description }))
  const failed = !!(workspacesRes.error || teachersRes.error || ticketsRes.error)
  const none = workspaces.length + teachers.length + tickets.length + pages.length === 0

  return (
    <div className="space-y-6">
      {header}
      {none && !failed && <EmptyState icon={Search} title="Sonuç yok" description={`“${q}” ile eşleşen müşteri, öğretmen, talep ya da sayfa bulunamadı.`} />}
      <Hits title="Müşteriler" hits={workspaces} failed={!!workspacesRes.error} retryHref={retryHref} />
      <Hits title="Öğretmenler" hits={teachers} failed={!!teachersRes.error} retryHref={retryHref} />
      <Hits title="Destek talepleri" hits={tickets} failed={!!ticketsRes.error} retryHref={retryHref} />
      <Hits title="Sayfalar" hits={pages} retryHref={retryHref} />
    </div>
  )
}
