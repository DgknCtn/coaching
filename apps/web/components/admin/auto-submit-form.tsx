'use client'

/** GET süzgeç formu: seçim değişince kendiliğinden uygulanır; arama Enter ile. */
export function AutoSubmitForm({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <form
      method="get"
      role="search"
      className={className}
      onChange={(e) => {
        if (e.target instanceof HTMLSelectElement) e.currentTarget.requestSubmit()
      }}
    >
      {children}
    </form>
  )
}
