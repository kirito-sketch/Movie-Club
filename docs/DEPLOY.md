# Putting Movie Club online

Two free accounts: **Supabase** (the database) and **Vercel** (the website). About 15 minutes.
Nothing here costs money on the free plans.

## 1. The database (Supabase)

1. Sign in at supabase.com and create a project. Pick a region near your group (Mumbai for India).
   Save the database password it shows you.
2. In the project: **Authentication > Sign In / Providers**, turn on **Allow anonymous sign-ins**.
   (Movie Club has no sign-up: each device gets an anonymous account.)
3. **Project Settings > API**: copy the **Project URL**, the **anon public** key and the
   **service_role** key. The service_role key is a secret: it only ever goes into Vercel.
4. Put the tables, rules and the weekly clock into the database. Either:
   - **In the browser (no install):** open **SQL Editor > New query**, paste the whole of
     `supabase/setup-hosted.sql` from this repo, and press **Run**. Run it once, on the new project.
   - **Or from a computer with this repo:**

     ```bash
     npx supabase login
     ```

     ```bash
     npx supabase link --project-ref YOUR_PROJECT_REF
     ```

     ```bash
     npx supabase db push
     ```

     `YOUR_PROJECT_REF` is the part of the Project URL before `.supabase.co`.

   Both apply every file in `supabase/migrations`, including the pg_cron job that moves weeks along
   every minute. The demo data in `seed.sql` is for local testing only and is not included.
   After adding a migration later, push it with `db push`, or paste just that new file.

   **Upgrading a project that already ran the old setup (the simple flow):** do not paste
   `setup-hosted.sql` again. In **SQL Editor > New query**, paste only
   `supabase/migrations/20261206000700_simple_flow.sql` and press **Run**. It keeps your groups,
   films and ratings, moves reviews to thoughts, and turns open weeks into "someone's turn to choose".

## 2. The website (Vercel)

1. Sign in at vercel.com with GitHub and choose **Add New > Project**, then import
   `kirito-sketch/Movie-Club`. Vercel finds Next.js on its own.
2. Before **Deploy**, open **Environment Variables** and add:

   | Name | Value |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | the Project URL |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | the anon public key |
   | `SUPABASE_SERVICE_ROLE_KEY` | the service_role key |
   | `NEXT_PUBLIC_SITE_URL` | `https://<your-project>.vercel.app` (fix it after the first deploy if the name differs) |
   | `CRON_SECRET` | any long random string (for example from `openssl rand -hex 32`) |
   | `TMDB_API_KEY` | needed for real film search: TMDB's "API Read Access Token" (or the short "API Key"; either works). Without it the app can only find 8 sample films. |

3. **Deploy.** The work so far is on the branch `claude/busy-noether-n3qsfr`. Either merge it into
   `main` first, or in **Settings > Git** set that branch as the Production Branch.
4. In Supabase, **Authentication > URL Configuration**, set the Site URL to your Vercel address.

Open the Vercel address, tap **Start a group**, and send the invite link to your friends.

## Checking it worked

- Home shows "Week 1 starts …" on a new group: the first week opens on the next week-start day.
- Supabase **Integrations > Cron** lists `movie-club-tick` running every minute.
