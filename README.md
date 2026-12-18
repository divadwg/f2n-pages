# f2n-pages

Standalone pages published at pages.f2n.co.

Each page is one self-contained HTML file in the repo root. `name.html` is served at `pages.f2n.co/name`. Pushing to `main` deploys through Vercel.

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

`head-voice.html` is a listening test that finds the tone setting which makes a recording of your voice sound the way you hear yourself. It records one sentence in the page, runs 15 "one or two?" rounds, and saves the result as MP3 and as a small JSON setting. Everything runs in the browser and nothing is uploaded. The MP3 encoder (lamejs 1.2.1, LGPL) is inlined in the file; there is no build script in this repo.
