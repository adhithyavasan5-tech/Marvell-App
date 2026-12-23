# MARVELVERSE (foundation)
1. Create a Supabase project. In its SQL editor run supabase/migrations/0001_core.sql, then supabase/seed/seed.sql (sample data).
2. cd apps/web; copy .env.example to .env and fill both values (anon/publishable key only).
3. npm install && npm run dev
Admin: insert your auth user id into `admins` from the SQL editor.

Not built yet: detail pages, Movie Journey, comparisons, Gemini and embeddings, chat history, uploads, TMDB, admin UI, community, quizzes, planner, timeline, relationships, glossary, automated tests.

## Artwork and movie pages
1. Run supabase/migrations/0002_artwork.sql, then supabase/seed/more.sql.
2. In apps/web create .env.import with SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, TMDB_TOKEN (TMDB "API Read Access Token"). Never commit it.
3. node --env-file=.env.import scripts/import-tmdb.mjs
Movie detail pages are now built. Add the official TMDB logo to the credit before public release.

## Character pages
Run migrations/0003_characters.sql, then seed/characters.sql once. After the TMDB import, run seed/link-actors.sql.
Cutouts: upload transparent PNGs you have the right to use to the `cutouts` bucket and put each public URL in character_appearances.cutout_url.

## Battle arena
Run migrations/0004_compare.sql and seed/teams.sql. Then: supabase secrets set GEMINI_API_KEY=... SITE_ORIGIN=https://your-site (GEMINI_MODEL optional) and supabase functions deploy compare.

## About pages
Run migrations/0005_about.sql and seed/stories.sql. Gallery shows images from character_images (admin-added, public URLs) or, if none, backdrops of the movies the character appears in.

## Home images
Run migrations/0006_featured.sql. Home shows rows of `featured_images` (admin-added, public URLs) or, if empty, movie backdrops from TMDB. Movie collections now live on the Movies page.

## AI assistant
Run migrations/0007_assistant.sql. Then: supabase secrets set GEMINI_API_KEY=... (GEMINI_MODEL optional) and supabase functions deploy marvel-answer-engine.
Flow: direct database lookup, then knowledge search plus character profiles, then Gemini (20 per user per hour) using only the retrieved records, then database-only fallback. Not yet built: caching, embeddings/semantic search, file uploads.

## TMDB character and TV data
Run migrations/0008_character_tv.sql after migrations 0001–0007. It adds TV series, role-to-actor cast links, TV appearances, role categories, and support for an actor playing more than one named character in a movie.

With `.env.import` configured as above, import the catalogue and its cast credits:

```sh
cd apps/web
node --env-file=.env.import scripts/import-marvel-all.mjs
npm run import:characters
```

The character importer reads TMDB cast and aggregate TV credits for media in `movies` and `tv_series`. It upserts character versions by character and universe, actors by TMDB person ID, and appearances by media ID, so it can be rerun safely. It records TMDB character, actor, image and credit data; biography, powers, strengths, weaknesses, relationships and unclassified role types remain empty until reliable data is added. The UI searches character and actor names, filters universe, role and media, sorts by name or appearance count, and shows linked movie and TV credits.
