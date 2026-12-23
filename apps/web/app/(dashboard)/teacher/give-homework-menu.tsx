'use client'

import Link from 'next/link'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'

/** Bugün'ün ana eylemi: öğrenci seçilince doğrudan ödev planlaması açılır. */
export function GiveHomeworkMenu({ students }: { students: { id: string; name: string }[] }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button>
            <Plus />
            Ödev ver
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="max-h-80 w-60 overflow-y-auto">
        {students.map(s => (
          <DropdownMenuItem key={s.id} className="max-sm:min-h-11" render={<Link href={`/teacher/students/${s.id}/homework/new`} />}>
            {s.name}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
