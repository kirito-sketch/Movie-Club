# Decisions log

Ambiguities in `docs/PRD.md` and how they are resolved. Each entry: the question, the choice, and why. Entries marked **(review)** are worth a look before the phase that needs them.

## From the build brief (fixed)

- D0.1 Members watch on their own time; no movie night date in the MVP.
- D0.2 One winning film per week.
- D0.3 Movies only; no shows. TMDB search drops TV results.
- D0.4 Ratings stay hidden until the reveal.
- D0.5 Product name "Movie Club" lives in `lib/config.ts` (`APP_NAME`).

## Phase 0 findings

### Contradictions

- **D1 (review) Discussion gate after the reveal.** 7.9 says "after marking it watched, you rate it to open Discussion, or wait for the reveal", and the brief says the same. 8.7 says "after the reveal, late raters see everything as soon as they submit their own rating", which suggests a rating is still needed after the reveal. **Choice:** after the reveal, having watched is enough (7.9 and the brief). Before the reveal, you need watched and your own rating. Watched is always required (8.6).
- **D2 Reveal with too few ratings.** 8.7: fewer than 2 ratings at the deadline, the reveal waits 48 h once, then fires anyway. 8.19: no ratings at the deadline means the week is Skipped. **Choice:** at the deadline, 0 or 1 ratings means wait 48 h once; then 0 ratings means Skipped, 1 or more means reveal.
- **D3 Fewer than 2 picks vs 0 picks.** 8.3: fewer than 2 picks extends 24 h, then the top "me too" title fills the gap. 8.19: 0 picks skips the week. **Choice:** at the (extended) deadline, 0 picks skips the week; 1 pick gets the top "me too" Wishlist title as the second option; 1 pick and an empty Wishlist means that pick wins with no vote. The extension happens once, whatever the count.
- **D4 Call-out average.** 8.11 says "the average used leaves out the member being called out" right after the Medium/Large sentence, so it is unclear if Small uses it too. **Choice:** leave-one-out average for every size (it matches the example "The group says 2.5", and with 3 or 4 people your own score skews the average a lot). A call-out needs at least 3 ratings in total.
- **D5 Inviter on a link-only invite page.** 7.1 shows "who invited you" before the code, but the group link is the same for everyone and the inviter is only known from the code. **Choice:** the shared message's link carries `?by=<member id>`; the invite page shows that name only if they are an active member, else the owner's name. After a valid code, the code's creator is used.

### Gaps filled with the simplest option

- **D6 Second device identity.** Anonymous sessions are per device, so the person is a `profile` and devices map to it (`profile_sessions`). See PLAN section 2.
- **D7 Which ratings a profile shows (7.18).** A rating is personal, not per group. **Choice:** a viewer sees a member's rating of a film only if they share an active group that has revealed a week with that film, and the viewer has watched it. Reviews are per group, so they follow the same rule inside that group.
- **D8 Rating version visibility across groups.** Versions created after group A's reveal show as changed my mind in A only. B, before its reveal, sees nothing; after its reveal, B sees the latest score and its own sealed snapshot (`reveal_entries`).
- **D9 Craft ratings use half stars** like the main rating, so one input component serves both.
- **D10 Star budget.** Up to 3 stars per ballot, any split (3 on one pick allowed), partial ballots allowed, never on your own pick.
- **D11 Borda ballots of different sizes.** In Small groups pickers rank N-1 options while (rare) non-pickers rank N. Implemented exactly as 8.5: first place earns the number of options on your ballot.
- **D12 Last tiebreak steps.** (1) more first-place votes (ranked) or more members giving stars (stars); (2) more "me too"; (3) recommender who has waited longest since their last win (never won counts as longest; a Wishlist fill has no recommender and loses this step to any member's pick); (4) random draw, with the seed and result stored on the week and shown to everyone.
- **D13 Large nominations.** One nomination per member per week; members upvote any number of others' nominations, never their own. Ties for 4th place: more "me too", then earliest nomination.
- **D14 Medium rotation.** Each week the 4 active members with the oldest last pick turn (never first, then earliest joined) are the expected pickers. A missed turn still counts as a turn.
- **D15 Extension cascade.** When an extension runs past the next deadline, the rest of that week moves by the same amount. The next week's start waits for this week's reveal and its deadlines shift by the overrun for that one week only; the normal schedule resumes after.
- **D16 Schedule edits** apply from the next week. To move the current week, admins use "extend a deadline" (section 3).
- **D17 Phase bar.** Weeks have statuses picks, voting, watching, revealed, skipped. "Watch" and "Rate" on the phase bar are per member: Watch until you mark it watched, Rate after.
- **D18 Mark watched undo.** Allowed within 10 minutes and only while you have not rated.
- **D19 A film's book outside a week.** A Wishlist film opens its book with the left page and People; Verdict and Discussion say "Not picked yet".
- **D20 Making Of spoiler links before watching.** RLS hides them; the tab shows "N links with spoilers open after you watch" as blurred placeholders. The database never sends their content early.
- **D21 Recovery in groups of 9+.** Needs a second admin or the owner to approve. If the group has only one admin-or-owner, the screen asks them to promote someone first.
- **D22 Blocked members on a new device.** A block applies to the profile. Someone who clears their browser gets a new identity, so the real guard is that admins issue codes to named people. Noted as a known limit.
- **D23 Codes stored in plain text** so admins can copy them from Members (8.2); only admins and the code's creator can read them. Device and recovery codes are stored hashed and shown once.
- **D24 Avatars and group covers** sit in public Storage buckets under random paths (the invite page shows the cover before joining anyway). Uploaded book covers and reply images are private with signed URLs.
- **D25 Illustrated avatars** are a built-in SVG set, so there is no third-party avatar service.
- **D26 Images.** TMDB images are served from TMDB at the size shown, not through Next.js image optimisation (Vercel Hobby caps transformations). TMDB serves JPEG, so the "WebP" line in section 11 applies to our own uploads only.
- **D27 Spine colour.** Computed on the server when a title is first added to a group (from the w92 poster with `sharp`) and stored on `group_titles`.
- **D28 Notification email and Instagram embeds** need accounts with other services (an email provider, a Meta developer app). Not in the MVP unless you say so: digests are in-app, and Instagram links show a plain card.
- **D29 Search in a group (7.19)** is not in any build phase; proposed for Phase 5.
- **D30 Anonymous sign-up abuse.** Supabase rate-limits anonymous sign-ins per IP; a CAPTCHA would need an account with hCaptcha or Turnstile, so none for now.

## Visual direction (4 Dec 2026)

- **D31 (review) Fonts.** The brief named Fraunces or Newsreader. With the owner's references: DM Sans for UI (from theartofendcards.com), Newsreader for reading (closest free match to Canela on howtotalktowhitekidsaboutracism.com, which is a paid font), Grenze Gotisch for big display moments (close to the end cards title lettering, which is custom art, not a font). See `docs/DESIGN.md`.
- **D32 (review) Trailer autoplay.** Muted, looped YouTube trailer on the film book's left page and Home's current book only; never in grids; off for reduced motion, Data Saver and (by default) mobile data. Keeps the PRD 11 load target.

## Phase 1 build (4 Dec 2026)

- **D33 Group pages are not "instant".** Group data loads in the browser once this device's session is known, so the `/g/...` segments export `instant = false` (Next.js 16 validation). The shell (rail, tabs) still shows at once.
- **D34 Device and recovery codes are 8 characters** (personal invite codes stay 6). Device codes last 10 minutes; recovery codes last 24 hours. Both are stored hashed.
- **D35 Attempt limits.** 5 wrong codes per device per hour and 20 per network per hour. Only wrong codes count; an expired or used code does not use up attempts.
- **D36 No empty accounts.** The anonymous session made for a code check is deleted on the server if the code fails and nothing was attached to it (PRD 8.1).
- **D37 Invite link says who sent it.** Links carry `?by=<name>` so the invite page can show "Asha invited you"; the personal code still names who it is for.
- **D38 Last person leaves.** If the owner leaves and nobody is left, the group is soft-deleted. Otherwise ownership passes to the person they choose, else the longest-serving admin, else the longest-serving member.
- **D39 Seed history.** `supabase/seed.sql` has a 4-member group, a second group for isolation checks, codes in every state and fixed device codes. Weeks, ratings and discussion history are added in Phases 3 and 4, when those tables exist.

## Phase 2 build (4 Dec 2026)

- **D40 Default book cover.** Most posters already have the title printed on them, so a logo on top would show it twice. Default: TMDB's text-free poster with the film's title logo (or the title set in type when TMDB has no logo); when there is no text-free poster, the main poster on its own. Picking a poster with text in the chooser turns the logo off unless you chose one by hand.
- **D41 Sample film data.** With no `TMDB_API_KEY`, the server uses built-in sample data for 8 films (real TMDB image paths and trailers, illustrative streaming services) and the UI says so. The same code path runs with a real key. The key is TMDB's "API Read Access Token", sent as a Bearer header.
- **D42 TMDB routes need no sign-in.** Film data is public, so search and film routes are cached at the edge for 24 h and in the server for 24 h. Writing to the catalogue (`/api/titles`) needs a device with a profile.
- **D43 Colours come from the browser.** Spine colour and the light or dark logo are read from TMDB images in the browser (TMDB allows it), so the server never downloads images. Search posters fade in over a neutral blur rather than a colour taken from each image, which would need the server to fetch every result's poster.
- **D44 Movies only.** Search drops shows (v2). A director or actor who matches best comes first, followed by their best-known films; their Person page is v2.
- **D45 "Automatic" logo colour** is resolved to light or dark when the cover is saved, by checking the art behind the logo's position.
- **D46 Later in the plan.** "Make it my pick this week", "already watched by the group" and the "lost a vote" badge go live with Phase 3 (the data is ready). Custom cover uploads and adding a film by hand when TMDB lacks it are Phase 5.
- **D47 Trailer on the book.** A muted, looping trailer fades in behind the backdrop on the book's left page after 1.5 s. Not with reduced motion or Save-Data. Play trailer opens it with sound.
- **D48 Removing from the Wishlist** is a soft delete, and the "added" line leaves the activity feed with it. Undo (5 s) uses the same removal.
- **D49 Film book on screen sizes.** Only one layout renders at a time (spread on 1024 px and up, single pages below), so the trailer never loads twice.

- **D50 New visual identity (4 Dec 2026).** Replaces D31's fonts and the dark, minimal look after the owner's new references. Permanent Marker, Caveat, Archivo Black and Newsreader (all Google Fonts, free); flat colour pages on a dark table; one page colour per section. See the top of `docs/DESIGN.md`.
- **D51 Book page colour.** The left page of a film book is the spine colour turned into a light tint (HSL lightness 72%, saturation 38 to 75%), so dark text always passes AA, rather than the raw spine colour, which is often too dark.
- **D52 Interface font and buttons (4 Dec 2026).** After owner feedback, Bricolage Grotesque replaces Newsreader for all interface text and every button uses one sticker style. Newsreader stays for long reading.

## Phase 3 build (5 Dec 2026)

- **D53 The clock.** `private.tick()` runs every minute through pg_cron. Every step locks the week row and checks its status first, so running it twice, or late, does no harm. Deadlines are stored as local clock times of the group's timezone, so daylight saving keeps them at the same local time.
- **D54 First week.** A week starts on a week-start day only if the group existed by then. A new week opens only once the last one is revealed or skipped; if that ran late, every deadline of the new week moves by the same amount.
- **D55 Double picks.** In sealed modes two people can pick the same film without knowing. At close they merge into one pick that shows both names, and neither can vote for it. In Large groups a second nomination of the same film is refused ("upvote theirs instead").
- **D56 Ballots.** Ranked votes must rank every other pick (Borda needs a full order). Star votes must use exactly 3 stars.
- **D57 Early reveal needs 2 ratings.** "Everyone rated or skipped" (Small) and "60% rated" (Medium, Large) fire early only with at least 2 ratings, the same floor as at the deadline.
- **D58 Rating marks watched.** Rating a film marks it watched. Undoing Mark watched works for 10 minutes and only before rating.
- **D59 Late call-outs only in Small groups.** A rating after the reveal joins the average; in Small groups it can also get a call-out. Medium and Large groups keep the 3 called out at the reveal.
- **D60 Changed my mind across groups.** The star score belongs to the person. Changing it after a reveal is logged in every group that revealed that film with them in it. The review and craft ratings stay per group and week.
- **D61 Picks from search.** A film found by search for a pick also joins the Wishlist. That "added" line is public, as before, but the pick itself stays sealed.
- **D62 Admin tools.** Admins can skip the current week from Home. Overriding the winner exists in the database (before anyone rates) but has no screen yet; it comes with the Phase 5 admin pass.
- **D63 Call-out reply.** "Make your case" posts a take, which needs Discussion (Phase 4). Until then the call-out shows with "Not now".
- **D64 Game-style rating (owner request).** Tapping a score tallies the stars in one by one with rising blips, then a fanfare that fits the score, a word ("Great!") and a sparkle burst. The reveal plays a thunk per rating and a fanfare for the average. Sounds are made with Web Audio in the browser: no sound files, no dependency. A Sound on/off toggle is saved on the device; reduced motion skips the tally.
- **D65 Notifications** for phase changes arrive with Web Push in Phase 5. Home looks again every minute and when the tab comes back.
- **D66 Discussion lives on a week.** Takes and replies belong to the week a film was the group's film (the latest, if it won twice). A film the group never watched has no Discussion tab content, only a note; Making Of links work for any film in the group's book.
- **D67 Gate before the reveal.** As PLAN 3.3 says: watched plus your own rating opens Discussion even before the reveal; otherwise it opens for anyone who has watched once the week reveals. Takes never show ratings, so nothing sealed leaks.
- **D68 Editing.** A take can be edited only until someone answers or replies (then it locks). Replies can be edited for 15 minutes. Deleting a post nobody answered removes it; otherwise it stays as "Deleted by author" so the thread still reads.
- **D69 Reply depth.** Top-level replies, then two levels below them. A reply to the deepest level sits at that level and quotes the reply it answers.
- **D70 Changed my mind credit.** "This changed my mind" on someone else's take or reply opens a small sheet to move your rating, then credits that post (one credit per change). A change already made in the Verdict tab can be credited the same way. The credit is a separate step (`credit_mind_change`), not part of `rate_title`.
- **D71 Mentions and reactions.** @mentions are stored with the reply (members of the group only); notifying them is Phase 5 with Web Push. Reactions: 👍 😂 😮 🔥 ❤️ 🍿, one per person per post.
- **D72 Spoiler links are hidden, not blurred.** The database does not send spoiler links to anyone who has not watched; they see a blurred placeholder with the count ("2 links have spoilers"). Safer than sending the link and blurring it in the browser.
- **D73 Link previews.** YouTube and Vimeo play inline after a tap (youtube-nocookie). Instagram shows a card that opens Instagram: embedding needs a Meta developer app token, which needs its own account, so it is left off for now. Other pages show title, site and image, fetched by our server with a guard against private network addresses.
- **D74 Reply images** go to a private storage bucket, one folder per group, readable by that group's members through signed links.
- **D75 Limits.** 10 takes an hour and 30 replies in 10 minutes per person per group, up to 4 attachments a post.

## The simple flow (owner request, replaces D50 to D63 where they disagree)

The owner found picks, Me too, voting and the reveal confusing. The flow is now: recommend, someone chooses, everyone watches when they can, everyone rates. Existing data carries over (`20261206000700_simple_flow.sql`).

- **D76 Four steps.** Recommend, Choose, Watch, Rate. Home circles the step the week is on. The Wishlist is now Recommendations (the URL stays `/wishlist`).
- **D77 Recommend with stars.** Recommending asks "I've seen it" or "I want to see it". Seen: your stars (required), a spoiler-free "Why watch it" (up to 280 characters) and spoiler-OK "My thoughts". Want to see: a reason (optional). A film someone else already recommended shows "Already recommended by X" with a way to add your own stars. Me too is gone.
- **D78 Taking turns.** Each week one member chooses. The turn goes to whoever has waited longest (never chose, then longest ago), then who joined first. The chooser can pass to the next person. Admins can choose for them or skip the week. Choosing is final: there is no changing the film once chosen. The first week starts as soon as the group has one; later weeks start on the group's week-start day. A week nobody chose by then is skipped.
- **D79 Rate any time, nothing sealed.** Stars show to everyone straight away, even before you've watched (they are not spoilers). Thoughts and the Discussion open once you mark the film watched; no rating is needed. Changing your stars on a chosen film is logged as Changed my mind. Craft ratings are gone.
- **D80 Settings.** Only the week-start day and time remain. Group size presets, pick modes, vote modes and the picks/vote/reveal deadlines are gone (their columns stay, filled from the week start).
- **D81 Watch whenever.** No deadline. Earlier films you haven't watched stay on Home under "Still to watch".
- **D82 Removed.** Picks, the shortlist, voting, tiebreaks, lost votes, the reveal page, call-outs, "made their case", and the per-week History page. History lists each week's film, who chose it, who recommended it and the average; a film links to its book.
- **D83 Old weeks.** Revealed weeks became watching weeks; weeks in picks or voting became choosing weeks; reviews moved to thoughts.
- **D84 The book moves like flat paper (owner request: the 3D fold was rejected).** Opening a film sets the book down on the table: it drops a little and straightens as it lands, every time (not when coming back to a tab from a thread). On phones the two pages are a stack of paper: forward, the film page slides off to the left with a tilt and the group's page underneath straightens up; back, the film page slides back on top (swipe or tap). On desktop a new tab's sheet is laid on top of the right page. No 3D, so nothing mirrors and nothing waits on images loading. Reduced motion fades instead.
- **D85 Home is about this week (owner request).** A compact header (group name small, a one-line headline, a small Recommend > Choose > Watch > Rate indicator, and everyone's face: a tick for watched, stars for rated, a red ring on the chooser). Then: on your turn, the recommendations grid with Choose this on every card and a search box for any other film, with "Pass to the next person" and "Skip this week (admins)" under it; on someone else's turn, the same grid with Recommend a film and "Seen it? Rate it" (admins also get "Choose for <name>"); while a film is on, the film as the hero, ratings so far, and an "Up next: recommendations" shelf. "Lately" is a narrow text-only column (no posters or pitches, so it never repeats the cards). The Members section and the big banner are gone from Home. Home and the Recommend page share one card (components/film/recommendation-card.tsx) and one data hook (useRecommendations in lib/wishlist.ts). Choosing from a card asks to confirm, then calls choose_film directly.
- **D86 "I want to see it" on someone else's recommendation is not on the cards yet.** Saving it needs a small new table (the old Me too table was removed in the simple flow), and the owner asked for no database change in this pass. The cards offer "Seen it? Rate it" instead, which saves stars the chooser can see. Adding "I want to see it" is one small migration when wanted.

## Flow audit (4 Dec 2026)

- **D90 Codes in the wrong box.** No database change. Code boxes drop spaces, dashes and dots and take any length, so pasting "ABCD-EFGH" works; O, 0, I and 1 are never in codes, so they are left out with a note rather than guessed. Under the box: "8 characters, 5 so far". A 6-character code on "I'm already a member" is explained as an invite code that goes with the group link, and pasting the link or the whole invite message there offers "Open the invite" with the code filled in. An 8-character code on an invite page points to "I'm already a member". Redeeming an invite code without its link was left out: the link is half of what keeps a group private (PRD 8.2).

## Phone shelf (6 Dec 2026)

- **D87 On a phone, recommendations are a video-shop shelf (owner request, after a record-crate app).** Films stand as cases you flick through sideways: the one in the middle faces you, the others turn to show their spine (in the film's spine colour, with the title), and its title and who recommended it sit under the shelf. Tap a case to bring it to the middle; tap the middle one to open it. Opened, the case sits on the left with its disc sliding out to the right (the film's still printed on the label), the genres, the group's Lowest / Average / Highest stars (the recommender's own stars count before anyone else rates it), and three tabs: Film (director, released, runtime, rating for your country, genres, streaming, story), Why (who recommended it and their reason) and Ratings (everyone's stars). Choose this, Seen it? Rate it and Open the film sit at the bottom. "Phone" means narrower than 640px, or shorter than 520px held sideways, so it works in portrait and landscape; in landscape the opened case sits side by side with the details. The Recommend page keeps a Shelf / Grid switch on phones; wider screens keep the grid. No database change.

## First-time help (6 Dec 2026)

- **D91 Say how it works, everywhere someone is new (owner request: "there are no instructions").** The welcome page gets a second page under the cover: How it works in five numbered colour cards (start a group, invite friends, recommend films, take turns choosing, watch rate talk), then "Which button is yours?" (no invite: Create group; invited: open the link and type the 6-character code; new phone: I'm already a member with an 8-character device code from Profile or from an admin). The same steps are at /how, linked from the group switcher menu, from My groups, and from the new checklist. My groups with no group explains what to do and shows the steps. A new group's Home shows a Getting started checklist (Invite your friends for anyone who may invite, Recommend a film, and when week 1 starts, with "Change when weeks start" for admins); someone who has just joined sees it as "Welcome to <group>". It ticks itself off from what has happened, goes away once all is done, and "Hide this" hides it on that device. No database change.
