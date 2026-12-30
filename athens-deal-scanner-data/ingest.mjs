#!/usr/bin/env node
// Athens Deal Scanner: the feed script.
//
// The idea in one line: read listings, run each through the same reader the web page uses
// (core.js), keep the flats that are cheap enough, and write them to feed.json, which the page loads.
//
//   node ingest.mjs records    merge listings.json: real flats entered as facts with a link, no copied text
//   node ingest.mjs inbox      read the files saved in inbox/ (auction notices, ads, posts)
//   node ingest.mjs probe      ask eauction.gr what it allows and show what one results page contains
//   node ingest.mjs eauction   crawl the eauction.gr results, slowly, and read each property auction
//
// Options:  --out DIR     where store.json and feed.json are written (default: this folder)
//           --inbox DIR   where saved files are read from (default: ./inbox)
//           --base URL    use another address for the auction site (the tests use a local stand-in)
//           --delay N     seconds to wait between requests (default: from sources.json)
//
// No packages to install. Needs Node 18 or later.
//
// Where this stands: on 30 December 2026 eauction.gr's robots.txt was "User-agent: * / Disallow: /",
// which asks every automated visitor to stay out. This script reads that file first and stops when
// the answer is no, so "eauction" has only ever run against the stand-in site in the tests. The two
// address patterns in sources.json (listPath, detailLinkPattern) are from memory and unchecked.

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const C = createRequire(import.meta.url)("./core.js");
const cfg = JSON.parse(fs.readFileSync(path.join(HERE, "sources.json"), "utf8"));

const args = process.argv.slice(2);
const command = args[0] || "help";
function flag(name, fallback) {
  const i = args.indexOf("--" + name);
  return i >= 0 && args[i + 1] !== undefined ? args[i + 1] : fallback;
}
const OUT = path.resolve(flag("out", HERE));
const INBOX = path.resolve(flag("inbox", path.join(HERE, "inbox")));
const BASE = String(flag("base", cfg.eauction.base)).replace(/\/+$/, "");
const DELAY = Number(flag("delay", cfg.eauction.delaySeconds));
const UA = cfg.userAgent;
const TODAY = new Date().toISOString().slice(0, 10);

// The benchmarks the filter uses: the starting ones in core.js, unless sources.json overrides them.
const settings = JSON.parse(JSON.stringify(C.DEFAULT_SETTINGS));
for (const [id, eurSqm] of Object.entries(cfg.benchmarks || {})) {
  const b = settings.benchmarks.find((x) => x.id === id);
  if (b) b.eurSqm = eurSqm;
  else settings.benchmarks.push({ id, name: id, el: "", eurSqm });
}

// ---------- text ----------

const ENTITIES = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", euro: "€", laquo: "«", raquo: "»", ndash: "-", mdash: "-" };

// A web page as plain text: tags out, line breaks kept where blocks end.
export function htmlToText(html) {
  return String(html)
    .replace(/<(script|style|noscript|svg|head)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\/\s*(p|div|tr|li|h[1-6]|section|article|dd|dt|table|ul|ol)\s*>/gi, "\n")
    .replace(/<\/\s*(td|th)\s*>/gi, "  ")
    .replace(/<[^>]+>/g, "")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&([a-z]+);/gi, (m, n) => (ENTITIES[n.toLowerCase()] !== undefined ? ENTITIES[n.toLowerCase()] : m))
    .replace(/[ \t\u00a0]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// The feed file is public. Phone numbers, email addresses and the names on an auction notice
// are taken out of the stored text before anything is written.
export function redact(text) {
  return String(text)
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[email removed]")
    .replace(/(?<![\d.,])(?:(?:\+30|0030)[\s-]?)?(?:69|2\d)(?:[\s-]?\d){8}(?![\d.,])/g, "[phone removed]")
    .replace(/((?:Οφειλέτης|Οφειλέτες|Επισπεύδων|Επισπεύδουσα|Καθ['’΄]? ?ο[υύ])\s*:)[^\n]*/gi, "$1 [name removed]");
}

const sha = (s) => crypto.createHash("sha1").update(s).digest("hex").slice(0, 12);

// ---------- one listing in, one record out ----------

export function toRecord(text, { source, url, id, sample }) {
  const l = C.parseListing(text, { source: source || null, areas: settings.benchmarks });
  const src = l.source || source || "classifieds";
  const d = C.computeDeal(l, settings);
  const out = C.isOutlier(l, settings, cfg.thresholds);
  const bench = C.benchmarkFor(l.areaId, settings);
  return {
    id: id || src + ":" + sha(C.fold(text).norm.replace(/\s+/g, " ").slice(0, 400)),
    source: src,
    url: url || l.url || null,
    seen: TODAY,
    lastSeen: TODAY,
    auctionDate: l.auctionDate || null,
    areaId: l.areaId,
    sub: l.sub,
    price: l.price,
    priceType: l.priceType,
    sqm: l.sqm,
    floor: l.floor,
    year: l.year,
    seller: l.seller,
    condition: l.condition,
    lift: l.lift,
    bedrooms: l.bedrooms,
    flags: l.flags,
    signals: l.signals,
    isFlat: l.isFlat,
    askEurSqm: d.askSqm ? Math.round(d.askSqm) : null,
    benchmarkEurSqm: bench ? bench.eurSqm : null,
    belowCompPct: d.ok ? Math.round(d.belowCompPct * 10) / 10 : null,
    score: d.ok ? d.score : null,
    outlier: out.outlier,
    outlierReason: out.reason,
    sample: !!sample,
    raw: redact(text).slice(0, 4000)
  };
}

// The feed keeps a record when it is a flat, in one of the watched neighbourhoods, cheap enough,
// and (for auctions) the auction has not already happened.
export function keep(r) {
  if (!r.isFlat || r.flags.includes("not_flat")) return "not a flat";
  if (!r.areaId || !cfg.areas.includes(r.areaId)) return "outside the watched neighbourhoods";
  if (!r.price || !r.sqm) return "no price or size";
  if (r.auctionDate && r.auctionDate < TODAY) return "auction already held";
  if (!r.outlier) return r.outlierReason;
  return null;
}

// ---------- the store and the feed ----------

function readStore() {
  try { return JSON.parse(fs.readFileSync(path.join(OUT, "store.json"), "utf8")); } catch { return { listings: {} }; }
}

function writeAll(store, stats) {
  const cutoff = new Date(Date.now() - (cfg.keepDays || 120) * 86400000).toISOString().slice(0, 10);
  for (const [id, r] of Object.entries(store.listings)) if ((r.lastSeen || r.seen) < cutoff) delete store.listings[id];
  const all = Object.values(store.listings);
  const kept = all.filter((r) => keep(r) === null).sort((a, b) => (b.belowCompPct ?? -999) - (a.belowCompPct ?? -999));
  const feed = {
    generated: TODAY,
    stats: { read: stats.read, new: stats.fresh, stored: all.length, kept: kept.length },
    thresholds: cfg.thresholds,
    listings: kept.map(({ isFlat, ...r }) => r)
  };
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, "store.json"), JSON.stringify(store, null, 1) + "\n");
  fs.writeFileSync(path.join(OUT, "feed.json"), JSON.stringify(feed, null, 1) + "\n");
  console.log(`\nRead ${stats.read} listing(s), ${stats.fresh} new. ${all.length} stored, ${kept.length} kept for the page.`);
  for (const r of kept) console.log(`  kept  ${r.id}  ${r.areaId}  ${r.sqm} sqm  ${r.price} EUR  (${r.outlierReason})`);
  console.log(`Wrote ${path.join(OUT, "feed.json")}`);
}

function add(store, r, stats) {
  stats.read++;
  const old = store.listings[r.id];
  if (old) { r.seen = old.seen; } else stats.fresh++;
  store.listings[r.id] = r;
  const why = keep(r);
  console.log(`  ${why === null ? "KEEP" : "skip"}  ${r.id}  ${r.areaId || "?"}  ${r.sqm || "?"} sqm  ${r.price || "?"} EUR${why ? "  (" + why + ")" : ""}`);
}

// ---------- records: real flats entered as facts ----------
// listings.json holds flats someone has looked up and typed in as plain facts (price, size, floor,
// year, condition) with a link to the listing. None of the listing's own text is copied.

export function fromFields(f) {
  const l = { source: "classifieds", areaId: null, sub: null, price: null, priceType: "asking", sqm: null, floor: null, year: null,
    seller: "unknown", condition: "unrenovated", lift: null, bedrooms: null, flags: [], signals: [], ...f };
  const d = C.computeDeal(l, settings), out = C.isOutlier(l, settings, cfg.thresholds), bench = C.benchmarkFor(l.areaId, settings);
  return {
    id: l.id, source: l.source, url: l.url || null, seen: l.seen || TODAY, lastSeen: l.checked || l.seen || TODAY,
    auctionDate: l.auctionDate || null, areaId: l.areaId, sub: l.sub, price: l.price, priceType: l.priceType, sqm: l.sqm,
    floor: l.floor, year: l.year, seller: l.seller, condition: l.condition, lift: l.lift, bedrooms: l.bedrooms,
    flags: l.flags, signals: l.signals, isFlat: l.isFlat !== false,
    askEurSqm: d.askSqm ? Math.round(d.askSqm) : null, benchmarkEurSqm: bench ? bench.eurSqm : null,
    belowCompPct: d.ok ? Math.round(d.belowCompPct * 10) / 10 : null, score: d.ok ? d.score : null,
    outlier: out.outlier, outlierReason: out.reason, sample: false,
    agency: l.agency || null, ref: l.ref || null, note: l.note || null, raw: ""
  };
}

function runRecords() {
  const store = readStore(), stats = { read: 0, fresh: 0 };
  const file = path.resolve(flag("file", path.join(HERE, "listings.json")));
  const list = JSON.parse(fs.readFileSync(file, "utf8")).listings || [];
  console.log(`Merging ${list.length} record(s) from ${file}`);
  for (const f of list) {
    if (!f.id) { console.log("  skipped a record with no id"); continue; }
    const r = fromFields(f), old = store.listings[r.id];
    add(store, r, stats);
    if (old) store.listings[r.id].seen = old.seen;
  }
  writeAll(store, stats);
}

// ---------- inbox: files a person saved ----------

function runInbox() {
  const store = readStore(), stats = { read: 0, fresh: 0 };
  if (!fs.existsSync(INBOX)) { console.log("No inbox folder at " + INBOX); return writeAll(store, stats); }
  const files = [];
  (function walk(dir, source) {
    for (const name of fs.readdirSync(dir).sort()) {
      const p = path.join(dir, name), st = fs.statSync(p);
      if (st.isDirectory()) walk(p, C.SOURCES[name] ? name : source);
      else if (/\.(txt|html?|md)$/i.test(name) && !/^readme/i.test(name)) files.push({ p, name, source });
    }
  })(INBOX, null);
  console.log(`Reading ${files.length} file(s) from ${INBOX}`);
  for (const f of files) {
    let text = fs.readFileSync(f.p, "utf8");
    if (/\.html?$/i.test(f.name)) text = htmlToText(text);
    // one file can hold several listings, separated by a line of dashes
    for (const part of text.split(/\n\s*-{3,}\s*\n/).map((s) => s.trim()).filter((s) => s.length > 30)) {
      add(store, toRecord(part, { source: f.source, sample: /^example/i.test(f.name) }), stats);
    }
  }
  writeAll(store, stats);
}

// ---------- the auction site ----------

async function get(url) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 30000);
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA, "Accept-Language": "el,en;q=0.5", Accept: "text/html,*/*" }, signal: ctl.signal, redirect: "follow" });
    return { status: res.status, type: res.headers.get("content-type") || "", text: await res.text() };
  } finally { clearTimeout(t); }
}
const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000));

// Reads robots.txt and answers "may this crawler fetch this path?". Longest matching rule wins.
export function robotsAllows(robotsTxt, agent, pathname) {
  const groups = []; let cur = null, lastWasAgent = false;
  for (const raw of String(robotsTxt).split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, "").trim(); if (!line) continue;
    const m = /^([a-z-]+)\s*:\s*(.*)$/i.exec(line); if (!m) continue;
    const key = m[1].toLowerCase(), val = m[2].trim();
    if (key === "user-agent") {
      if (!lastWasAgent) { cur = { agents: [], rules: [] }; groups.push(cur); }
      cur.agents.push(val.toLowerCase()); lastWasAgent = true;
    } else if ((key === "allow" || key === "disallow") && cur) { cur.rules.push({ allow: key === "allow", path: val }); lastWasAgent = false; }
    else lastWasAgent = false;
  }
  const token = agent.split(/[\/\s]/)[0].toLowerCase();
  const group = groups.find((g) => g.agents.some((a) => a !== "*" && token.includes(a))) || groups.find((g) => g.agents.includes("*"));
  if (!group) return true;
  let best = null;
  for (const r of group.rules) {
    if (r.path === "") continue; // "Disallow:" with nothing after it allows everything
    const re = new RegExp("^" + r.path.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\\\$$/, "$"));
    if (re.test(pathname) && (!best || r.path.length > best.path.length)) best = r;
  }
  return best ? best.allow : true;
}

async function checkRobots() {
  let res;
  try { res = await get(BASE + "/robots.txt"); } catch (e) { return { reachable: false, note: "could not reach " + BASE + " (" + (e.cause?.code || e.name) + ")" }; }
  if (res.status === 404) return { reachable: true, allowed: true, note: "no robots.txt, so nothing is ruled out" };
  if (res.status >= 400) return { reachable: true, allowed: false, note: "robots.txt answered " + res.status + ", which this script treats as a no" };
  const allowed = robotsAllows(res.text, UA, cfg.eauction.listPath);
  return { reachable: true, allowed, note: allowed ? "robots.txt allows " + cfg.eauction.listPath : "robots.txt disallows " + cfg.eauction.listPath, text: res.text };
}

function listUrl(page) {
  const q = [cfg.eauction.listQuery, page > 1 ? cfg.eauction.pageParam + "=" + page : ""].filter(Boolean).join("&");
  return BASE + cfg.eauction.listPath + (q ? "?" + q : "");
}

function detailLinks(html) {
  const re = new RegExp("href\\s*=\\s*[\"']([^\"'#]*" + cfg.eauction.detailLinkPattern + "[^\"'#]*)[\"']", "gi");
  const out = new Set(); let m;
  while ((m = re.exec(html)) !== null) { try { out.add(new URL(m[1].replace(/&amp;/g, "&"), BASE + "/").href); } catch {} }
  return [...out];
}

async function runProbe() {
  console.log("Asking " + BASE + " what it allows, as: " + UA);
  if (/example\.com/.test(UA)) console.log("  Note: put a real contact address in userAgent in sources.json before any real run.");
  const robots = await checkRobots();
  console.log("  " + robots.note);
  if (!robots.reachable || !robots.allowed) {
    console.log("\nConclusion: do not crawl. Use the inbox route: save the notices you care about into inbox/eauction/ and run \"inbox\".");
    process.exitCode = 2; return;
  }
  const url = listUrl(1);
  let res;
  try { res = await get(url); } catch (e) { console.log("\nCould not fetch " + url + " (" + (e.cause?.code || e.name) + ")."); process.exitCode = 2; return; }
  console.log("\nFetched " + url + "\n  status " + res.status + ", " + res.type + ", " + res.text.length + " characters");
  const text = htmlToText(res.text);
  for (const label of ["Τιμή 1ης Προσφοράς", "Οφειλέτης", "Επισπεύδων", "Είδος", "Κατάσταση"]) console.log("  label \"" + label + "\": " + (text.includes(label) ? "present" : "absent"));
  const found = /Βρέθηκαν\s+([\d.]+)\s+πλειστηριασμ/.exec(text), pages = /Σελίδα\s+\d+\s+από\s+(\d+)/.exec(text);
  console.log("  results reported: " + (found ? found[1] : "not stated") + ", pages: " + (pages ? pages[1] : "not stated"));
  const links = detailLinks(res.text);
  console.log("  links matching detailLinkPattern (" + cfg.eauction.detailLinkPattern + "): " + links.length);
  links.slice(0, 5).forEach((l) => console.log("    " + l));
  // the shapes of every link on the page, digits written as N, so the right pattern is easy to spot
  const shapes = {}; let m; const hrefs = /href\s*=\s*["']([^"'#]+)["']/gi;
  while ((m = hrefs.exec(res.text)) !== null) {
    let u; try { u = new URL(m[1].replace(/&amp;/g, "&"), BASE + "/"); } catch { continue; }
    if (u.origin !== new URL(BASE).origin) continue;
    const shape = u.pathname.replace(/\d+/g, "N") + (u.search ? "?" + [...u.searchParams.keys()].join("&") : "");
    shapes[shape] = (shapes[shape] || 0) + 1;
  }
  console.log("  link shapes on the page (digits shown as N):");
  Object.entries(shapes).sort((a, b) => b[1] - a[1]).slice(0, 15).forEach(([s, n]) => console.log("    " + String(n).padStart(3) + "  " + s));
  console.log("\nConclusion: " + (links.length ? "the patterns look right. \"eauction\" can run." : "no auction links matched. Pick the shape above that looks like a single auction and put it in detailLinkPattern in sources.json. If the page has no results at all, it may be filled in by JavaScript, in which case this script cannot read it and the inbox route is the one to use."));
}

async function runEauction() {
  const store = readStore(), stats = { read: 0, fresh: 0 };
  const robots = await checkRobots();
  console.log(robots.note);
  if (!robots.reachable || !robots.allowed) {
    console.log("Stopping without crawling. The inbox route still works.");
    process.exitCode = 2; return writeAll(store, stats);
  }
  const seen = new Set(); let fetched = 0;
  for (let page = 1; page <= cfg.eauction.maxPages; page++) {
    let res;
    try { res = await get(listUrl(page)); } catch (e) { console.log("Could not fetch list page " + page + ". Stopping."); break; }
    if (res.status !== 200) { console.log("List page " + page + " answered " + res.status + ". Stopping."); break; }
    const links = detailLinks(res.text).filter((l) => !seen.has(l));
    console.log("List page " + page + ": " + links.length + " new auction link(s)");
    if (!links.length) {
      if (page === 1) { console.log("No auction links found on the first page. Run \"probe\" and correct detailLinkPattern in sources.json."); process.exitCode = 3; }
      break;
    }
    for (const link of links) {
      seen.add(link);
      const ref = (link.match(/(\d+)(?!.*\d)/) || [])[1] || sha(link), id = "eauction:" + ref;
      if (store.listings[id]) { store.listings[id].lastSeen = TODAY; continue; } // already read on an earlier run
      if (fetched >= cfg.eauction.maxDetailsPerRun) continue;
      await sleep(DELAY);
      let d; try { d = await get(link); } catch (e) { console.log("  could not fetch " + link); continue; }
      fetched++;
      if (d.status !== 200) { console.log("  " + d.status + " " + link); continue; }
      add(store, toRecord(htmlToText(d.text), { source: "eauction", url: link, id }), stats);
    }
    await sleep(DELAY);
  }
  writeAll(store, stats);
}

// ---------- go ----------

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  if (command === "inbox") runInbox();
  else if (command === "records") runRecords();
  else if (command === "probe") await runProbe();
  else if (command === "eauction") await runEauction();
  else console.log("Usage: node ingest.mjs records | inbox | probe | eauction   [--out DIR] [--inbox DIR] [--base URL] [--delay N]\nSee SETUP.md.");
}
