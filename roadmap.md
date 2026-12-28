# Roadmap

- [x] Challenges: extensible catalogue and Manquepierda detail page
- [x] Challenges: private progress, penalties, reset and verification history
- [x] Challenges: screenshot evidence and AI extraction, limits and rule checks
- [x] Challenges: rule tests and signed-in desktop/mobile verification

- [x] FC IQ – interaktiv Tactic Builder & Visualizer på egen side (/fc-iq): 2D-bane, holdtaktik, spillerrolle, eksport/import af taktikkode
- [ ] Bedre Taktik-side (godkendt plan, `.lovable/plan/bedre-taktik-side-2026-09-02.md`)
  - [ ] Pænere bane + større spillerkort
  - [ ] Drag & drop + bænke-panel
  - [ ] Hold-overblik (linje-OVR, balance)
  - [ ] AI-vejledning til taktik
  - [x] Flere gemte taktikker pr. karriere
- [x] Overview: "Wishlist" card under Alerts (targets, spend vs. budget, link to Transfers)
- [x] SEO: complete route-specific metadata defaults and sharing previews
- [x] SEO: add a router-derived sitemap and reference it from robots.txt
- [x] SEO: verify all public inclusions, private exclusions and record completed fixes
- [x] Sikkerhed: gennemgå challenge-funktionernes adgang og ejerskab
- [x] Sikkerhed: gennemgå oprettelse af nye brugerprofiler
- [x] Sikkerhed: gennemgå screenshot-lagerets adgangsregler og verificér rettelser
- [ ] Search Console: publish the homepage verification tag
- [ ] Search Console: verify the published property and submit its sitemap

## Requested consistency fixes
- [x] Correct lineup selection/captions and add regression tests without changing saved data.
- [x] Unify squad needs, truthful depth alerts and displayed potential across pages.
- [x] Polish challenge English, navigation, budget/contract cards and My careers styling.
- [x] Verify desktop/mobile and saved/unsaved lineups; report each cause and fix.

## Minimal premium redesign
- [x] Redesign Overview only; keep removed sections accessible in Transfers and Squad.
- [x] Compare before/after on iPhone and desktop; check navigation and accessibility.
- [x] Overview approved as the design reference; "below club level" wording, league dot removed.
- [x] Stage two: Squad, Tactics, Transfers, header, bottom navigation, dialogs, menus and notifications (waiting for user approval).
- [x] Stage three: Import, Academy, Challenges, My careers, player page, login and landing page, iPhone first (approved).
- [x] Five-item phone navigation with Import as a button on Squad; "Sign in" and "Get started" on the landing page; Avg. OVR without loaned-out players; latest import date in Snapshots.

## Tactics touch and loading fixes
- [x] Keep tap-to-choose hint on touch and drag hint on desktop.
- [x] Prevent late tactic loads from replacing suggestions or unsaved edits; test a slow connection.

## Import fixes (10 TV photos, 39 players)
- [x] Find why two photos were never read; announce unread photos with "Try again" and block Save.
- [x] Merge Status and Finance per player; warn when OVR is missing; accept TV photos; Danish positions.
- [x] "Sold or still here?" for players not in the photos; "On loan" shown and excluded from lineup and needs.
- [x] Verify the second import, iPhone layout and clean up the temporary career.

## Import that survives a locked phone
- [x] Upload first, read on the server in the background; resume or "Try again" for interrupted uploads.
- [x] "Processing" for more than 10 minutes becomes Failed with "Try again".
- [x] "Choose from photos" on touch; unknown POT as "–"; empty positions on Tactics; €1.07bn and €2.4m/wk; contract sorting.
- [x] Verify in temporary careers on desktop and iPhone, then delete them and their stored photos.
- [x] Broken names: full count 2,310 (the first scan missed other scripts); repaired shared FC names only, including Gayà and Kostić.
- [x] Explain 14 unmatched players by reason; preserve exact surname candidates ahead of the loose-search cap.
- [x] Verified automatic database-to-reader delivery with the browser closed on the published app; the user confirmed 39 correct players on a real iPhone.

## Final pre-publish changes
- [x] Compact tappable Import review, missing/uncertain first with a count; test phone and desktop in a temporary career.
- [x] Restyle Privacy and Terms without changing text; report photo/AI/storage/retention gaps and suggest wording for approval.
- [x] Check landing-page promises and remove overclaims; do not publish.

## Photo privacy
- [x] Delete originals on save; delete other photos after 7 days (daily clean-up, runs once published).
- [x] Delete photos with a career and everything with an account; "Delete account" in the Account menu.
- [x] Remove metadata before upload; two-account access test passed.
- [x] Challenge screenshots: deleted once read with a result, otherwise after 7 days; two-account test repeated.
- [ ] Old photos (126 squad photos after the owner deleted a career, 1 challenge photo): delete only after the user approves.
- [ ] Privacy page: draft written; publish only after the user approves the text and settles the unverified points.

## Saved values and challenge fixes
- [x] Saved values first across Player, Squad, Overview and Sell; Transfers already uses database values for external candidates; regression tests.
- [x] Season-relative ranks without changing points/progress; regression tests.
- [x] Current-season accordion, tap-to-open upload help, amount and linked-career labels; phone/desktop checks passed without saving data.

## Private Manchester United challenge
- [x] Add owner-only definitions and access protection on every challenge path.
- [x] Add the replacement 64-point CLASS OF 26 and link it without changing squad data.
- [x] Live season squad suggestions, confirmation, wildcard and badges.
- [x] Test rules, private access, iPhone first and desktop.
- [x] Starting budget: €80m.
- [x] Starting European competition: UEFA Champions League.

## Replacement CLASS OF 26
- [x] Replace the private definition with four seasons and 50 points; retain the career link.
- [x] Omit budget, show the five-match start and verify percentage ranks.
- [x] Check iPhone first and desktop; keep squad and lineups unchanged.

## Latest CLASS OF 26 brief
- [x] Verify the supplied four seasons total 100 points (25 each) and confirm there is one existing private challenge.
- [x] Step 1: replaced the same private challenge (49 goals, 4 × 25 = 100 p), phases, "Next up", house rules, penalties, ranks; average-age live goal.
- [x] App fixes: squad needs follow the saved lineup position (each player once); new Challenges tagline.
- [x] Step 2: event cards, tokens, player stories, secret badges, season summary and celebrations; tested with a temporary account at iPhone width.
- [x] Needs follow the saved formation (filled slot = saved player, empty slot = best available registered player); goal text aligned with checkbox and points.
- [x] Owner approved step 2, badge definitions and weaker-slot rating.
- [x] Spend 2 tokens to automatically remove exactly one penalty; confirm cost, benefit and irreversibility; explicit Reset deletion warning; 241 tests passed and temporary-account browser checks at iPhone/desktop widths; test data removed.

## Club identity
- [x] Prepare the complete identity proposal: 96 FC 26 top-five league clubs, 3 additional existing clubs and 2 unresolved career labels; no career changes.
- [x] Owner approved the club identity list (26 Dec 2026).
- [x] Automatic badges and short names, 20 original shared icons, My careers "…" menu with Edit/Delete and private image overrides with clean-up.
- [x] Temporary-career tests at iPhone width and desktop: long name, club without a symbol, image over 2 MB, two-account privacy, replace/remove/reset, career and account deletion; not published.

## Starting squad for every new career
- [x] New career: choose club → "Just starting" → full squad loaded → Overview; photos optional; save name; never overwrites an existing career.
- [x] New accounts open "New career" directly; tested with a new account and a same-club second career.
- [x] "Already playing" confirmed as the second choice.
- [x] Step 2: leagues separated by country (shown in club search and the Transfers league filter), "Squad may be incomplete" rule, starting-squad note, and the two empty-squad buttons on Overview, Squad and Tactics; tested with temporary accounts, test data removed; not published.
- [x] Loans: no loan data is added (owner's decision); the note says so, and "Add player" on Squad copies a database player into the career with an optional On loan mark.
- [x] 21 broken club names repaired (563 players, backup kept, IDs unchanged); search works with and without special characters; player names had none broken.
- [x] Career count 13 → 12 explained: one career was deleted through the live app's own Delete on 26 Dec 2026 22:57 UTC, not by testing.

## Safer career deletion
- [x] Divider and red "Delete" in the "…" menu; confirmation with name, players, photos and linked challenge; "Delete career" with Cancel as default.
- [x] "Recently deleted" for 7 days with "Restore" and "Delete now"; automatic permanent deletion by the daily clean-up; hidden everywhere else.
- [x] Tested on a temporary account (delete, restore, delete now, automatic deletion, account deletion); test data removed; not published.
- [x] Privacy text for the 7-day period approved and added.

## Readings and photos without a career
- [x] Readings of unsaved, skipped and failed imports are erased with their photos under the 7-day limit; the 26 existing ones go on 4 Jan 2027; an expired open import says so.
- [x] The 80 squad photos of careers that no longer exist deleted; the daily clean-up removes any such file from now on.
- [x] Tested on a temporary account; test data removed; not published.

## Exact app logo replacement
- [x] Replace header, landing and sign-in logo with supplied SVGs; subtitle only on landing and sign-in.
- [x] Replace favicon, home-screen/app icons, manifest and share image; remove old icon files.
- [x] Email branding: no sending domain is configured; owner confirmed default emails stay unchanged.
- [x] Verified exact SVG paths, 28px header, no overflow at 375/390px and desktop; 180/192/512 opaque icons, manifest, favicon and share image; screenshots provided; not published.

## Clean sign-in screens
- [x] Start screen with centred exact logo, two bottom buttons and legal links.
- [x] Clean email sign-in/sign-up, field errors, show password, preserved email, Back.
- [x] Shared safe-area top plus 16px; scrollable form follows visual viewport; simulated inset and reduced-height checks passed.
- [x] Tested 375/390px layout, Back, validation, retained email, mocked sign-in/signup/confirmation and Google handoff; real Google authorization, email delivery and physical iPhone keyboard not tested; screenshots provided; not published.
- [x] Owner confirmed layout-only: keep the existing password-reset coming-soon message; no reset implementation.

## One page background colour
- [x] Cause: blue-tinted `--background` in styles.css on html/body; now one shared `--app-bg` (#0a0a0a) for html, body, page shells, theme-color (plain, light, dark) and manifest; color-scheme dark.
- [x] Checked all eight pages at iPhone width with a temporary account (removed); real Safari pull-down and home-screen app not testable here; not published.
