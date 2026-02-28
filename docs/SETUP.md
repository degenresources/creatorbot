# CreatorBot MVP Setup

## 1) Supabase (required)
1. Create a new Supabase project.
2. Run the SQL in `docs/supabase.sql` in the SQL editor.
3. Copy:
   - Project URL -> `SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_URL`
   - Service Role Key -> `SUPABASE_SERVICE_KEY`
   - Anon Key -> `NEXT_PUBLIC_SUPABASE_ANON_KEY`

## 2) Bot (Telegraf)
1. Set env vars from `.env.example`.
2. Start the bot:
   - `npm --workspace apps/bot install`
   - `npm run dev:bot`

Notes:
- The bot runs in polling mode (recommended for MVP).
- Twitter/X verification is stubbed; submissions are recorded as pending.

## 3) Web (Next.js)
1. Set env vars from `.env.example`.
2. Start the web app:
   - `npm --workspace apps/web install`
   - `npm run dev:web`

## 4) Vercel Deployment (Web)
1. Import `apps/web` as the Vercel project root.
2. Add env vars:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_KEY` (server)
   - `BRAND_KEY_ENC_SECRET` (server)

## 5) Bot Hosting (required)
Vercel is not suitable for long-running Telegram bots. Use one of:
- Railway
- Render
- Fly.io

If you want Vercel-only, we can switch to Telegram webhook + Vercel Edge, but it requires a public HTTPS endpoint and removing polling.

### Render (recommended for cheapest MVP)
1. Create a new Render Web Service from this repo.
2. Render will read `render.yaml`.
3. Set env vars:
   - `TELEGRAM_BOT_TOKEN`
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_KEY`
   - `BOT_KEY_ENC_SECRET`
   - `SOLANA_RPC_URL` (optional; defaults to mainnet-beta)
4. The bot exposes `GET /health` for Render health checks.

## 6) Anchor Program
The program skeleton is in `programs/creatorbot-anchor`. This MVP uses SOL escrow and a backend oracle signer. Pyth integration is stubbed and should be added before production.

