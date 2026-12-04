# Movie Club: Phase 0 plan

Status: proposal for review. No app code yet. Section numbers like "8.5" point to `docs/PRD.md`.

## 1. Approach in one paragraph

Next.js App Router talks to Supabase directly for app data; row-level security (RLS) decides every read. Writes that touch the weekly loop or need several rows changed together (join, pick, vote, rate, reveal) go through `security definer` Postgres functions (RPCs) that check membership and phase, so the rules live in one place: the database. Phase changes run in `private.tick(now)` every minute through pg_cron. TMDB, code redemption, link previews and push sending are Next.js server routes because they need secrets.

## 2. Identity model (the one structural choice worth reviewing)

A Supabase anonymous session is per device. To let a second device, or a recovered device, act as the same person (7.2), the person is a **profile**, and each device's `auth.uid()` maps to it:

- `profiles` (the person: name, avatar, country, top 4)
- `profile_sessions` (auth uid -> profile id, one row per device)
- `private.current_profile_id()` resolves `auth.uid()` to the profile; every RLS policy uses it (wrapped in `(select ...)` so Postgres evaluates it once per query).

Device codes and recovery codes only add a row to `profile_sessions`. No synthetic emails or passwords, no admin token minting. The anonymous session is created only after the server has checked the code (8.1).

## 3. Database schema

Conventions: `uuid` keys (`gen_random_uuid()`), `timestamptz` everywhere, `created_at` on every table. "Member" below means an **active** membership in the row's group. Helper functions live in a `private` schema that the API does not expose. Tables with no write policy are written only by RPCs or the service role.

### 3.1 Person and catalogue zone (no `group_id`)

| Table | Key columns | RLS |
|---|---|---|
| `profiles` | id, display_name (2..30), avatar_path, avatar_preset, country (default `IN`), top_title_ids uuid[4], deleted_at | Select: self, or anyone who shares an active group with them. Update: self (name, avatar, country, top 4). Insert: RPC only. |
| `profile_sessions` | auth_uid (pk, -> auth.users), profile_id, device_label, last_seen_at | Select/delete: own profile's devices. Insert: RPC only. |
| `titles` | id, tmdb_id + media_type (unique), title, original_title, year, runtime, director, genres[], poster_path, backdrop_path, logo_path, certification_by_country jsonb, added_by_hand, hand_poster_path, tmdb_synced_at | Select: any signed-in user (catalogue, not private). Write: service role (server route) only. |
| `ratings` | (profile_id, title_id) pk, score numeric(2,1) check 0.5..5 in steps of 0.5, updated_at | Select: own; or co-member of a group that has **revealed** a week with this title, and the viewer has watched it (spoiler gate). Write: `rate_title` RPC only. |
| `rating_versions` | id, profile_id, title_id, score, created_at | Select: own; or as `ratings`, limited to versions created after that group's reveal (changed my mind). Insert: by `rate_title`. |
| `watch_log` | (profile_id, title_id) pk, watched_at, via_group_id | Select: own; co-members only for titles of a week in a shared group (group progress). Write: `mark_watched` / `unmark_watched` RPCs (undo within 10 min, not after rating). |
| `device_codes` | id, profile_id, code_hash, expires_at (10 min), used_at, used_by_auth_uid | No client access. RPC `create_device_code` returns the plain code once. |
| `code_attempts` | id, device_key, ip_hash, kind (invite / device / recovery), success, attempted_at | No client access. Server routes count failures: 5 per hour per device (8.2, 8.19). |
| `push_subscriptions` | id, profile_id, endpoint (unique), p256dh, auth, user_agent | Own rows only. |
| `notifications` | id, profile_id, group_id null, kind, payload jsonb, read_at, pushed_at | Own rows only (select, update read_at). |
| `notification_prefs` | (profile_id, group_id) pk, level (instant / digest / off) | Own rows only. |

### 3.2 Group zone (every row carries `group_id`)

| Table | Key columns | RLS |
|---|---|---|
| `groups` | id, name (2..40), tagline, cover_path / cover_backdrop_path, timezone, visibility (`private`, check), invite_token (random, unique), size_preset (small / medium / large), pick_mode, vote_mode (ranked / stars), reveal_rule (all_or_deadline / sixty_or_deadline), member_invites, code_expiry_hours (24 / 48 / 168), member_cap, allow_rewatches, schedule: week_start_dow + time, picks_dow + time, vote_dow + time, reveal_dow + time; paused, deleted_at | Select: members. Update: admins and owner (trigger blocks owner-only changes for admins). Insert: `create_group` RPC (also makes the owner membership). Delete: owner via RPC. |
| `memberships` | (group_id, profile_id) pk, role (owner / admin / member), status (active / left / removed), joined_at, left_at, invited_by, invite_id, last_pick_turn_at | Select: members of the group (all statuses, so "left the group" labels work). Write: RPCs (`leave_group`, `remove_member`, `set_role`, `transfer_ownership`). Partial unique index: one active owner per group. |
| `blocks` | (group_id, profile_id) pk, blocked_by | Select/delete: admins. Insert: `remove_member`. |
| `invites` | id, group_id, code (6 chars, alphabet without 0 O 1 I), made_for, created_by, expires_at, status (waiting / used / revoked; "expired" derived), used_by, used_at | Select: admins, and the creator for their own codes. Write: `create_invite` (checks role, member-invites setting, cap) and `revoke_invite` RPCs. Unique (group_id, code). |
| `recovery_codes` | id, group_id, profile_id (target), code_hash, issued_by, approved_by, needs_approval (group of 9+), expires_at, used_at | Select: admins (this is the log). Write: RPCs. |
| `group_titles` | (group_id, title_id) pk, cover_source (tmdb_poster / tmdb_backdrop / upload), cover_path, logo_source (tmdb_logo / house / none), logo_path, house_style 1..4, logo_position, logo_tone, spine_color, changed_by, changed_at | Select: members. Update: the recommender of that title in this group, and admins (RPC `set_cover`). |
| `wishlist_items` | id, group_id, title_id, added_by, pitch (<=140), lost_votes, last_lost_at, removed_at | Select: members. Insert: members as themselves. Remove: own or admins. Unique active (group_id, title_id). |
| `me_toos` | (wishlist_item_id, profile_id) pk, group_id | Select: members. Insert/delete: own. |
| `weeks` | id, group_id, number, status (picks / voting / watching / revealed / skipped), pick_mode + vote_mode + reveal_rule snapshot, week_start_at, picks_close_at, vote_close_at, reveal_at, picks_extended, reveal_extended, shortlist_revealed_at, vote_closed_at, revealed_at, winner_pick_id, winner_title_id, winner_method, tiebreak jsonb, skip_reason | Select: members. Write: phase functions and admin RPCs (extend, override winner, skip) only. |
| `week_members` | (week_id, profile_id) pk, group_id, expected_picker, counts_for_reveal (in group at vote close), rating_skipped_at | Select: members. Write: phase functions; "Skip this week" RPC. |
| `picks` | id, group_id, week_id, profile_id (null for a Wishlist fill), title_id, pitch, source (wishlist / search / fill), created_at | Select: own; or after `shortlist_revealed_at`; or Large weeks (nominations visible). Write: `make_pick` / `withdraw_pick` RPCs while picks are open. |
| `pick_upvotes` | (pick_id, profile_id) pk, group_id | Large weeks only. Select: members. Insert/delete own, not on own nomination. |
| `votes` | id, group_id, week_id, profile_id, pick_id, rank or stars | Select: own; all members after `vote_closed_at`. Write: `cast_vote` RPC (whole ballot replaced atomically). |
| `reviews` | (week_id, profile_id) pk, group_id, title_id, body (<=5000), craft_direction, craft_writing, craft_cinematography, craft_music, craft_editing, craft_performances | Select: own; members who have watched, after the week's reveal. Write: `rate_title` RPC. |
| `reveal_entries` | (week_id, profile_id) pk, group_id, sealed_score | The reveal record (original sealed score per group). Select: as `reviews`. Write: reveal function, and late raters' first rating. |
| `callouts` | id, group_id, week_id, profile_id, score, others_average, answered_take_id, dismissed_at | Select: members who pass the discussion gate. Write: reveal function / late-rating hook. |
| `persuasion_credits` | id, group_id, week_id, rating_version_id, credited_profile_id, take_id or reply_id | Select: members past the gate. Write: `rate_title`. |
| `takes` | id, group_id, week_id, title_id, author_id, body (<=200), at_seconds, is_callout_answer, pinned_at, hidden_at, deleted_at | Select: discussion gate (below); hidden rows only author and admins. Insert: gate plus rate limit. Delete: own (only while it has no responses, else it shows "Deleted by author") or admins. |
| `take_responses` | (take_id, profile_id) pk, group_id, step (-2..2), reason (<=140) | Select: gate. Upsert: own, never on own take. |
| `replies` | id, group_id, week_id, take_id, parent_id, depth (0..2; deeper flattens with quoted_reply_id), author_id, body, at_seconds, edited_at, hidden_at, deleted_at | Select/insert: gate. Edit within 15 min by author. |
| `attachments` | id, group_id, take_id or reply_id, kind (timestamp / person / film / link / image), payload jsonb | Same as parent. |
| `reactions` | (profile_id, target_type, target_id) pk, group_id, emoji (one of 6) | Same as target. |
| `links` | id, group_id, title_id, week_id null, url, normalized_url, tag, note, contains_spoilers (default true), preview jsonb, shared_by, pinned_at, hidden_at, deleted_at | Select: members, and spoiler links only if the viewer has watched. Unique (group_id, title_id, normalized_url); a duplicate becomes a `link_sharers` row. |
| `link_sharers`, `link_likes` | (link_id, profile_id) pk, group_id | Same as the link. |
| `thread_follows` | (take_id, profile_id) pk, group_id, muted | Own rows. |
| `reports` | id, group_id, reporter_id, target_type, target_id, reason, resolved_by, action | Insert: members. Select/update: admins. |
| `activity` | id, group_id, actor_id, kind, payload | Select: members. Write: triggers. Never logs sealed data (a pick shows up only at the shortlist reveal). |

### 3.3 Helper functions (`private` schema, `security definer`, `stable`)

`current_profile_id()`, `is_member(g)`, `is_admin(g)`, `is_owner(g)`, `shares_group(p)`, `has_watched(title)`, `has_rated(title)`, `week_revealed(w)`, `can_discuss(w) = is_member and has_watched and (has_rated or week_revealed)`, `rating_visible(owner, title)`.

Read-only RPCs return counts without sealed contents: `week_progress(w)` (who has picked / voted / watched / rated, not what), `week_verdict(w)` (average, spread, fan, critic, craft split; only past the gate), `spoiler_link_count(title)`.

### 3.4 Phase engine

- `private.tick(p_now timestamptz default now())`, scheduled with `cron.schedule('* * * * *')`. Every step locks the week row (`for update skip locked`) and checks status first, so a re-run does nothing.
  1. `ensure_week`: create the current week when `week_start_at <= now` and the previous week is revealed or skipped. Deadlines are computed from the group's local schedule with `make_timestamptz(..., timezone)`, so DST keeps the local clock time.
  2. `close_picks`: at the deadline, or early when every expected picker has picked (Small). Fewer than 2 picks: extend 24 h once; then fill from the top "me too" Wishlist title; exactly 1 pick and no Wishlist: it wins with no vote; 0 picks: week skipped. Large: top 4 nominations by upvotes.
  3. `close_vote`: at the deadline, or early when everyone has voted (Small). Tally, tiebreak, set winner, mark losers "lost a vote", snapshot `counts_for_reveal`.
  4. `maybe_reveal`: Small when all counted members have rated or skipped; Medium/Large at 60%; otherwise the deadline. Fewer than 2 ratings at the deadline: wait 48 h once; then 0 ratings means Skipped. Writes `reveal_entries` and `callouts`.
  5. Cascade: when an extension pushes past the next deadline, later deadlines move by the same amount.
- Pure functions, unit tested with pgTAP: `tally_ranked(ballots)`, `tally_stars(ballots)`, `break_tie(...)`, `outliers(ratings, size_preset)`, `craft_split(...)`, `take_split(...)`.
- Every phase change inserts `notifications` rows and calls the push route through `pg_net` with a shared secret.

### 3.5 Storage

Buckets: `avatars` and `group-covers` (public read, random UUID paths, writes only by the owner via storage RLS), `book-covers` (Phase 5 uploads; private, signed URLs, group members only), `reply-images` (Phase 4; private, signed URLs).

## 4. Folder structure

```
app/
  (public)/            welcome, /start, /j/[token] (invite), /device, /about, /offline
  (app)/               signed-in shell: My groups, profile, settings, notifications
    g/[groupId]/       group shell with bottom bar / left rail
      page.tsx         Home (library)
      wishlist/  history/  history/[week]/  members/  settings/
      t/[titleId]/     film book (?tab=verdict|discussion|making-of|people)
        takes/[takeId]/
      reveal/[weekId]/
  api/                 server routes (section 5)
  manifest.ts          PWA manifest
components/
  book/  sheets/  stars/  vote/  discussion/  shelf/  ui/
lib/
  config.ts            APP_NAME = "Movie Club" and other constants
  supabase/            browser, server, admin (service role) clients; generated types
  tmdb/                fetch + trim + cache helpers (server only)
  images.ts            TMDB image URL builder by size
  codes.ts             code alphabet, normalisation
  time.ts              group-timezone formatting
public/                icons, sw.js (hand-written service worker)
supabase/
  config.toml
  migrations/          0001_core.sql, 0002_rls.sql, ...
  seed.sql             demo group: 4 members, a few weeks of history
  tests/               pgTAP: rls_*.sql, tally_*.sql, reveal_*.sql, callouts_*.sql
tests/                 vitest unit tests (TS helpers)
e2e/                   Playwright smoke tests
docs/                  PRD.md, PRD.pdf, PLAN.md, DECISIONS.md
```

## 5. Routes

### Pages

| Route | What | Phase |
|---|---|---|
| `/` | My groups; Welcome (Start a group / I'm already a member / Join with code) when this device has no profile | 1 |
| `/start` | Name and avatar for someone without an invite, then Create group | 1 |
| `/groups/new` | Create group in 4 steps (7.4) | 1 |
| `/j/[token]` | Invite page, code entry, then About you (7.1) | 1, showpiece in 5 |
| `/device` | Enter a device or recovery code (7.2) | 1 |
| `/g/[groupId]` | Home, the library | 1 shell, 3 full |
| `/g/[groupId]/wishlist` | Wishlist grid, Add title sheet | 2 |
| `/g/[groupId]/t/[titleId]` | Film book: left page plus Verdict / Discussion / Making Of / People | 2, 3, 4 |
| `/g/[groupId]/t/[titleId]/takes/[takeId]` | Take thread | 4 |
| `/g/[groupId]/reveal/[weekId]` | Reveal sequence | 3 |
| `/g/[groupId]/history`, `/history/[number]` | Shelf and week detail | 3 |
| `/g/[groupId]/members` | Members, codes, recovery, block list | 1 |
| `/g/[groupId]/settings` | Group settings | 1 |
| `/profile`, `/profile/[id]` | Profile, add another device | 1 |
| `/settings` | Account: country, leave group, delete account, export CSV | 1, 5 |
| `/notifications` | Alerts and activity | 5 |
| `/about` | TMDB logo and notice, JustWatch credit | 2 |
| `/offline`, `not-found`, `error` | One shared design | 1, 5 |

Sheets (Add title, Pick, Vote, Rate) are client sheets driven by a `?sheet=` search param so Back closes them.

### Server routes

| Route | Purpose |
|---|---|
| `GET /api/invite/[token]` | Public invite info: cover, name, tagline, inviter. Nothing else. |
| `POST /api/join/check` | Check group token + code without a session; counts attempts per device. |
| `POST /api/join/redeem` | Called with the fresh anonymous session: atomically uses the code, creates or reuses the profile, creates the membership. |
| `POST /api/device/redeem`, `POST /api/recovery/redeem` | Map a new device's session to an existing profile. |
| `GET /api/tmdb/search?q=` | Multi-search, movies and people, trimmed, cached 24 h. |
| `GET /api/tmdb/title/[tmdbId]?country=` | Details + credits + videos + release dates + watch providers + images in one call, cached 24 h. |
| `POST /api/titles` | Upsert core title fields, compute spine colour; returns `title_id`. |
| `POST /api/links/preview` | Unfurl a URL (YouTube/Vimeo oEmbed, Open Graph), SSRF-guarded. |
| `POST /api/push/dispatch` | Called by `pg_net` with a secret; sends Web Push. |
| `GET /api/cron/keepalive` | The one daily Vercel cron; a tiny query so Supabase never pauses. |

## 6. Testing

- pgTAP in `supabase/tests`, run with `supabase test db`: RLS isolation (member of A cannot read B), sealed rows (picks, votes, ratings, reviews before reveal), Borda and star tallies, every tiebreak step, reveal triggers, call-out rules, idempotent `tick`.
- Vitest for TS helpers (code normalisation, image URLs, TMDB trimming).
- Playwright smoke test per phase.

## 7. Extra environment variables

Beyond the six in the brief: `NEXT_PUBLIC_SITE_URL` (links in invite messages, push payloads), `CRON_SECRET` (Vercel cron), `PUSH_DISPATCH_SECRET` (shared by `pg_net` and the dispatch route), `NEXT_PUBLIC_VAPID_PUBLIC_KEY` (the browser needs the public key; `VAPID_PUBLIC_KEY` stays for the server).
