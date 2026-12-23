'use client'

import Link from 'next/link'
import { MoreHorizontal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { studentMenuLinks } from '@/components/nav-config'

/** Öğrenci başlığındaki "…": düzenle ve rapor. Ana eylem yanındaki "Ödev ver". */
export function StudentMenu({ studentId, name }: { studentId: string; name: string }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="outline" size="icon" aria-label={`${name}: diğer işlemler`}>
            <MoreHorizontal />
          </Button>
        }
      />
      <DropdownMenuContent align="end">
        {studentMenuLinks(studentId).map(l => (
          <DropdownMenuItem key={l.href} className="max-sm:min-h-11" render={<Link href={l.href} />}>
            {l.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
