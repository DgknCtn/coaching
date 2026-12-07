'use client'

import { createContext, useContext } from 'react'
import type { CurriculumTheme } from '@iz/shared/curriculum-catalog'

// Kitabın resmî dersine ait temalar (186/187). Sayfa düzeyinde verilir;
// formun derinindeki bölme diyaloğu prop zinciri olmadan okur. Boşsa
// (ders eşleşmedi ya da katalog yok) müfredat sütunu hiç çizilmez.
const CurriculumThemesContext = createContext<CurriculumTheme[]>([])

export function CurriculumThemesProvider({ themes, children }: { themes: CurriculumTheme[]; children: React.ReactNode }) {
  return <CurriculumThemesContext.Provider value={themes}>{children}</CurriculumThemesContext.Provider>
}

export function useCurriculumThemes(): CurriculumTheme[] {
  return useContext(CurriculumThemesContext)
}
