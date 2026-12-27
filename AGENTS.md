<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->
 
- Challenges use bundled public definitions and owner-only Cloud definitions resolved as the signed-in user on every list, detail and mutation path; private save-specific content must never enter client bundles. Progress/evidence remain user-scoped, with database guards preventing private challenge access by other accounts.
- Challenge AI extracts observations through strict function tools; deterministic scoring and confidence gates remain in shared pure functions so evidence never awards points by model judgment.
- Screenshot-verification reservations use a row lock in the database to enforce per-goal upload limits across concurrent requests; evidence writes are privileged only after an authenticated reservation.
- Squad photos are read in the background: the database queues each uploaded photo and calls the `/api/public/import-worker` route with a one-time token per photo (pg_net, two per career at a time, next one on completion), because a request from the phone is cancelled when the phone locks. The route's address is chosen in the `screenshot_import_worker_url` database function; update it there if the project's stable addresses change.
- Challenge game state (drawn cards, spent tokens, story steps, season summaries) lives in `challenge_progress.extras` and changes only through the `change_challenge_extras` database function, which validates against the owner's definition under a row lock so a card is never redrawn or repeated; secret badges and undrawn cards are stripped on the server (`publicChallenge`) before a definition reaches the browser.
- Stored photos are deleted through the storage API, never by SQL: as the user on save, career delete and account delete (`photo-storage.server.ts`), and by the daily scheduled `/api/public/jobs/delete-old-photos` route for the rest; the retention rule lives in `photo-retention.ts` and the start of automatic deletion in the `photo_retention_settings` table, so the clean-up never touches photos uploaded before it.
- Club badges are display only: the approved catalogue and all resolving live in `club-identity.ts`, an owner's edits in `careers.badge`, and own images in the private `club-badges` bucket under `<user>/<career>/`; `own_photo_paths` lists that bucket too, so career and account deletion remove the images through the storage API like every other photo.
- Careers are created only through the `create_career_with_squad` database function, which inserts the career, its first season and its own copies of the starting-squad rows in one step, so a career is never half-created and never shares player rows with another; the rows come from `starting-squad.ts`.
- A league is identified by its name plus `fc_players.league_country` (several countries share a league name); club and league lists come from the `fc_club_list` and `fc_leagues` database functions, and a starting squad enters a career only through `add_starting_squad`, which refuses a career that already has players, so a squad is never loaded twice.
