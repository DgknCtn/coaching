# İZ mobil (Expo SDK 58)

Plan: `docs/mobile-plan.md`. Kod yazmadan önce `AGENTS.md`'yi okuyun (Expo her
SDK'da değişiyor; sürüme uygun dokümana bakın).

```bash
# depo kökünden
npm install
npm run mobile                      # Expo geliştirme sunucusu, telefonda Expo Go ile QR
npm run typecheck -w @iz/mobile
```

Paket eklerken bu klasörde `npx expo install <paket>` kullanın (SDK ile uyumlu sürüm).

**Kural:** bu uygulamaya hiçbir sır girmez; yalnız `EXPO_PUBLIC_*` değişkenleri
okunur. Sunucuya özel işler `/api/mobile/*` uçlarından yapılır. Bunu
`apps/web/tests/mobile-no-secrets.test.ts` ve CI'daki paket taraması zorlar.

İkonlar: `node scripts/generate-icons.mjs` (kaynak: `brand/izlogo.png`).
