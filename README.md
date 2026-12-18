# f2n-pages

Standalone pages published at pages.f2n.co.

Each page is one self-contained HTML file in the repo root. `name.html` is served at `pages.f2n.co/name`. Pushing to `main` deploys through Vercel.

## Navigation between pages

Every public page ends with one line, `<script src="/pages-nav.js" defer></script>`, which adds a bar at the top and a list at the foot linking to the other pages. `index.html`, served at `pages.f2n.co/`, lists them all. Both are built from `_build/pages.json` (slug, title and one-line blurb for each page):

    python3 -I _build/nav.py

To add a page: put `name.html` in the root, add it to `_build/pages.json`, and run the command. It rewrites `pages-nav.js` and `index.html` and adds the line to any listed page that lacks it. A page left out of `pages.json` is never linked and gets no bar; `ai-architects-ahmm.html`, which is password protected, is left out on purpose.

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

`head-voice.html` lets you tune a recording of your voice until it sounds the way you hear yourself. It records one sentence in the page, then offers eleven dials to set by ear in four groups (how deep: pitch, size, chest, depth; tone: nose, warmth, edge; how you say it: diction, pace, lively; the recording: room), with an optional "one or two?" listening test that narrows the dials for you. The result saves as MP3 and as a small JSON setting, and other audio can be run through it. All sound processing runs in the browser and no audio is uploaded. The MP3 encoder (lamejs 1.2.1, LGPL) is inlined in the file; there is no build script in this repo.

People can choose to add their setting to a shared record, which the page uses to offer a typical starting point for similar voices. `api/head-voice.js` is the server side: `POST /api/head-voice` saves, replaces or removes one anonymous record (dial values, optional sex, age band, listening device and a closeness rating, and eight numbers measured from the recording), and `GET /api/head-voice` returns the median setting for each group with at least three people. Records live in the private Vercel Blob store `head-voice-settings`, one file per browser under `head-voice/records/`. `package.json` exists only to install `@vercel/blob` for that function.
