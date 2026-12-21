# Job hunt

Private dashboard for tracking AI job applications. Next.js + Supabase, deployed on Vercel.

## Environment variables (Vercel → Settings → Environment Variables)

| Name | Value |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://apffhkjymfbcomfcxore.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_KEY` | the project's publishable key |
| `NEXT_PUBLIC_OWNER_EMAIL` | optional: the one email allowed in (set it in Vercel, not in code) |

Row-level security in Supabase only lets the owner's email read or change the `jobs` table.

## Local

```
cp .env.example .env.local
npm install
npm run dev
```
