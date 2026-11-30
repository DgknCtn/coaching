# @iz/shared

Web (`apps/web`) ve mobil (`apps/mobile`) uygulamanın ortak kodu: saf yardımcılar,
zod şemaları, tipler ve RLS altında çalışan servisler (docs/mobile-plan.md §3.1–3.2).

Kural: burada **hiçbir sır ve sunucuya özel kod yok**. `server-only`, `next/*`,
`@/…` (web takma adı), servis istemcisi ve `process.env` okumak yasak;
`tests/boundary.test.ts` bunu zorlar. Bu paketteki her satır telefona da gider.
