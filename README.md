# f2n-pages

Standalone pages published at pages.f2n.co.

Each page is one self-contained HTML file in the repo root. `name.html` is served at `pages.f2n.co/name`. Pushing to `main` deploys through Vercel.

## Navigation between pages, and the Projects page

The site is served at `projects.f2n.co`. The older `pages.f2n.co` address redirects there, path kept (`vercel.json`).

Every public page ends with one line, `<script src="/pages-nav.js" defer></script>`, which adds a bar at the top and a list at the foot linking to the other pages and back to the full list.

`index.html` is the Projects page that the f2n.co menu points to. It has the f2n.co site look (masthead, list of name and description) and holds one merged list: the first three projects kept on f2n.co (`TOP` in `_build/nav.py`), then the pages in this repo, then the other f2n.co projects. The f2n.co part is edited at `f2n.co/addproject`. The page carries a copy of it from build time (`_build/f2n-projects.json`) and swaps in the live list from `f2n.co/api/projects` when it loads, so an edit there shows up without a rebuild.

Both files are built from `_build/pages.json` (slug, title, one-line blurb for the bar, longer description for the Projects page):

    python3 -I _build/nav.py

To add a page: put `name.html` in the root, add it to `_build/pages.json`, and run the command. It rewrites `pages-nav.js` and `index.html` and adds the line to any listed page that lacks it. A page left out of `pages.json` is never linked and gets no bar; `ai-architects-ahmm.html`, which is password protected, is left out on purpose.

The Projects page's styles are in `_build/f2n-site.css`, copied from `style.css` in the f2n.co site repo (`divadwg/f2nWebsite`). If the site's look changes, copy the same blocks again.

## Event family trees

`event-family-trees.html` draws the causes and effects of an event as a family tree: three main causes above the event, each with two deeper causes, and three main effects below, each with two later effects. The 25 trees are in the `STARTERS` list in the page's script, and a box whose entry has `ref` links to another tree; there is no build script in this repo. The page also holds a "Grow a new tree" box that asks Claude for a tree on any event. It only appears when the page is opened as an artifact inside Claude, where the viewer's own Claude account answers. On this site there is no Claude login, so the page shows an "Open in Claude" link to that artifact in its place. The artifact has to be shared publicly for the link to work for visitors.

## AI diffusion race

`ai-diffusion-race.html` is an animated dot race of how fast AI's output reaches eight sectors of the real economy. The stage lengths, pass rates and sources are in the `SECTORS` list in the page's script; there is no build script in this repo.

## Crypto Break Canary Watch

`crypto-break-canary-watch.html` is rebuilt each morning from the Crypto Break Canary Watch dashboard by `_build/canary.py`:

    python3 _build/canary.py signals.json events.json dashboard-index.html crypto-break-canary-watch.html

`_build` is not deployed.

## Knock-on Ledger

`ai-discovery-ledger.html` is rebuilt each Monday by `_build/chains.py`. `_build/chains.json` is the record of chains and links; `_build/weekly-log.json` holds each week's changes:

    python3 -I _build/chains.py _build/chains.json _build/weekly-log.json ai-discovery-ledger.html

## Latent space explorer

`latent-space-explorer.html` loads one data file, `latent-space-explorer-data/explorer.json`: 107 Wikipedia passages with the Gemma 3 features active for each, the passages' similarity by shared features, and the translated read-outs. The page and the data are built in a Claude session from a Wikipedia dump and Neuronpedia; there is no build script in this repo.

## Head voice

`head-voice.html` lets you tune a recording of your voice until it sounds the way you hear yourself. It records one sentence in the page, then offers fourteen dials to set by ear in three groups (how deep: pitch, size, chest, depth; tone: nose, nose position, warmth, edge; how you say it: clarity, s sound, diction, steady, pace, lively), with an optional "one or two?" listening test that narrows the dials for you. The result saves as MP3 and as a small JSON setting, and other audio can be run through it. All sound processing runs in the browser and no audio is uploaded. The MP3 encoder (lamejs 1.2.1, LGPL) is inlined in the file; there is no build script in this repo.

People can choose to add their setting to a shared record, which the page uses to offer a typical starting point for similar voices. `api/head-voice.js` is the server side: `POST /api/head-voice` saves, replaces or removes one anonymous record (dial values, optional sex, age band, listening device and a closeness rating, and eight numbers measured from the recording), and `GET /api/head-voice` returns the median setting for each group with at least three people. Records live in the private Vercel Blob store `head-voice-settings`, one file per browser under `head-voice/records/`. `package.json` exists only to install `@vercel/blob` for that function.

## Athens Deal Scanner

`athens-deal-scanner.html` scores unrenovated flats in south Athens: price plus buying fees plus renovation, against what a renovated flat sells for per square metre in the same neighbourhood. It has a dashboard with filters, a box that reads a pasted Greek listing (price, size, floor, year, neighbourhood, seller type, warning signs such as bare ownership or unpermitted work), editable benchmarks, and a one-click WhatsApp brief per flat. The flats it shows are real agency listings from `athens-deal-scanner-data/listings.json`; the invented ones in `core.js` are only used by the tests. Benchmarks a visitor changes and flats they add are kept in that browser only.

The reading and the sums live in `athens-deal-scanner-data/core.js`, which the page loads and the feed script shares. `athens-deal-scanner-data/ingest.mjs` reads saved listings, keeps the flats that pass the filter and writes `feed.json`, which the page shows alongside the rest. It also holds a crawler for the eauction.gr auction list, which stops at the first step because that site's robots.txt disallows every page (checked 30 Dec 2026). `SETUP.md` in that folder has the steps and says what is proven and what is not. Tests:

    node athens-deal-scanner-data/test.mjs

`inbox/` (apart from the invented examples), `store.json` and `test.mjs` are not deployed, and raw files in `inbox/` are ignored by git because they can hold names and phone numbers.
