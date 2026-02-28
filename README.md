# CreatorBot MVP

Telegram KOL onboarding + brand dashboard + Solana escrow program skeleton.

## Structure
- `apps/bot` Telegram bot (Telegraf)
- `apps/web` Brand dashboard (Next.js)
- `programs/creatorbot-anchor` Anchor program skeleton
- `docs` Setup + Supabase schema

## Quick Start
1. Copy `.env.example` to `.env` and fill values.
2. Run the SQL in `docs/supabase.sql`.
3. `npm --workspace apps/bot install`
4. `npm --workspace apps/web install`
5. `npm run dev:bot`
6. `npm run dev:web`

See `docs/SETUP.md` for deployment notes.
