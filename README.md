# f2n-pages

Standalone pages published at pages.f2n.co.

Each page is one self-contained HTML file in the repo root. `name.html` is served at `pages.f2n.co/name`. Pushing to `main` deploys through Vercel.

## Crypto Break Canary Watch

`crypto-break-canary-watch.html` is rebuilt each morning from the Crypto Break Canary Watch dashboard by `_build/canary.py`:

    python3 _build/canary.py signals.json events.json dashboard-index.html crypto-break-canary-watch.html

`_build` is not deployed.

## AI Discovery Ledger

`ai-discovery-ledger.html` is rebuilt each Monday by `_build/ledger.py` from two data files kept beside it, which mirror the AI Discovery Ledger sheet:

    python3 -I _build/ledger.py _build/ledger.json _build/weekly-log.json ai-discovery-ledger.html
