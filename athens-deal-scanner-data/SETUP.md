# Athens Deal Scanner: feed setup

The idea: a script reads listings, runs each one through the same reader the page uses, keeps
the flats that are cheap enough, and writes them to `feed.json`. The page loads that file.

Everything lives in `athens-deal-scanner-data/`. Needs Node 18 or later. Nothing to install.

| File | What it is |
| --- | --- |
| `core.js` | The reader for Greek listings and the deal sums. The page and the script both load it, so they always agree. |
| `ingest.mjs` | The feed script. |
| `sources.json` | Settings: the filter, the watched neighbourhoods, the auction site's addresses, the crawl speed. |
| `schema.json` | The shape of `feed.json`, as a JSON Schema. |
| `listings.json` | Real flats someone looked up and typed in as facts with a link. Merge with `node athens-deal-scanner-data/ingest.mjs records`. |
| `feed.json` | What the page loads. Empty until the script runs. |
| `store.json` | Every listing the script has read, so a flat is fetched once and its first-seen date is kept. Created on the first run. Not published on the site. |
| `inbox/` | Where you drop saved listings. |
| `github-workflow.yml` | A daily schedule, switched off until you copy it into `.github/workflows/`. |
| `test.mjs` | About 150 checks. |

## Steps

1. Check it works: `node athens-deal-scanner-data/test.mjs`
2. Try the inbox route with the two invented examples: `node athens-deal-scanner-data/ingest.mjs inbox`
3. Put your contact address in `userAgent` in `sources.json`, so the auction site can see who is asking.
4. Ask the auction site what it allows: `node athens-deal-scanner-data/ingest.mjs probe`. On 30 December 2026 it said no (see below).
5. Only if the probe says yes and finds auction links: `node athens-deal-scanner-data/ingest.mjs eauction`
6. Publish: commit `feed.json` and `store.json`, push. Vercel redeploys.
7. Schedule, only once step 4 says yes: `mkdir -p .github/workflows && cp athens-deal-scanner-data/github-workflow.yml .github/workflows/deal-scanner.yml`, commit, push.

## What is proven and what is not

Proven by the tests: the reader on about 40 listings and edge cases, the sums on a case worked
by hand, and the crawler end to end against a small stand-in site that runs on your machine
(robots check, paging, following links, the filter, the files it writes).

Not proven: the crawler against the real eauction.gr, and it cannot be for now. On 30 December
2026 the site's `robots.txt` read:

    User-agent: *
    Disallow: /

That asks every automated visitor to stay out of every page. The script reads `robots.txt` at
the start of each run and stops when the answer is no; there is no switch to override that. So:

- **Auctions go through the inbox.** Open the notice in a browser, save the page (or copy its
  text) into `inbox/eauction/`, run `ingest.mjs inbox`.
- **To read the site automatically you need permission.** The platform is run by the notaries'
  association; ask whether they allow it or offer the data another way.
- **If the answer ever changes,** `probe` will say so. `listPath` and `detailLinkPattern` in
  `sources.json` are from my memory of the site and have never been checked against a real
  page, so read the probe's list of link shapes before the first crawl. The script reads each
  auction page as plain text and looks for Greek wording (size, floor, starting bid, auction
  date), so it does not depend on the page's layout. If the results are filled in by JavaScript
  after the page loads, it will see an empty page.

## The filter

A flat is kept when all of these hold:

- it reads as a flat (not a shop, plot or storage room);
- it is in one of the watched neighbourhoods (`areas`);
- it has a price and a size;
- for an auction, the auction day has not passed;
- it asks `maxAskEurSqm` (2,300) or less per sqm, **or** its price per sqm is `minBelowCompPct`
  (25) percent or more below the renovated benchmark for its neighbourhood.

The script uses the starting benchmarks in `core.js` unless `benchmarks` in `sources.json`
overrides them. Benchmarks edited on the page are saved in that browser only: they change how
the page scores flats, and they do not change what the script keeps.

## Looked-up listings

`listings.json` is the quickest way to get real flats on the page. Each record is a set of facts
(price, size, floor, year, condition, a link, a note in our own words) and none of the listing's
text. `ingest.mjs records` merges the file into the store and rebuilds `feed.json`. The first
seven were found by Claude on 30 December 2026 by searching the web and opening agency pages
one at a time. That works for agency sites that allow it. It does not work for xe.gr,
spitogatos or eauction.gr, which refuse automated reading, and those are where private sellers
and auctions are.

Each record has a `checked` date. A record not checked for 120 days drops out of the feed, so
stale flats do not linger. To refresh, open the link, correct the price, and set `checked`.

## xe.gr and Facebook

There is no crawler for either. Classified sites block automated reading and their terms
usually forbid it; Facebook does the same and more. What works:

- **xe.gr:** save a search for each neighbourhood with the private-seller filter on and alerts
  switched on. When an alert arrives, save the ad page (or copy its text) into
  `inbox/classifieds/` and run `ingest.mjs inbox`. For a single ad the paste box on the page is
  quicker.
- **Facebook groups and Marketplace:** the paste box, or a `.txt` file in `inbox/facebook/`.

## Privacy

`feed.json` is published on a public page. Before writing it, the script removes phone numbers,
email addresses and the debtor and creditor names on auction notices from the stored text.
The raw files in `inbox/` are ignored by git (apart from the invented examples), so they stay
on your machine. Flats added through the paste box are saved in that browser only.

If the list of live flats should not be public, the page needs a password, as the AHMM proposal
page on this site has.
