import { redirect } from 'next/navigation'

// Öğrencinin açılış ekranı Haftam (web-ux-plan §2.5). Eski "Ödevlerim"
// yer imleri ve bildirim bağlantıları da buraya gelir.
export default function StudentPage() {
  redirect('/student/haftam')
}
