// Öğretmen segmentinin yükleme durumu (İnceleme raporu F1).
//
// Bu dosya önceden app/(dashboard)/loading.tsx idi: teacher/layout.tsx'in
// ÜSTÜNDE durduğu için her gezinmede sol menü ve üst bar da skeleton'a
// dönüyordu ("site titriyor"). Burada layout'un İÇİNDE: menü yerinde kalır,
// yalnız içerik alanı yüklenir.
export default function TeacherLoading() {
  return (
    <div className="animate-pulse space-y-8 p-6 md:p-8" aria-busy="true" aria-label="Yükleniyor">
      <div className="h-7 w-56 rounded-md bg-muted" />
      <div className="h-24 rounded-lg bg-muted" />
      <div className="h-64 rounded-lg bg-muted" />
    </div>
  )
}
