# Keepsy public deployment

## Current status

The Cloudflare + Supabase build and five local release tests pass. This is not evidence of a successful remote deployment. No new public URL has been verified yet.

## Deploy from Windows

Run `deploy-keepsy.cmd` from this project. It builds, runs release tests, opens the official Wrangler OAuth login flow, and deploys the generated Worker configuration. It targets the Cloudflare account in `wrangler.public.jsonc`. It does not upload `.env.local` or user collections. Do not paste tokens into chat.

The underlying commands are:

```powershell
npm run build
node tests/release.test.mjs
npm run cloudflare:login
npx --no-install wrangler deploy --config dist/server/wrangler.json
```

The source config is `wrangler.public.jsonc`. Vite produces `dist/server/wrangler.json`; deploy that generated config, not the source entry point. Supabase's publishable key is public by design; authorization relies on verified user sessions and database row-level security.

## Required checks after deployment

1. Copy the exact workers.dev URL printed by Wrangler.
2. In Supabase Authentication > URL Configuration, set Site URL to that origin and allow that origin with `/` as an email redirect destination. Do not disable email verification as a workaround.
3. Check the public home, `/auth`, and `/case-study` from an unsigned browser.
4. Register and verify an email, then sign in and test saving, editing, read status, deletion and reload persistence.
5. Use two test users to verify neither can read or mutate the other's records, including direct API access. Local anonymous-access tests do not verify deployed RLS policies.
6. Verify that all three tables in `supabase/schema.sql` have their per-user RLS policies enabled. Do not rerun the original schema blindly on an initialized project because policy names may already exist.

## Limitations to disclose

- Previous collections in the original Sites/D1 deployment have not been migrated into Supabase.
- Without an `OPENAI_API_KEY` Worker secret, bookmarks use rule-based classification and page descriptions, not AI outlines or audio transcription. Keep AI credentials server-side; assess per-user quotas before enabling a paid public endpoint.
- Platform login walls and anti-bot restrictions can prevent full text/video extraction.
- This is an installable web app, not an App Store release. Public accessibility must be checked on the intended networks.
- GitHub synchronization and Cloudflare Git integration have not been verified for this revision.
