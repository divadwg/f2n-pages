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

`latent-space-explorer.html` loads its four data files from `latent-space-explorer-data/` (articles and close pairs, gaps, research gaps, model read-outs). The page and the data are built in a Claude session from a Wikipedia dump, OpenAlex and Neuronpedia; there is no build script in this repo.
