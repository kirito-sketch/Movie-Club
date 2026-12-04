# Visual direction

**Revised 4 Dec 2026.** The owner rejected the first look (near-black, DM Sans, minimal) and chose new references: a lime magazine cover with black marker hand-lettering and a red handwritten note with an arrow; the Big Issue blueprint cover with chalk notes, circles and arrows; The Guardian Long Read in flat yellow and teal with a fine serif; and the picture-book spreads of howtotalktowhitekidsaboutracism.com (pink and tomato pages, grain, rounded pages on a black table). This section replaces the type and colour rules further down; the imagery, motion and tier rules still apply.

## The look in one line

Bold, flat-coloured pages with print grain and big rounded corners, lying on a dark grainy table. Titles are hand-lettered in marker; notes in the margin are handwritten in red (chalk on dark pages) with quick arrows, circles and scribbled underlines; reading text is a book serif.

## Type (revised)

| Role | Face | Where |
|---|---|---|
| Titles | **Permanent Marker**, uppercase | Page titles, film titles, group names, section heads, nav |
| Notes | **Caveat** (600) | Pitches, "Recommended by", margin notes, empty states, counts |
| Labels | **Archivo Black**, small uppercase with tracking | Field labels, small tags ("NEW EVERY WEEK" style) |
| Interface | **Bricolage Grotesque** | Buttons, names, lists, forms, meta lines, all interface text |
| Long reading | **Newsreader** | Film overviews, reviews, takes, the welcome line |
| One house cover style | Grenze Gotisch | "Blackletter" title style on covers only |

## Colour (revised)

- Table: `#141111` with grain and faint diagonal brush marks.
- Pages: lime `#d8e45a` (Home, Welcome), sun `#f4dc3b` (Wishlist), teal `#2f9ba6` (History), blush `#eec5b8` (Members, invite), cream `#f3ead8` (sheets, the right page of a book, forms), blueprint `#1f5fc4` (kept for later dark pages, with chalk text).
- The film book's left page takes the film's spine colour as a light, bold tint (`pageTint`, lightness 72%) so ink text passes AA.
- Ink `#1b1514` on pages; marker red `#e0262b` for notes (ink on teal, where red fails contrast); chalk `#fbf6ea` on the table and dark pages.
- Colour tokens switch inside `.paper`, so a component reads correctly on the table or on a page.

## Buttons

One sticker style (`.btn` in `app/globals.css`): solid fill, 2.5 px ink border, 14 px corners, a hard 4 px offset shadow that the button presses into. Ink with a red shadow for the main action, paper for other actions, marker red for destructive ones, ink with a tick for a pressed toggle (Me too). Quiet actions are bold underlined links (`.link`).

## Hand-drawn pieces

`components/ui/hand.tsx`: `Arrow`, `Circled`, `Scribble`, `Note`, `Sparkle`. All decorative and hidden from screen readers; the text beside them says the same thing.

---

# First direction (superseded where the revision above says so)


Built on PRD section 14 ("every film is a book") and four references the owner picked on 4 Dec 2026. What each reference gives us:

| Reference | What we take | What we leave |
|---|---|---|
| howtotalktowhitekidsaboutracism.com | The book as a physical object alone on a near-black, grainy surface, lit from above. A small, quiet typographic frame (centred heading, tiny footer links). Book-like serif (Canela) in modest sizes, italics for asides. The book opens with a page turn. | WebGL. We do the same with CSS 3D transforms (brief rule). |
| film-grab.com | Film stills as the whole interface: a masonry grid of uncropped frames, small rounded corners, no text over the image until hover. Condensed caps labels for navigation. | The light background and ad clutter. |
| theartofendcards.com | Pure black page, a grid of muted, looping, autoplaying clips that start without a click (`autoplay muted loop playsinline`), slight zoom and a dark "View" veil on hover. DM Sans for all UI text, small caps-style category rows, outlined pill filters. One loud accent colour (theirs is yellow). | Their logo, which is custom lettering, not a font. |
| frameset.app | (Could not be loaded from the build environment: it sits behind a bot check.) Known for: a dark, search-first library of film stills with filters by colour, shot type and lighting. We take the search-first layout for Add a title and the colour filter idea for the Wishlist later. | |

## Type

| Role | Face | Where |
|---|---|---|
| UI | **DM Sans** (Google Fonts, variable), as on the end cards site | Navigation, buttons, labels, forms, Wishlist, search |
| Reading | **Newsreader** (Google Fonts, variable, optical sizes): the closest free match to Canela's quiet book feel | Reviews, takes, replies, pitches, the invite letter, italics for asides ("Proud dads of kids of color" style) |
| Display | **Grenze Gotisch** (Google Fonts): condensed, cut-edged blackletter, close in spirit to the end cards title lettering. Used only at big sizes. | Group name on the invite page, reveal numbers, week numbers on the shelf, the house title style when TMDB has no logo |

Labels use DM Sans in small caps-like uppercase with wide tracking (end cards category rows, Filmgrab nav).

## Colour

- Surface: near-black `#0b0b0c` with a fixed light film grain (SVG noise at 4 to 6% opacity). Text `#f2f2f2`, secondary `#9a9a9a`.
- No grain behind long text (Discussion, rate sheet): grain lives on the table surface only.
- Accent per film: the poster's main colour, raised to pass WCAG AA on black. App chrome stays neutral.
- App accent (when no film is in focus): one warm highlight, proposed amber `#f5c518`-like yellow in the end cards spirit. Used only for the primary action on a screen.

## Imagery and motion

- Stills first: backdrops and posters carry the colour; frames are never cropped to odd ratios; 6 px corners like Filmgrab.
- Wishlist and History grids: Filmgrab masonry of posters; hover lifts with a slight zoom (1.05) and a dark veil with the action (end cards).
- **Trailer autoplay** (end cards behaviour, adapted): on the film book's left page and on Home's "this week" book, the official YouTube trailer starts muted and looped behind the backdrop once the page has loaded and is idle. Rules:
  - The backdrop image shows first; the trailer fades in only when it is ready, so nothing jumps.
  - Only one trailer plays on a screen, never in grids (each YouTube player is about 1 MB of script; grids of them would break the 2.5 s first-load target).
  - Off when the user prefers reduced motion, when the browser reports Data Saver, and on mobile data by default (a setting turns it on).
  - A clear sound toggle and "Play trailer" button open the full overlay with sound.
  - The video is never covered in a way that hides YouTube's own player branding; the gradient sits beside it, not over the controls.
- Page turns, cover opening and the reveal use CSS 3D transforms; reduced motion turns them into fades.

## Tiers (unchanged from PRD 14)

Showpiece: invite page (the book on the grainy table, HTWKR style) and reveal. Signature: this week's book on Home with the autoplay trailer, shortlist flip, add-a-title preview, the shelf. Calm: members, codes, settings. Invisible: Discussion, Wishlist browsing, rate sheet, search.
