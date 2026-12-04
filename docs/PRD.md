# Movie Club (working title): Product Requirements Document

> Converted from `docs/PRD.pdf` (Dec 4, 2026). Text is kept verbatim in plain-text blocks so the tables survive;
> diagrams are described in the appendix. If anything here looks off, `docs/PRD.pdf` is the source of truth.

## 1. Synopsis

```text
Movie Club is a private web app where small or large groups of film lovers pick a film each
week, vote on it, watch it, rate it blind and then talk about it in depth, including how it was
made and who made it.

The problem. Friend groups who love cinema talk in WhatsApp chats and spreadsheets.
Recommendations get lost, nobody knows what to watch next, ratings are swayed by
whoever speaks first, and the good conversation (an interview link, a scene breakdown, a
debate about the ending) scrolls away in a day.

Who it is for. Film buffs in closed groups: three friends, an office film club, a 60-person
cinephile circle. Every group is private and invisible to every other group.

What it does, in one week.

 1. Members recommend films for the week.
 2. The group votes in secret; the winner is revealed.
 3. Everyone watches, on their own time or together.
 4. Everyone rates in secret; ratings are revealed together.
 5. The group discusses: takes, scenes, craft, people, and behind-the-scenes links.
 6. The week is archived in the group's history.

What makes it different. Private group apps today focus on picking what to watch and
keep reviews short. Film tracking apps with depth are public and solo. Movie Club is built
around the conversation after the film, which none of the private group apps reviewed do,
and it borrows mechanics from outside film:

 Mechanic                     Borrowed from                           Used here for

 Sealed opinions revealed     X Community Notes (independent          Votes and ratings
 together                     ratings before status is shown)

 Agree / disagree on short    Polis                                   Takes
 statements

 Mechanic                     Borrowed from                           Used here for

 Rewarding a changed          Reddit r/changemyview (deltas)          Changed my mind
 mind

 Comments pinned to a         SoundCloud, Mixcloud                    Film timeline
 moment

 Comments synced to           Niconico, Bilibili (danmaku)            Moment notes and
 playback                                                             watch-along

 Notes on a specific line     Genius                                  Scene explanations

 Rooms that open as you       Fable                                   Episode rooms for
 progress                                                             shows

 Spoiler-free shareable       Wordle                                  Verdict card
 result

Platform. A responsive web app (PWA) built in code. It runs in any browser, installs to the
phone home screen, and needs no app store.
```

## 2. Goals, non-goals and principles

```text
The product succeeds if groups keep coming back every week and the talk after each film
is longer and richer than it would be in a group chat.

Goals

 1. Make the weekly ritual run itself: picks, vote, watch, verdict, discussion, with
    deadlines and nudges built in.
 2. Make discussion the core: every film gets structured, spoiler-safe, film-aware
    conversation.
 3. Keep every group fully private, enforced at the database level.
 4. Scale from 3 members to several hundred without changing the product, only the
    group's settings.
 5. Build the data model so public groups and a combined rating can be added later
    without a rebuild.

Non-goals (for now)

    Public profiles, followers, a global feed or discovery of other groups.

   Streaming or playing films inside the app.
   Direct messages between members (the group chat they already have covers this).
   Native iOS or Android apps.
   Monetisation.

Design principles

   The conversation is the product. Every screen either leads into discussion or feeds it.
   Sealed first, revealed together. Votes, ratings and predictions are hidden until the
   group's reveal, so nobody is swayed. After the reveal, everything shows who gave it:
   nothing in the app is anonymous.
   Spoiler-safe by default. Discussion about a film or episode unlocks only after a
   member has watched and rated it, or after the reveal.
   Anchor talk to the film. Comments can attach to a minute, a scene, a craft or a person,
   not just float under a title.
   Fast and calm. Logging, rating and posting take one or two taps. Competitor trackers
   lose users to slowness and crashes; speed is a feature.
   Cinematic, not cluttered. Poster-led, dark-first visual design. One accent colour
   reserved for what matters most on each screen.
   Plain names. Pages and features use plain words (Home, Wishlist, Discussion), not
   invented brand terms.
```

## 3. Users, roles and permissions

```text
One account can belong to any number of groups, and holds a different role in each.

Personas

   The organiser. Starts the group, invites friends, keeps the weekly cycle moving.
   Wants it to run without nagging people.
   The cinephile. Cares about direction, cinematography, the making of. Wants to share
   interviews and argue craft.
   The casual member. Watches most weeks, rates, reacts. Wants joining in to take
   seconds.

Roles inside a group

 Action                                              Owner    Admin    Member

 Recommend, vote, rate, discuss, share links         Yes      Yes      Yes

 Create personal invite codes (if the group allows   Yes      Yes      Setting
 member invites)

 Issue recovery codes, unblock members               Yes      Yes      No

 Edit group name, cover, schedule, pick mode         Yes      Yes      No

 Pin posts, write discussion prompts                 Yes      Yes      No

 Remove a post or link                               Yes      Yes      Own only

 Remove a member                                     Yes      Yes      No

 Promote or demote admins                            Yes      No       No

 Override a weekly winner or extend a deadline       Yes      Yes      No

 Transfer ownership, delete the group                Yes      No       No

Rules

    A group has exactly one owner. An owner who leaves can pick the next owner; if they
    don't, ownership passes automatically (8.19).
    A member who leaves keeps their star ratings (they belong to the member), but their
    reviews and posts stay in the group's discussions under their name, marked "left the
    group".
    A removed member loses access immediately and goes on the group's block list; they
    cannot rejoin through any invite until an admin unblocks them.
```

## 4. Feature list

```text
The product has 46 features across 11 areas; 30 ship in the MVP. Phase: MVP = first
release, v2 = next, Later = after v2. Public groups, the group directory and the combined
rating are future scope (section 12) and not counted here.

Area       Feature                What it does                                   Phase

Account    Join with link and     Open the group link, enter a personal code,    MVP
           code                   add name and avatar

Account    Profile                Name, avatar, top 4 films, rating history      MVP
                                  (others see only ratings from groups they
                                  share)

Account    Install to home        PWA install prompt, full-screen app icon       MVP
           screen

Groups     Create group           Name, cover image, tagline, timezone           MVP

Groups     Invite link and code   One group link plus a personal one-time        MVP
                                  code per invitee, with expiry

Groups     Roles                  Owner, admin, member with permissions in       MVP
                                  section 3

Groups     Group switcher         Move between all groups you belong to          MVP

Groups     Group settings         Schedule, pick mode, vote mode, reveal rule,   MVP
                                  member invites on/off

Wishlist   Shared Wishlist        Group list of titles anyone wants to watch     MVP
                                  someday

Wishlist   Add title              Search TMDB; poster, cast, crew, runtime,      MVP
                                  where to stream fill in

Wishlist   Me too                 Show interest in a Wishlist title              MVP

Wishlist   Share to app           Share a title or link from another app into    v2
                                  the Wishlist or Making Of (Android)

Weekly     Weekly picks           Members recommend for the week by pick         MVP
cycle                             mode

Weekly     Sealed shortlist       Picks hidden until the pick deadline, then     MVP
cycle      reveal                 revealed together

Weekly     Secret vote            Ranked or star-budget vote, hidden until       MVP
cycle                             close; winner revealed

Area         Feature            What it does                                   Phase

Weekly       Tiebreak           Rule-based tiebreak (section 8)                MVP
cycle

Weekly       Deadlines and      Countdown on Home, reminders before            MVP
cycle        nudges             each deadline

Weekly       Movie night date   Optional date and time for watching            v2
cycle                           together

Watching     Mark watched       Unlocks rating, which then unlocks             MVP
                                discussion; shows group progress

Watching     Moment notes       Notes pinned to a minute; visible to others    v2
                                after they watch

Watching     Watch-along mode   Timer that plays the group's moment notes      Later
                                alongside the film

Verdict      Sealed rating      5-star rating (half stars), hidden until the   MVP
                                reveal

Verdict      Review             Short or long written take                     MVP

Verdict      Craft ratings      Optional ratings for direction, writing,       MVP
                                cinematography, music, editing,
                                performances

Verdict      Standing ovation   Single shout-out to one cast or crew           v2
                                member

Verdict      Group reveal       Average, spread, biggest fan, harshest         MVP
                                critic, craft split

Verdict      Predictions        Predict your own and the group's rating        v2
                                before watching

Verdict      Verdict card       Spoiler-free shareable image of the group's    v2
                                result

Discussion   Takes              Short claims with agree/disagree slider and    MVP
                                reasons

Discussion   Replies            Threaded replies with rich attachments         MVP

Area         Feature              What it does                                      Phase

Discussion   Film timeline        Comments pinned to minutes, busiest               MVP
                                  moments shown

Discussion   Craft lanes          Discussion split by craft, the most split craft   v2
                                  highlighted

Discussion   Outlier call-out     Prompt asking outliers to defend their            MVP
                                  rating

Discussion   Head to head         Structured exchange between the two               v2
                                  members who disagreed most

Discussion   Changed my mind      Rating updates shown openly; persuasion           MVP
                                  credited

Discussion   Discussion prompts   3 to 5 film-specific questions, admin-            v2
                                  written or AI-drafted

Discussion   Scene explanations   Notes on a scene with the best one voted to       Later
                                  the top

Discussion   Voice replies        Up to 60 seconds, auto-transcribed                Later

Making Of    Share links          Paste YouTube, Instagram, articles,               MVP
                                  podcasts; preview cards

Making Of    Link tags            Interview, BTS footage, Article, Trivia,          MVP
                                  Theory, Review, Clip, Podcast, Video essay

People       Cast and crew        Full credits from TMDB on every title             MVP

People       Person page          Filmography plus where they appear in the         v2
                                  group's history

Shows        Show track           Shows run monthly with personal episode           v2
                                  progress

Shows        Episode rooms        Discussion per episode, opening as you            v2
                                  reach it

History      Group history        Archive of every week: picks, winner,             MVP
                                  ratings, best comment

History      Stats and yearly     Recommender record, taste match, most             v2
             recap                divisive, year in review
```

## 5. Information architecture

```text
The app has three levels: your account, a group, and a film inside that group.

sitemap · main pages only; full list in section 7

Sheets (Add title, Vote, Rate, Reveal) open over Home and Wishlist rather than as separate
pages. Show pages (v2) sit beside title pages with episode rooms in place of the timeline.
```

## 6. The weekly cycle

```text
Every group runs the same loop each week: picks, a secret vote, watching, sealed ratings,
then a reveal that starts the discussion.

weekly cycle · default schedule, group timezone

The times shown are defaults; owners and admins can move every deadline as long as
they stay in order inside the week. Discussion for a film never closes: it stays open as the
next week's picks begin, and the week appears in History from its own reveal.

Phase rules

 Phase        Opens                   Closes                         What members can do

 Picks        Week start              Pick deadline, or when every   Recommend one title with
                                      expected picker has picked     a pitch
                                      (Small)

 Vote         Shortlist reveal        Vote deadline, or when         Rank or star the picks,
                                      everyone has voted (Small)     never their own

 Watch        Winner reveal           Never                          Mark watched, then rate to
                                                                     enter Discussion

 Rate         Mark watched            Verdict reveal (edits after    Rate, review, craft ratings
                                      count as changed my mind)

 Discuss      After you rate, or      Never                          Takes, replies, timeline,
              at the reveal                                          links
```

## 7. Page specifications

```text
Section 7 covers 14 pages and 4 sheets (Add title, Vote, Rate, Reveal). Inside a group, a
bottom bar (mobile) or left rail (desktop) holds four tabs: Home, Wishlist, History,
Members. Title pages, person pages and sheets open on top.
```

### 7.1 Join with an invite

```text
    Purpose: get a friend into the group in under a minute, with no sign-up.
    Screen 1, the invite page: group cover, name, tagline, who invited you, a field for a 6-
    character personal code, Continue.
    Screen 2, about you: name (2 to 30 characters) and avatar (upload a photo, take one,
    or pick an illustrated avatar), then Join. Skipped if this device already has a profile
    from another group.
    After joining: Group home opens, with a one-time prompt to install the app to the
    home screen.
    States: wrong code ("That code doesn't match", attempts limited); expired ("This
    code has expired. Ask Kiran for a new one."); already used; revoked; already a member
    on this device (goes straight to Group home).
    Rule: the link alone shows only the cover, name, tagline and inviter. Nothing inside the
    group is visible until a valid code is entered.
```

### 7.2 Back on a new device

```text
    Purpose: open the app on a second phone or laptop without an account or password.
    From a device already in: Profile, then "Add another device", shows a one-time device
    code valid for 10 minutes.
    On the new device: open the app, tap "I'm already a member", enter the device code;
    the same profile, groups and ratings appear.
    Every device lost: a group admin creates a recovery code from Members, which
    reconnects the member to their existing profile. Every recovery is logged with who
    issued it, and in groups of 9 or more a second admin must approve it, so no single
    admin can quietly take over someone's profile.
    Later: an optional email or Google sign-in for self-service recovery.
```

### 7.3 My groups

```text
    Purpose: the starting point across all groups.

   Contents: one card per group: cover, name, this week's phase ("Voting closes in 6 h"),
   the action waiting on you ("Rate Past Lives"), unread count. "Create group" and "Join
   with code".
   Sort: groups with an action waiting on you first, then by latest activity.
   Empty state: "Start a group with your film friends" plus Create group and Join with
   code.
```

### 7.4 Create group

```text
   Steps: (1) name, cover image, tagline; (2) group size and pick mode (presets: Small,
   Medium, Large; see 8.3); (3) weekly schedule: week start day, pick deadline, vote
   deadline, reveal time, timezone; (4) invite: type each friend's name to get their
   personal code, then share the link and code.
   Defaults: week starts Monday 00:00; picks close Tuesday 21:00; vote closes
   Wednesday 21:00; reveal Sunday 21:00; group timezone = creator's.
   Validation: name 2 to 40 characters; deadlines must fall in order inside the week.
```

### 7.5 Group home

```text
   Purpose: show this week and the one action that matters now.
   Header: group name, week number, phase bar (Picks · Vote · Watch · Rate · Reveal)
   with the current phase highlighted and its countdown.
   Body changes by phase:
       Picks open: "Your pick" card (empty or chosen), who has picked (avatars, not
       titles), pick deadline.
       Vote open: shortlist revealed as poster cards with each recommender's pitch;
       vote control; who has voted.
       Watch: the winner as a large poster with runtime, where to stream, "Mark
       watched", group progress (watched / not yet).
       Rate: "Rate it" if you have watched; count of sealed ratings; reveal countdown.
       Reveal and after: reveal summary, top 3 takes, latest Making Of links, call-outs
       aimed at you.
   Also on Home: shows in progress (v2), last week's result in one line, a link to Wishlist.
   When phases overlap (last week's rating and this week's vote), the main card shows
   the action waiting on you that closes soonest; the other week shows as a smaller card.
```

### 7.6 Wishlist

```text
     Purpose: the group's long list of things to watch someday.
     Contents: poster grid or list; each item shows who added it, pitch, "me too" count,
     "lost a vote" badge if it was shortlisted and lost.
     Filters and sort: Movies / Shows (shows from v2); added by; most "me too"; newest;
     runtime; streaming service.
     Actions: Add title, Me too, Pick this week (when picks are open), Remove (own items,
     or admins).
```

### 7.7 Add a title (the showcase flow)

```text
Adding a film is the moment the app shows off: a member types a few letters and the film
arrives with its poster, backdrop, cast, trailer and where to watch, in three taps.

add a title · 3 screens, mock-up

Step 1: Type to search

    Search starts after 2 characters, 250 ms after the last keystroke, against movies,
    shows and people at once.
    Each result row: poster thumbnail, title, year, director (movies) or network and
    seasons (shows).
    Results are ranked by popularity, with exact title matches first; the top result is pre-
    highlighted so Enter opens it.
    Posters fade in from a blurred colour placeholder taken from the image, so the list
    never jumps.
    Searching a person ("Nolan") shows them first, then their films.

Step 2: Preview the film

    The sheet expands from the tapped row into a full preview (shared-element
    animation: the poster grows into place).
    Backdrop across the top with a gradient into the page; poster overlaps it.
    Title, year, runtime, genres, age certificate (member's country), director, and the
    TMDB score.
    Cast row: the top 8 cast as round photos with names, scrollable; tap one to open their
    Person page (v2; in the MVP the cast row shows name and role only).
    Key crew line: director, writer, cinematographer, composer.
    Where to watch in the member's country (default India): Stream, Rent and Buy rows
    with service logos and a JustWatch credit.
    Play trailer: the official YouTube trailer opens in an overlay.
    Pitch box (optional, 140 characters), then the main button Add to Wishlist and a
    secondary Make it my pick this week (shown only while picks are open).
    If the group has already watched it, the preview says when and shows the group's
    rating instead of the add button.

Step 3: It lands on the Wishlist

    The poster animates from the sheet into the first slot of the Wishlist grid, marked
    "new" with the adder's name.
    A short confirmation ("Added to the Wishlist") with Undo for 5 seconds.
    The group sees an activity line: "AP added Avengers: Endgame" with the poster and
    pitch, and a Me too button.

Edge cases

   Duplicate: if the film is already on the Wishlist, step 2 shows "Already on the Wishlist,
   added by Kiran" and the main button becomes Me too.
   No results: "Nothing found for 'Avengrs'. Check the spelling or try the original title."
   Slow network: skeleton rows in step 1; the preview opens with cached basics first and
   fills cast and streaming as they arrive.
   Missing poster: a designed placeholder with the title set in type, never a broken
   image.

Visual direction

   Dark-first, poster-led, with the backdrop and poster carrying the colour; the app's
   own chrome stays neutral.
   One accent colour for the primary action on each screen.
   Motion is short (200 to 300 ms) and purposeful: poster grows into the preview, flies
   into the Wishlist.
```

### 7.8 Vote (sheet)

```text
   Ranked mode: drag the picks into order; your own pick is locked out.
   Star-budget mode: spread 3 stars across picks; cannot give stars to your own pick.
   Confirm: votes can be changed until the deadline; they are never shown to others
   before close.
```

### 7.9 Title page

```text
   Header: backdrop, poster, title, year, runtime, director, where to stream, the group's
   week it was watched, the recommender.
   Tabs: Verdict · Discussion · Making Of · People.
   Spoiler gate: until you mark it watched, Discussion and the verdict are blurred with
   "Mark watched to open". After marking it watched, you rate it to open Discussion, or
   wait for the reveal. Making Of items marked "no spoilers" stay visible.
   Verdict tab: your rating and review; after the reveal, every member's rating and
   review with their name, the group's rating spread, average, craft split, biggest fan,
   harshest critic, changed-my-mind entries.
   Discussion tab: prompts (v2), takes, the film timeline, replies (8.9 to 8.13).
   Making Of tab: link cards grouped by tag, sorted by likes; "Share a link".
   People tab: cast and crew from TMDB grouped by department; tap a name for the
   Person page (v2).
```

### 7.10 Rate (sheet)

```text
   Contents: 5-star rating (half stars allowed), optional review text, optional craft ratings
   (6 rows of stars), optional standing ovation (v2).
   Rules: sealed until the reveal; editable until the reveal; after the reveal, a change is
   logged as "changed my mind" (8.12).
```

### 7.11 Reveal

```text
   Purpose: the moment of the week.
   Sequence: every member's rating appears with their name and photo, one at a time in
   small groups; in large groups the distribution fills in first, then the full named list; then
   average; then fan, critic, biggest craft split; then call-outs.
   Exit: "Start discussing" opens the Discussion tab.
```

### 7.12 Take thread

```text
   Contents: the take, its agree/disagree spread, reasons grouped by side, threaded
   replies, attachments (timestamp, person, film, link).
   Actions: move your slider, reply, react, credit a reply with "changed my mind".
```

### 7.13 Person page (v2)

```text
   Contents: photo, name, known for, filmography from TMDB, a strip of "in your group's
   history" (titles watched, average group rating, standing ovations received), discussion
   about this person.
```

### 7.14 Show page (v2)

```text
   Contents: seasons, episodes, each member's progress bar, episode rooms (locked
   until you reach that episode), season verdict.
```

### 7.15 History

```text
   Contents: a reverse-chronological list of weeks: week number, winner poster, all
   picks, group average, the comment of the week.
   Filters: year, recommender, rating range, genre.
```

### 7.16 Stats (v2)

```text
   Contents: recommender record (average rating of each member's winning picks),
   taste match (closest member to you), most divisive films, most-watched directors and
   actors, persuasion record, yearly recap.
```

### 7.17 Members and group settings

```text
   Members: list with role, joined date, picks made; for admins, the personal codes list
   (8.2), recovery codes and the block list.
   Settings (owner and admins): name, cover, tagline, schedule, pick mode, vote mode,
   reveal rule, member invites on or off, member cap, delete group (owner).
```

### 7.18 Profile and notifications

```text
   Profile: avatar, name, top 4 films, personal rating history. Each viewer sees only the
   ratings and reviews from groups they share with this member.
   Notification settings: per group: instant, daily digest, or off; always-on alerts for
   replies, mentions and call-outs aimed at you.
```

### 7.19 Further pages and states

```text
   Starting without an invite: someone opening the app fresh adds a name and avatar,
   then creates a group; invitees do this inside 7.1. Top 4 films and the install prompt
   (needed for notifications on iPhone) come after, both skippable.
   Notifications and activity: every alert in one list, plus the group's activity ("AP added
   Avengers: Endgame").
   Pick sheet: choose from the Wishlist or search, write a pitch; in Large groups it
   becomes Nominate.
   Week detail: opened from History: every pick and pitch, who voted for what, every
   rating, top takes, links.
   Search in a group: across titles, takes, replies and links.
   Account settings: add an email (optional, for recovery later), country for streaming
   data, leave a group, delete account, export ratings as CSV.
   About and credits: TMDB logo and notice, JustWatch credit.
   Reports (admins): reported posts with hide, delete and remove member.
   No access: for a removed or former member who opens a group link.
   Offline and errors: one shared design for offline, server error and not found.
```

## 8. How each function works

```text
Rules below are fixed unless section 7.17 lists them as a group setting (schedule, pick
mode, vote mode, reveal rule, member invites, code expiry, member cap).
```

### 8.1 Identity without sign-up

```text
   Joining creates a lightweight account behind the scenes (a Supabase anonymous
   session) stored in the device's browser. The member never sees a password or email.
   The session is created only after a valid code, so no empty accounts pile up.
   That account holds the name, avatar and every rating; groups, votes and posts all link
   to it.
   Risk: clearing browser data logs the member out, and on iPhone, Safari can clear a
   website's stored data after about a week without a visit unless the app is installed to
   the home screen. On iPhone the install prompt therefore repeats until the app is
   installed. Installing the app to the home screen makes this less likely, and device
   codes and admin recovery codes (7.2) reconnect the same account.
   Upgrade path: email or Google sign-in can be attached later without losing anything.
```

### 8.2 Invites and personal codes

```text
   Each group has one invite link. The link alone never lets anyone in.
   An admin (or a member, if the group allows it) creates a personal code by typing who
   it is for, for example "Ravi".
   Codes are 6 characters of letters and numbers, leaving out look-alikes (0 and O, 1 and
   I).
   A code works once, for one person, and expires after 48 hours by default; admins can
   choose 24 hours or 7 days.
   Members lists every code: who it is for, who made it, and its status (waiting, used,
   expired, revoked), with Copy, Revoke and Make a new code.
   Share: one tap copies a ready message with the link and the code, for WhatsApp or
   SMS.
   Attempt limit: 5 wrong codes per hour per device, then a wait.
   Member cap: when the group is full, new codes cannot be created.
   Fixed: removed members are blocked from every new code until an admin unblocks
   them.
```

### 8.3 Pick modes

```text
 Preset    Group size    How picks work

 Small     3 to 8        Every member recommends one title per week

 Medium    9 to 30       4 members pick each week, by rotation; everyone
                         gets a turn every few weeks

 Large     31+           Anyone nominates; members upvote nominations;
                         the top 4 at the pick deadline go to the vote

   A pick can come from the Wishlist or a new search; a new title is also added to the
   Wishlist.
   A title the group has already watched cannot be picked again unless an admin allows
   rewatches.
   Missed pick (Small, Medium): the member's turn is skipped and the vote runs with
   the picks made. Fewer than 2 picks at the deadline: the deadline extends 24 h once,
   then the top "me too" Wishlist title fills the gap. With exactly 1 pick and an empty
   Wishlist, that pick wins without a vote.
```

### 8.4 Sealed shortlist

```text
   Picks are invisible until the pick deadline (or until every expected picker has picked, in
   Small groups). Large groups are the exception: nominations are visible so members
   can upvote them.
   At reveal, all picks appear together with each recommender's pitch.
```

### 8.5 Voting and tiebreaks

```text
   Ranked vote (Small): each member ranks the picks except their own. Points: first
   place earns the number of options on your ballot, then one less per place (Borda
   count).
   Star-budget vote (Medium, Large): each member spreads 3 stars across the shortlist,
   none on their own pick.
   Votes are editable until close and fixed: never visible before close. After close,
   everyone sees who voted for what.
   Tiebreak order: (1) more first-place votes or more members giving stars; (2) more "me
   too" on the Wishlist; (3) the recommender who has waited longest since their last win.

   Losing picks return to the Wishlist with a "lost a vote" badge and keep their "me too"
   count.
   Admins can override the winner (logged in History as "chosen by admin").
```

### 8.6 Mark watched and the spoiler gate

```text
   "Mark watched" is one tap on Home or the title page; it can be undone within 10
   minutes.
   Fixed: until a member marks a title watched, they cannot see its ratings, reviews,
   takes, timeline or replies. Making Of links stay visible only if tagged "no spoilers".
   Fixed: reading or posting in Discussion also needs your own rating, or the group's
   reveal, so early takes cannot sway sealed ratings.
   Members who watched before joining the group can mark it watched at any time.
```

### 8.7 Sealed rating and the reveal

```text
   Rating: 0.5 to 5 stars, in half stars. Review: optional, up to 5,000 characters.
   Reveal trigger: whichever comes first: every member who was in the group when the
   vote closed has rated or tapped Skip this week (Small groups), or the reveal deadline.
   In Medium and Large groups an optional early reveal fires when 60% of members
   have rated.
   If fewer than 2 ratings exist at the deadline, the reveal waits 48 h once, then fires
   anyway.
   After the reveal, late raters see everything as soon as they submit their own rating;
   late ratings join the averages.
   Reveal summary (shown above every member's named rating): average (one
   decimal), spread (lowest to highest), biggest fan (highest), harshest critic (lowest),
   craft with the widest gap.
```

### 8.8 Craft ratings

```text
   Six optional 5-star ratings: Direction, Writing, Cinematography, Music and sound,
   Editing, Performances.
   Craft split = standard deviation of the group's ratings per craft; the highest is
   highlighted ("You split on cinematography").
   A craft needs at least 3 ratings to be shown.
```

### 8.9 Takes

```text
   A take is a claim of up to 200 characters, posted on a title's Discussion tab.
   Others respond on a 5-step slider: strongly disagree, disagree, unsure, agree, strongly
   agree. Every response shows the member's name and photo.
   Any step except unsure opens an optional reason box (140 characters); reasons show
   grouped by side.
   Split score = how close the group is to 50/50 between agree and disagree, with at
   least 3 responses. Default sort: most split, then newest.
   The author cannot move their own slider. A take locks once it has a response; the
   author can delete it or post a new one.
```

### 8.10 Film timeline

```text
   Any comment or take can carry a timestamp (mm:ss, within the runtime).
   The timeline groups comments into 2-minute buckets and shows the busiest as peaks.
   Desktop: a horizontal strip across the runtime with markers. Mobile: a list of the 5
   busiest moments, then all moments in time order (SoundCloud's own mobile app
   drops the waveform view for the same reason: markers crowd on narrow screens).
   Tapping a moment opens every comment pinned within that bucket.
```

### 8.11 Outlier call-out and head to head

```text
   After the reveal, any member whose rating is 1.5 or more stars from the group average
   gets a call-out: "You gave it 4.5 stars. The group says 2.5. Make your case." with a reply
   box that posts as a take.
   Medium and Large groups: only the 3 furthest members are called out. The average
   used leaves out the member being called out, and each member gets at most one call-
   out per film.
   Head to head (v2): the two members furthest apart are invited to a 3-round exchange
   (opening, reply, closing; 600 characters each; 48 h per round). Others vote on who
   argued better once it closes. Either member can decline.
```

### 8.12 Changed my mind

```text
   After the reveal, a member can change their rating. Any change is shown as "Ravi: 3 to
   4 stars".

   The member can optionally credit a take or reply as the reason; its author gets one
   persuasion point per credited change.
   Fixed: the original sealed rating is kept for the reveal record; the latest rating feeds
   averages and stats.
```

### 8.13 Replies and attachments

```text
   Replies nest 2 levels deep; deeper replies flatten with a quote.
   Attachments: a timestamp, a person (from the title's credits), another film (TMDB
   search), a link, an image.
   @mentions notify the member mentioned. Reactions: one tap from a set of 6.
```

### 8.14 Making Of links

```text
   Paste any URL. YouTube and Vimeo embed and play inline. Instagram reels and posts
   embed through Meta's embed service, which needs a Meta developer app token on
   the server; without it, or when a post blocks embedding, a card with the link opens
   Instagram. Other links show title, site and image from the page's metadata.
   Required: one tag (Interview, BTS footage, Article, Trivia, Theory, Review, Clip,
   Podcast, Video essay). Optional: one line on why it is worth it. Spoiler toggle defaults
   to "contains spoilers".
   Duplicate check: the same URL (after removing tracking parameters) on the same
   title merges into the existing card and adds the sharer as "also shared by".
   Sort: most liked, then newest. Admins can pin up to 3.
```

### 8.15 Moment notes and watch-along (v2, Later)

```text
   Moment notes: while watching, a member taps "Note" in the app, types a line, and the
   current timer value is attached. Notes stay private until the member marks the film
   watched, then join the timeline.
   Watch-along (Later): the member starts a timer in sync with their player; the group's
   notes appear at their timestamps. Pause and seek are manual.
```

### 8.16 Shows (v2)

```text
   Shows run on their own track: once a month members recommend shows and the
   group votes (same rules as movies); one show wins the month, and admins set its
   season deadline.

    Each member logs progress by episode; marking an episode marks all earlier ones.
    Each episode has its own room, unlocked when the member reaches it. A season
    verdict opens when the member finishes the season.
```

### 8.17 History and stats

```text
    A week is saved to History at its reveal and keeps updating as late ratings and posts
    arrive: picks, votes (who voted for what), winner, ratings, top take, comment of the
    week (most reactions).
    Recommender record: average group rating of a member's winning picks (min 3 wins
    to show).
    Taste match: average gap between two members' ratings on films both rated (min 5
    shared films); smallest gap = closest match.
    Most divisive: films with the widest rating spread.
```

### 8.18 Title data: where posters, cast and streaming come from

```text
All film and show data comes from The Movie Database (TMDB), a free, community-built
film database with an API. It is free for non-commercial use as long as the app credits
TMDB as the source (TMDB API FAQ).

 Data                            Where it comes from in TMDB           Shown in

 Search results                  Multi-search (movies, shows,          Add a title, step 1
                                 people in one call)

 Title, year, runtime, genres,   Movie or TV details                   Preview, title page
 overview

 Poster and backdrop             Image CDN, several sizes (small for   Everywhere
 images                          lists, large for headers)

 Cast and crew with photos       Credits                               Preview cast row,
                                                                       People tab

 Trailer                         Videos (YouTube keys)                 Play trailer

 Age certificate                 Release dates by country (movies);    Preview
                                 content ratings (shows)

 Where to watch                  Watch providers, member's country     Preview, title page
                                 (default IN)

 Data                          Where it comes from in TMDB             Shown in

 Person filmography            Person combined credits                 Person page

 Seasons and episodes          TV season details                       Show page

How it is fetched

   The browser never calls TMDB directly: a small server route holds the API key, calls
   TMDB, and caches the result.
   One call per title fetches details, credits, videos, release dates and watch providers
   together (TMDB lets several be appended to one request).
   Cache: search results 24 h; the whole title response 24 h, because it includes
   streaming availability, which changes often.
   When a title is added, its core fields (title, year, poster path, runtime, director) are
   saved in the app's own database, so Wishlist and History load without waiting for
   TMDB.

Credits the app must show

   TMDB: its logo and the line "This product uses the TMDB API but is not endorsed or
   certified by TMDB" in an About or Credits screen (TMDB API FAQ).
   Streaming availability: the data is from JustWatch and must be credited to JustWatch
   wherever it appears (TMDB watch providers reference).
   If the app ever becomes commercial, TMDB's terms need to be reviewed again (TMDB
   API terms).

Fallbacks

   TMDB down: cached data shows; new searches say "Search is down, try again soon".
   A title missing from TMDB: a member can add it manually (title, year, poster upload),
   marked "added by hand".
```

### 8.19 Edge cases

```text
   Joining mid-week: new members take part from the next phase that opens and do
   not count toward "everyone rated" for the current week.
   Group created mid-week: the first week starts on the next week-start day; until then
   the group fills its Wishlist.
   Last tiebreak: if every rule ties, a random draw that everyone can see.

   Code attempts: device codes and recovery codes share the invite code attempt
   limit.
   Votes close early when every member has voted (Small groups), the same as picks.
   Extensions cascade: if a pick or reveal extension runs past the next deadline, later
   deadlines move by the same amount; next week's picks never open before this week's
   reveal. With 0 picks, the week is skipped.
   Nobody watches: a week with no ratings at the reveal deadline is marked Skipped in
   History. Admins can also skip a week or pause the group for holidays.
   Skip this week: any member can tap it, so they do not hold up an early reveal.
   Rewatches: when admins allow one, it gets its own week, discussion and a new rating
   version; History shows both.
   Ties at the reveal: biggest fan and harshest critic list everyone tied, and both labels
   hide when the spread is under 1 star.
   Timezones: deadlines show in each member's local time, with the group's time on tap.
   They are stored in the group's timezone, so a daylight-saving change keeps them at
   the same local clock time.
   Group outgrows its size preset: at the 9th or 31st member, admins are prompted to
   switch modes; it never switches mid-week.
   Owner leaves or deletes their account: ownership passes to the longest-serving
   admin, then the longest-serving member. Admins cannot remove other admins or the
   owner.
   Account deletion: History keeps a frozen copy of past averages; the member chooses
   whether their posts stay as "Deleted member" or are removed.
   Editing posts: replies and links can be edited for 15 minutes, then show "edited";
   deleting leaves "Deleted by author".
   Invite codes: 5 wrong attempts per hour per device, then a wait.
   Region: streaming availability and certificates follow each member's country,
   defaulting to India.
   Following threads: you follow a thread when you post or reply in it, and can mute it.
```

### 8.20 Accessibility

```text
   WCAG 2.2 AA contrast, including text over posters and backdrops (a dark gradient
   sits behind any text on an image).

   Every control works with a keyboard and a screen reader: half stars with arrow keys,
   the 5-step slider with named steps, ranked voting with up and down buttons as well as
   drag.
   Reduced-motion setting respected: the poster grow and fly-in animations become
   simple fades.
   Posters and cast photos carry alt text (title and year; name and role).
   Voice replies (Later) come with transcripts.
   Tap targets at least 44 px.
```

## 9. User flows

```text
Seven flows cover the product; the two that branch are drawn, the straight ones are
numbered steps.
```

### 9.1 Create a group

```text
 1. On My groups, tap Create group.
 2. Enter name, cover image (upload or pick a film backdrop), tagline.
 3. Choose a size preset (Small, Medium, Large); pick mode and vote mode fill in from it.
 4. Confirm the schedule (defaults from section 7.4) and timezone.
 5. Create a personal code for each friend and send it with the group link (WhatsApp,
   Instagram, SMS).
 6. Land on Group home in the Picks phase, with a prompt to add the first titles to the
    Wishlist.
```

### 9.2 Join a group

```text
join flow · link plus personal code, no sign-up

Anyone can open the link, but only a valid personal code gets them in. Expired, used,
revoked and wrong codes each show their own message (7.1).
```

### 9.3 Pick and vote

```text
  1. Picks open: Home shows "Your pick" (Small) or "Your turn to pick" (Medium) or
     "Nominate" (Large).
  2. The member opens the pick sheet, chooses from the Wishlist or searches TMDB,
     writes a pitch (up to 140 characters), confirms.
  3. Others see that the member has picked, but not what (Small and Medium; Large
     nominations are visible).
  4. At the pick deadline the shortlist reveals; everyone gets a notification.

5. Each member opens Vote, ranks or stars the picks (never their own), confirms; they
  can change it until close.
6. At the vote deadline the winner reveals on Home with who voted for what; losing
  picks return to the Wishlist.
```

### 9.4 Watch, rate, reveal, discuss

```text
verdict to discussion flow · 3 decisions

Changed my mind only counts after the reveal and for any change; the member can credit
the take or reply that moved them, and its author earns a persuasion point.
```

### 9.5 Share a Making Of link

```text
 1. On a title page, open Making Of and tap Share a link (or, from v2 on Android, share
    from YouTube or Instagram straight into the app and pick the title).
 2. Paste the URL; the app fetches a preview.
 3. If the URL is already on this title, the app shows the existing card and adds "also
   shared by" instead of posting twice.
 4. Pick a tag (Interview, BTS footage, Article, Trivia, Theory, Review, Clip, Podcast, Video
   essay), add an optional line, set the spoiler toggle (default: contains spoilers).
 5. Post. Members who have not watched see the card blurred if it contains spoilers.
```

### 9.6 Post a take

```text
 1. On the Discussion tab, tap New take.
 2. Write the claim (up to 200 characters); optionally attach a timestamp, a person or a
   link.
 3. Post. Others answer on the 5-step slider; any step except unsure opens an optional
    reason box.
 4. The take's split updates live; the most split takes rise to the top.
```

### 9.7 Follow a show (v2)

```text
 1. A show wins the monthly show vote.
 2. Each member marks episodes watched as they go; marking an episode marks all
   earlier ones.
 3. Each episode room unlocks for a member when they reach it.
 4. When a member finishes a season, they rate it; the season verdict reveals at the
   group's season deadline.
```

## 10. Data model

```text
The model splits into what belongs to a person or the film catalogue, and what belongs to
one group. That split is what makes privacy simple now and public groups possible later.

data model · 16 entities in 2 ownership zones

Key decisions

    One rating per person per title (highlighted in the diagram), not per group. A member
    in three groups rates a film once; each group shows it to its own members. This lets a
    combined rating be calculated later from data that already exists.
    Group visibility field from day one. Every group has visibility = private . Public
    groups later become a setting, not a migration.
    Title data is cached, not owned. Titles mirror TMDB and are shared by every group;
    discussion about a title is always group-owned.
    Ratings keep history. Each change after the reveal is stored as a new version (score,
    time, credited post), which powers changed my mind and keeps the original sealed
    score for the record.
    Suggested stack: Next.js PWA on Vercel; Supabase (Postgres, auth, row-level
    security, realtime, storage); TMDB API for titles; Web Push for notifications.

Cross-group rules

    Same film in two groups: you rate once. If you already rated it for group A, the score is
    pre-filled when group B picks it, and stays sealed in B until B's reveal. Each group
    keeps its own reveal record. If you change your score after group A's reveal, it shows
    as changed my mind only in groups that have already revealed; elsewhere it just
    updates your sealed score.
    Reviews are per group: the star score is shared, but the written review and craft
    ratings carry a group id, so a review written for one group never shows in another.
    Watched is personal: marking a film watched in any group, or before joining, opens its
    spoiler gate in every group you belong to, because you have seen it.
    One task, not three: if three groups picked the same film, Home and My groups show
    "Rate Past Lives" once.

Tables not drawn above

    Rating version, Review (per group), Reveal (per group per week)
    Me too (who, not just a count), Reaction, Report, Pin, Bookmark
    Notification, Push subscription, Device code, Recovery code, Block list
    Show, Season, Episode, Episode progress
    Prediction, Standing ovation, Persuasion credit
    Membership status (active, left, removed, blocked) and group settings (schedule,
    vote mode, reveal rule, member cap)
    Take and Link also carry a week id, so a rewatch gets its own discussion.
```

### 10.1 Technical architecture and storage

```text
For 3 to 4 people the whole app runs on free plans: a Next.js web app on Vercel, Supabase
for the database, sign-in, live updates and file storage, and TMDB for film data and images.

technical architecture · small-scale setup

The browser talks to Supabase directly for app data (row-level security decides what
each person may read) and to Vercel's server routes for anything that needs a secret key,
such as TMDB. Posters and cast photos load straight from TMDB's image servers and are
never copied.

The stack

 Layer              Choice                             What it does here

 Frontend           Next.js (React), Tailwind CSS,     Pages, the add-a-title animations,
                    Motion for animation               installable PWA

 Hosting            Vercel (Hobby plan)                Serves the app and its server routes;
                                                       one daily keep-alive job

 Database           Supabase Postgres with row-level   Every group, pick, vote, rating, take,
                    security and pg_cron               reply and link; deadline and reveal
                                                       timing

 Layer             Choice                                 What it does here

 Sign-in           Supabase Auth                          No sign-up: a session per device,
                                                          plus personal invite codes and
                                                          device codes

 Live updates      Supabase Realtime                      New takes, replies and reveals
                                                          appear without refreshing

 File storage      Supabase Storage                       Profile photos, group covers, hand-
                                                          added posters

 Film data         TMDB API through a server route        Search, details, cast, trailers, where
                                                          to watch

 Images            TMDB image CDN                         Posters, backdrops, cast photos

 Notifications     Web Push from a server route           Deadline reminders, reveals, replies

Where everything is stored

 Data                                  Stored in           Notes

 Groups, members, invites, weeks,      Postgres            One row each; tiny
 picks, votes

 Ratings, reviews, craft ratings,      Postgres            One rating per person per title,
 rating history                                            with versions

 Takes, responses, replies, moment     Postgres            Plain text plus timestamps and
 notes                                                     attachments as references

 Making Of links                       Postgres            The URL plus fetched title, site and
                                                           preview image URL; the video
                                                           itself stays on YouTube or
                                                           Instagram

 Film details                          Postgres (titles    A cached copy of core fields from
                                       table)              TMDB for fast lists

 Posters, backdrops, cast photos       Not stored          Only TMDB's image path is saved;
                                                           the image loads from TMDB

 Data                                  Stored in          Notes

 Profile photos, group covers, reply   Supabase           Resized on upload
 images, hand-added posters,           Storage
 voice notes (Later)

How titles and posters are pulled

 1. The member types in Add a title; the app calls its own server route /api/search?
   q=aveng .
 2. The route calls TMDB's multi-search with the secret key, trims the result to what the
    screen needs, and caches it for 24 hours.
 3. Each result carries a poster path such as /abc123.jpg . The app builds the image
   address itself: https://image.tmdb.org/t/p/ + size + path (image sizes).
 4. When a result is highlighted, the app prefetches its full details (credits, videos,
    release dates, watch providers in one call), so the preview opens instantly.
 5. On Add, the core fields are written to the titles table and a Wishlist item is created;
   the poster path is stored, not the image.

 Where it appears                Image size

 Search results, small lists     Poster w92 or w185

 Wishlist grid, Home cards       Poster w342

 Preview and title page poster   Poster w500

 Title page backdrop             Backdrop w780 (phone), w1280 (desktop)

 Cast photos                     Profile w185

Timed events

   Deadlines run inside the database: a pg_cron job in Supabase runs every minute,
   checks each group's deadlines in its timezone, and closes picks, closes votes and fires
   reveals.
   Vercel's free plan cannot do this: its scheduled jobs run at most once a day, and only
   somewhere within the set hour (Vercel cron limits).
   When a phase changes, the database calls the push sender route, and Realtime
   updates every open screen.

Cost and limits at 3 to 4 people

    Supabase free plan: 500 MB database, 1 GB file storage, 50,000 monthly active users,
    up to 2 active projects (Supabase pricing). A year of one small group's text, ratings
    and links should use a few megabytes (estimate).
    Free Supabase projects pause after a week with no activity (Supabase pricing). To be
    safe, a once-a-day Vercel job (allowed on the free plan) makes a small request to the
    database, so a quiet week never pauses the project.
    Vercel Hobby plan: $0 a month with usage caps that cannot be raised (Vercel pricing).
    Vercel positions Pro for businesses; check its terms if the app ever charges money.
    TMDB: free for non-commercial use with attribution (section 8.18).
    Total running cost: ₹0 a month; a custom domain is optional.

The path to scale

 Stage      Rough size                              What changes

 Now        1 group, 3 to 4 people                  Free plans as above

 Growing    Dozens of private groups, hundreds      Supabase Pro from $25 a month (8 GB
            of members                              database, 100 GB file storage) and
                                                    Vercel Pro at $20 a month (Supabase
                                                    pricing, Vercel pricing); database
                                                    indexes on group_id and title_id;
                                                    paginated discussions; notification
                                                    sending moved to a queue

 Public     Public groups and a combined rating     A search service for groups and
                                                    discussions; cached public title pages;
                                                    moderation tools; a nightly job that
                                                    recalculates combined ratings; review
                                                    TMDB's terms for commercial use

Nothing in the data model changes between stages; only plans, indexes and background
jobs do.
```

## 11. Privacy, notifications, moderation and scale

```text
Privacy is enforced by the database, not the interface: a bug in the front end must never
show one group's content to another.

Privacy

   Every group-owned row (picks, votes, discussions, links, history) carries a group id.
   Postgres row-level security allows reads and writes only when the user has an active
   membership in that group.
   Sealed data (votes before close, ratings before reveal, picks before the pick deadline)
   is readable only by its author until the reveal time, also enforced by row-level security;
   totals are computed server-side.
   Personal ratings belong to the member. Inside a group, a member's rating is visible
   only to members of that group.
   No group is listed, searchable or linkable from outside except through its invite page.

Notifications

 Trigger                                               Default        Channel

 Your deadline in 12 h (pick, vote, rate)              On             Push, in-app

 Shortlist revealed, winner revealed, verdict          On             Push, in-app
 revealed

 Reply to you, mention, call-out aimed at you          On, always     Push, in-app

 New take, new link, new reply in threads you follow   Daily digest   In-app, email optional

 Someone joined with your code (inviter and            On             Push, in-app
 admins)

   Groups over 30 members default all non-personal alerts to the daily digest.
   Push uses Web Push for the installed PWA (supported on Android and on iOS 16.4+
   when installed to the home screen).

Moderation

   Report button on every post, take, reply and link; reports go to the group's admins.
   Admins can hide a post (author and admins still see it), delete it, or remove the
   member.
   Rate limits: 30 posts per member per hour; 10 links per member per day per title.

Scale

 Behaviour     Small (3 to 8)      Medium (9 to 30)            Large (31+)

 Picks         Everyone            4 rotating                  Open nominations, top 4

 Vote          Ranked              3-star budget               3-star budget

 Reveal        When all rated or   Deadline or 60% rated       Deadline or 60% rated
               at deadline

 Reveal        Each member's       Distribution, then every    Distribution, then every
 display       score               member's named rating       member's named rating

 Call-outs     Every outlier       Top 3                       Top 3

 Timeline      All comments        Busiest moments first       Busiest moments first

 Alerts        Instant             Instant                     Digest

Performance targets

    First load under 2.5 s on a mid-range Android phone over 4G; later loads under 1 s from
    cache.
    Rating, voting, reacting and posting reflect on screen immediately (optimistic
    updates) and sync in the background.
    Lists paginate at 30 items; images served as WebP at the size shown.
```

## 12. Release plan and future scope

```text
The MVP ships the full weekly loop for movies; everything else waits until real groups use
it.

release plan · 3 phases, 2 proposed gates, not to scale

The gates are proposals: move to the next phase only when the loop holds up with real
use, not on a date.

Future scope: public groups and a combined rating

     Public groups. A group's visibility switches to public: it appears in a directory by
     theme (for example "Malayalam cinema", "Horror", "Kubrick deep dives"), anyone can
     join, and admins moderate. Private groups stay invisible.
     Combined rating. Each title gets a score calculated from every member's rating
     across all groups, shown beside the TMDB score, never replacing it.
     Private ratings in the combined score. Proposed: they count toward the total. Inside
     groups nothing is anonymous; whether a member's name appears beside their rating
     in public is decided when public groups are built. No private group's name, discussion
     or membership is ever exposed.
     Weighting (to decide later). Options include one vote per person, or weighting by
     how many films a member has rated, to reduce drive-by ratings.
     What must already exist (it does, per section 10): ratings stored per person per title,
     a visibility field on every group, and title data separated from group content.
```

## 13. Open questions

```text
Five decisions are still open; three were settled on 4 Dec 2026.

     Product name. "Movie Club" is a working title.
     Watching together or apart? If groups watch together, movie night date and time
     move from v2 into the MVP.

    One weekly film, or several? This PRD assumes one winner per week; some groups
    may want the top 2.
    Shows in the MVP? Shows are v2 here because episode tracking roughly doubles the
    watch and discussion work. Also open: should ratings stay hidden until the reveal
    (current spec), or show the moment each person rates?

Decided

    Rating scale: 5 stars, in half stars.
    Anonymity: nothing in the app is anonymous. Every rating, vote, take response and
    post shows who gave it. Ratings and votes are still hidden until each reveal, then
    shown with names.
    Joining: no sign-up. A group link plus a personal code that works once and expires,
    then a name and avatar.
```

## 14. Visual direction: every film is a book

```text
Every film in a group is shown as a book: the left page is the film, the right page is what
the group thinks of it, and the group's Home is its library.

How much immersion, where

 Tier                Screens                               Treatment

 Showpiece           Invite page, rating reveal, year in   Full immersion: object on a grainy
                     review, group's first night           dark surface, page turns, big
                                                           display type

 Signature           This week's film on Home, shortlist   One bold moment under 1.5 s, then
                     and winner reveal, add-a-title        calm
                     preview, the shelf

 Calm with           Empty states, errors, members and     Texture and voice only, no motion
 character           codes, settings

 Invisible craft     Discussion, Wishlist browsing, rate   Fast, quiet, readable; no texture
                     sheet, search                         behind text

Rules: one showpiece per visit; every sequence can be skipped and plays in full only the
first time; reduced-motion turns page turns into fades; no 3D engine except an optional
invite-page object with a flat fallback.

The film book

    Desktop: an uneven spread. Left page about 40% (backdrop, poster, title, year,
    runtime, director, cast, where to watch, trailer); right page about 60% (Verdict,
    Discussion, Making Of, People). Each page scrolls on its own.
    Bookmark tabs: the right-page sections appear as ribbons on the page edge, tinted
    with the film's colours.
    Opening: the first time a member opens a film, the cover opens in about 400 ms; after
    that the book is already open.
    Mobile: one page at a time. Tapping a film opens to the left page; swiping or tapping
    the page corner turns to the right page. On the right page the tabs pin to the top, with
    a thin strip showing the poster and title so you never lose which film you are in.
    Style: a book in structure more than material: two panels, ribbons, the page turn and
    spines, on a clean surface with light grain, so long discussions stay readable.

Covers and logos

Each book's cover has two separate layers, the cover art and the title logo, and either can
be changed independently.

 Layer      Default (pulled by the system)           Alternatives

 Cover      The film's main TMDB poster              Any other TMDB poster (including
 art                                                 other languages) or backdrop; an
                                                     uploaded image

 Title      The film's TMDB title logo (a            Another TMDB logo; the title typeset
 logo       transparent title image)                 in one of 4 house type styles; no logo
                                                     (for art that already contains the title)

    Change both together: upload art that already carries the title and switch the logo
    off.
    Logo controls: position (top, centre, bottom) and light or dark version, picked
    automatically for contrast and changeable by hand.
    No TMDB logo: the title is typeset in the house style.
    Who can change it: the member who recommended the film and admins. The change
    applies only to that group's copy of the book; other groups keep their own.
    Reset: "Use the original" restores the system cover and logo. Each change is noted on
    the book ("Cover by Kiran").

   The spine on the shelf takes the cover's main colour and the title, so a custom cover
   changes the shelf too.
   Uploads: JPG, PNG or WebP up to 10 MB, cropped to 2:3, stored in Supabase Storage
   at fixed sizes for cover, card and spine. Uploaded art is the uploader's responsibility;
   groups are private, so it is never shown outside the group.

The group's library (Home)

   On the table: this week's book lies open with its countdown and the one action
   waiting on you.
   During the vote: the shortlist is books lying face-down, flipping over at the reveal.
   Wishlist: a stack of books waiting to be read.
   The shelf (History): each past week is a spine in its cover's colour with the title and
   the group average; it fills up over the year.
   Mobile: the open book becomes a card at the top, and the shelf scrolls sideways.

Data needed: a group copy of each title storing cover source (TMDB poster, TMDB
backdrop or upload), logo source (TMDB logo, house style or none), logo position and
tone, spine colour, and who changed it and when.
```

## Appendix: diagrams (described from the PDF)

**Sitemap (section 5).** Open an invite or start a group (personal code, then name and avatar) leads to My groups. From My groups: Profile (your ratings, shown per group) and Create group (name, schedule, pick mode). Inside a group, four tabs: Home (this week's phase), Wishlist (titles to watch), History (every past week), Members (invites and settings). Opening any film or show leads to the title page, four tabs locked until you mark it watched: Verdict (ratings and reveal), Discussion (takes and timeline), Making Of (interviews and BTS), People (cast and crew). Discussion leads to Take thread (replies and reasons); People leads to Person page (filmography and talk).

**Weekly cycle (section 6), default schedule in the group timezone.** Picks Mon to Tue 21:00 (shortlist revealed Tue 21:00). Vote Tue 21:00 to Wed 21:00 (winner revealed Wed 21:00). Watch and Rate (sealed) Thu to Sun 21:00. Discuss opens once you rate; call-outs after the reveal. Verdict revealed Sun 21:00.

**Join flow (9.2).** Link plus personal code, no sign-up. Expired, used, revoked and wrong codes each show their own message.

**Pick and vote (9.3).** Drawn as the numbered steps in 9.3.

**Watch, rate, reveal, discuss (9.4).** Member marks it watched, then rates and reviews (sealed). Everyone rated? yes: group reveal; no: reveal at the deadline. After the reveal: off by 1.5+ stars? yes: call-out "make your case". Then takes, replies, timeline. Rating changed? yes: shown as changed my mind. Then the week is saved to History.

**Data model (section 10), 16 entities in 2 ownership zones.**
Shared (belongs to a person or the catalogue): User (id, name, photo, avatar, top 4 films); Title (tmdb_id, type, credits, runtime); Rating (user_id, title_id, star score, versions; one per person per film); Watch log (user_id, title_id, watched_at, episode).
Owned by one group (every row carries group_id): Group (name, cover, timezone, pick_mode, visibility); Membership (user_id, role, joined_at, notify); Invite (code, made_for, expires_at, status); Week (number, phase, deadlines, winner); Pick (week_id, user_id, title_id, pitch); Vote (pick_id, user_id, rank or stars); Wishlist item (title_id, added_by, pitch, me_too); Link (title_id, url, tag, spoiler, likes); Take (title_id, text, timestamp, split); Take response (take_id, user_id, step, reason); Reply (parent_id, body, attachments); Moment note (title_id, user_id, at_seconds, text).

**Technical architecture (10.1).** Browser talks to Supabase directly (RLS decides reads) and to Vercel server routes for anything needing a secret (TMDB). Posters and cast photos load straight from TMDB's image CDN and are never copied.

**Release plan (12).** MVP, then v2, then Later, with two proposed gates: move on only when the loop holds up with real use, not on a date.
