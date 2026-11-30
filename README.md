# İZ

Öğretmen ve koçlar için öğrenci takip platformu: web (Next.js) ve iOS/Android (Expo).

| Klasör | İçerik |
|---|---|
| `apps/web` | Web uygulaması (Next.js, Vercel) |
| `apps/mobile` | Mobil uygulama (Expo SDK 58) |
| `packages/shared` | Web ve mobilin ortak kodu |
| `supabase/migrations` | Veritabanı migration'ları |
| `docs/` | Plan ve dokümanlar (mobil plan: `docs/mobile-plan.md`) |

## Çalıştırma

Bağımlılıklar yalnız kökten kurulur:

```bash
npm install
npm run dev        # web → http://localhost:3000 (apps/web/.env.local gerekir)
npm run mobile     # Expo geliştirme sunucusu → telefonda Expo Go ile QR kodu okutun
npm test           # web ve paylaşılan paket testleri
npm run typecheck  # bütün paketler
```
