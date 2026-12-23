import type { ComponentType } from 'react'

export type DemoStep = {
  title: string
  Body: ComponentType<{ onDone: () => void }>
  /** Yalnız okunan adım: iş beklemeden "Devam" çıkar. */
  free?: boolean
}
