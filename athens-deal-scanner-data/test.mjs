// Checks the parser and the deal maths against listings whose right answer is known.
//   node athens-deal-scanner-data/test.mjs
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const C = require("./core.js");

let failed = 0, passed = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) passed++;
  else { failed++; console.log("FAIL " + name + "\n  got  " + JSON.stringify(got) + "\n  want " + JSON.stringify(want)); }
}

// 1. every sample listing is read the way its "expect" block says
for (const s of C.SAMPLES) {
  const l = C.parseListing(s.raw, { source: s.source });
  for (const [k, v] of Object.entries(s.expect)) {
    if (k === "flags") check(s.id + " flags", l.flags.filter((f) => f !== "basement_mention").sort(), v.slice().sort());
    else check(s.id + " " + k, l[k], v);
  }
}

// 2. the three paste-box examples
const ex = C.EXAMPLES.map((e) => C.parseListing(e.text, { source: e.source }));
check("ex1 fields", [ex[0].areaId, ex[0].price, ex[0].sqm, ex[0].floor, ex[0].year, ex[0].seller, ex[0].lift], ["kallithea", 152000, 78, 3, 1974, "private", true]);
check("ex1 signals", ["needs_reno", "inheritance", "negotiable"].every((x) => ex[0].signals.includes(x)), true);
check("ex2 fields", [ex[1].areaId, ex[1].price, ex[1].sqm, ex[1].floor, ex[1].year, ex[1].seller, ex[1].lift], ["palaio-faliro", 85000, 70, 5, 1968, "broker", false]);
check("ex2 flags", ex[1].flags.slice().sort(), ["fractional", "unpermitted"]);
check("ex2 old not from the place name", ex[1].signals.includes("old"), true);
check("ex3 fields", [ex[2].areaId, ex[2].sub, ex[2].price, ex[2].sqm, ex[2].floor, ex[2].year, ex[2].seller, ex[2].bedrooms], ["alimos", "Kalamaki", 125000, 58, 1, 1975, "private", 1]);

// 3. wording that looks like a warning sign and is not one
const t = (text, o) => C.parseListing(text, o || {});
check("place name is not 'old'", t("Παλαιό Φάληρο διαμέρισμα 80 τ.μ. 2ος όροφος τιμή 200.000€").signals.includes("old"), false);
check("storage in the basement is not a basement flat", t("Διαμέρισμα 3ου ορόφου 80 τ.μ. Καλλιθέα με αποθήκη στο υπόγειο, 160.000€").floor, 3);
check("basement flat", t("Υπόγειο διαμέρισμα 45 τ.μ. Καλλιθέα 40.000 ευρώ").floor, -1);
check("ground floor", t("Ισόγειο διαμέρισμα 60 τ.μ. Μοσχάτο 90.000 ευρώ").floor, 0);
check("raised ground floor", t("Υπερυψωμένο ισόγειο 60 τ.μ. Μοσχάτο 90.000 ευρώ").floor, 0.5);
check("share of the plot is normal", t("Διαμέρισμα 2ου ορόφου 70 τ.μ. με ποσοστό συνιδιοκτησίας εξ αδιαιρέτου 55/1000 στο οικόπεδο, Καλλιθέα, 120.000€").flags.includes("fractional"), false);
check("half share is a flag", t("Πωλείται το 1/2 εξ αδιαιρέτου διαμερίσματος 70 τ.μ. Καλλιθέα 60.000€").flags.includes("fractional"), true);
check("bare 'εξ αδιαιρέτου' in an ad is a flag", t("Διαμέρισμα 70 τ.μ. Καλλιθέα εξ αδιαιρέτου με τον αδερφό μου 60.000€").flags.includes("fractional"), true);
check("'no unpermitted work' is not a flag", t("Διαμέρισμα 70 τ.μ. Καλλιθέα χωρίς αυθαίρετα, 140.000€").flags, []);
check("legalised work is amber", t("Διαμέρισμα 70 τ.μ. Καλλιθέα, αυθαίρετα τακτοποιημένα με τον 4495, 140.000€").flags, ["regularised"]);
check("free of liens is not a lien", t("Διαμέρισμα 70 τ.μ. Καλλιθέα ελεύθερο βαρών και υποθηκών 140.000€").flags.includes("lien"), false);
check("lien is flagged", t("Διαμέρισμα 70 τ.μ. Καλλιθέα, υπάρχει προσημείωση τράπεζας, 140.000€").flags.includes("lien"), true);
check("'no agents' is a private seller", t("Διαμέρισμα 70 τ.μ. Καλλιθέα 140.000€ όχι μεσίτες").seller, "private");
check("price per sqm is not the price", t("Διαμέρισμα 70 τ.μ. Καλλιθέα, 2.000€/τ.μ., τιμή 140.000€").price, 140000);
check("balcony size is not the flat size", t("Διαμέρισμα με βεράντα 20 τ.μ., εμβαδόν 70 τ.μ., Καλλιθέα 140.000€").sqm, 70);
check("price in thousands", t("Δυάρι Καλλιθέα 50τμ 95 χιλιάδες").price, 95000);
check("English-style thousands", t("Flat in Kallithea 70 sqm, 3rd floor, €140,000").price, 140000);
check("Latin place name", t("Flat in Palaio Faliro 70 sqm €140,000").areaId, "palaio-faliro");
check("Neo Faliro is not Palaio Faliro", t("Διαμέρισμα 70 τ.μ. Νέο Φάληρο 140.000€").areaId, "neo-faliro");
check("renovation year is not the build year", [t("Διαμέρισμα 70 τ.μ. Καλλιθέα κατασκευή 1970 ανακαινισμένο το 2019, 180.000€").year, t("Διαμέρισμα 70 τ.μ. Καλλιθέα κατασκευή 1970 ανακαινισμένο το 2019, 180.000€").condition], [1970, "renovated"]);
check("link is picked up", t("Διαμέρισμα 70 τ.μ. Καλλιθέα 140.000€ https://www.xe.gr/property/d/123").url, "https://www.xe.gr/property/d/123");
check("source from link", t("Διαμέρισμα 70 τ.μ. Καλλιθέα 140.000€ https://www.xe.gr/property/d/123").source, "classifieds");
check("custom neighbourhood", t("Διαμέρισμα 70 τ.μ. στα Σεπόλια 90.000€", { areas: [{ id: "sepolia", name: "Sepolia", el: "Σεπόλια" }] }).areaId, "sepolia");
check("no price found", t("Διαμέρισμα 70 τ.μ. Καλλιθέα, τηλ. 6944123456").price, null);

// 4. deal maths on a case worked by hand:
//    148,000 asking, 74 sqm, Kallithea benchmark 3,400, refurb 850, fees 5%, private seller
const S = C.DEFAULT_SETTINGS;
const d1 = C.computeDeal(C.buildSamples()[0], S);
check("ask per sqm", Math.round(d1.askSqm), 2000);
check("fees", d1.closing, 7400);
check("refurb", d1.refurb, 62900);
check("all-in", d1.allIn, 218300);
check("value", d1.value, 251600);
check("spread", d1.spread, 33300);
check("spread %", Math.round(d1.spreadPct * 10) / 10, 15.3);
check("score", d1.score, 4);
// broker listing adds the agent's fee; ground floor and basement discounts; caps
const all = C.buildSamples().map((l) => ({ l, d: C.computeDeal(l, S) }));
check("agent fee on broker listing", Math.round(all[2].d.agent), Math.round(155000 * 0.0248));
check("semi-basement value discount", all[4].d.value, 55 * 4400 * 0.6);
check("bare ownership capped at 2", all[5].d.score <= 2, true);
check("share of flat capped at 2", all[6].d.score <= 2, true);
check("no lift on the 4th floor", all[7].d.flags.includes("no_lift"), true);
check("auction flag", all[3].d.flags.includes("auction"), true);
check("lift not mentioned on the 4th floor", all[3].d.flags.includes("lift_unknown"), true);
// the price that works really does give the target spread
const l0 = { ...all[0].l, price: Math.round(all[0].d.priceThatWorks) };
check("price that works gives 20%", Math.round(C.computeDeal(l0, S).spreadPct), 20);
// outlier rule
check("outlier by price per sqm", C.isOutlier({ price: 148000, sqm: 74, areaId: "kallithea" }, S).outlier, true);
check("outlier by gap to benchmark", C.isOutlier({ price: 300000, sqm: 100, areaId: "alimos" }, S).outlier, true);
check("not an outlier", C.isOutlier({ price: 300000, sqm: 100, areaId: "moschato" }, S).outlier, false);

if (process.argv.includes("--show")) {
  for (const { l, d } of all) {
    console.log("\n" + l.id + "  " + C.headline(l, S) + "  [" + l.source + ", " + l.seller + ", " + l.condition + "]");
    console.log("  flags " + JSON.stringify(d.flags) + "  signals " + JSON.stringify(l.signals));
    console.log("  " + C.verdict(l, d, S).join("\n  "));
  }
  console.log("\n" + C.brief(all[0].l, all[0].d, S, "en") + "\n\n" + C.brief(all[7].l, all[7].d, S, "el"));
  ex.forEach((l) => { const d = C.computeDeal(l, S); console.log("\n" + C.summary(l, S) + "\n  " + C.verdict(l, d, S).join("\n  ")); });
}

// 5. the feed script, against a stand-in auction site that runs on this machine.
//    This proves the plumbing (robots check, paging, link following, filter, files written).
//    It cannot prove that the real site's pages look like the stand-in's.
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
const { htmlToText, redact, robotsAllows } = await import("./ingest.mjs");

check("html to text", htmlToText("<div><b>Τιμή</b>&nbsp;84.000,00 &euro;</div><script>x()</script><p>58,30 τ.μ.</p>"), "Τιμή 84.000,00 €\n58,30 τ.μ.");
check("phone removed", redact("Τηλ. 6944 123 456 τιμή 148.000€"), "Τηλ. [phone removed] τιμή 148.000€");
check("landline removed", redact("210-9512345 και +30 6944123456"), "[phone removed] και [phone removed]");
check("price is not a phone", redact("Τιμή 210.000 ευρώ, 2109 τ.μ."), "Τιμή 210.000 ευρώ, 2109 τ.μ.");
check("email removed", redact("γράψτε στο nikos.p@example.gr"), "γράψτε στο [email removed]");
check("debtor removed", redact("Οφειλέτης: ΚΑΠΟΙΟΣ ΚΑΠΟΙΟΥ\nΕίδος: Ακίνητα"), "Οφειλέτης: [name removed]\nΕίδος: Ακίνητα");
check("robots: allowed by default", robotsAllows("User-agent: *\nDisallow: /admin", "AthensDealScanner/0.1", "/Home/List"), true);
check("robots: disallow all", robotsAllows("User-agent: *\nDisallow: /", "AthensDealScanner/0.1", "/Home/List"), false);
check("robots: longest rule wins", robotsAllows("User-agent: *\nDisallow: /Home\nAllow: /Home/List", "AthensDealScanner/0.1", "/Home/List"), true);
check("robots: empty disallow allows", robotsAllows("User-agent: *\nDisallow:", "AthensDealScanner/0.1", "/Home/List"), true);
check("robots: own group beats the star group", robotsAllows("User-agent: *\nAllow: /\n\nUser-agent: athensdealscanner\nDisallow: /", "AthensDealScanner/0.1", "/Home/List"), false);

const { fromFields, keep } = await import("./ingest.mjs");
const rf = fromFields({ id: "t:1", url: "https://example.com/1", areaId: "moschato", price: 121000, sqm: 72, floor: 2, year: 1981, seller: "broker", note: "n" });
check("record from facts", [rf.askEurSqm, rf.benchmarkEurSqm, rf.outlier, rf.raw, rf.sample, keep(rf)], [1681, 3100, true, "", false, null]);
check("record outside the watched areas is not kept", keep(fromFields({ id: "t:2", areaId: "glyfada", price: 100000, sqm: 80 })), "outside the watched neighbourhoods");
check("dear record is not kept", keep(fromFields({ id: "t:3", areaId: "moschato", price: 300000, sqm: 80 })), "not cheap enough");
const real = JSON.parse(fs.readFileSync(new URL("./listings.json", import.meta.url), "utf8")).listings;
check("every real listing has an id, a link and a note", real.every((r) => r.id && /^https:\/\//.test(r.url) && r.note && r.price > 0 && r.sqm > 0), true);
check("real listing ids are unique", new Set(real.map((r) => r.id)).size, real.length);

const detail = (body) => "<html><head><title>x</title></head><body><nav>Αρχική</nav>" + body + "</body></html>";
const PAGES = {
  "/Auction/Details/101": detail("<div><label>Οφειλέτης:</label> ΔΟΚΙΜΑΣΤΙΚΟΣ ΟΦΕΙΛΕΤΗΣ</div><div><label>Είδος:</label> Ακίνητα</div><div><label>Τιμή 1ης Προσφοράς:</label> 84.000,00 €</div><div><label>Ημ/νία Διεξαγωγής:</label> 10/03/2027 10:00</div><p>Ένα διαμέρισμα του πέμπτου (Ε΄) ορόφου πολυκατοικίας στην Καλλιθέα Αττικής, επιφανείας 58,30 τ.μ., με ποσοστό συνιδιοκτησίας στο οικόπεδο 41 χιλιοστά εξ αδιαιρέτου, κατά πλήρη κυριότητα. Έτος κατασκευής 1974.</p>"),
  "/Auction/Details/102": detail("<div><label>Τιμή 1ης Προσφοράς:</label> 60.000,00 €</div><p>Ένα ισόγειο κατάστημα επιφανείας 70,00 τ.μ. στην Καλλιθέα Αττικής.</p>"),
  "/Auction/Details/103": detail("<div><label>Τιμή 1ης Προσφοράς:</label> 50.000,00 €</div><p>Ένα διαμέρισμα του δευτέρου (Β΄) ορόφου, επιφανείας 80,00 τ.μ., στη Θεσσαλονίκη.</p>"),
  "/Auction/Details/104": detail("<div><label>Τιμή 1ης Προσφοράς:</label> 290.000,00 €</div><p>Ένα διαμέρισμα του τρίτου (Γ΄) ορόφου, επιφανείας 100,00 τ.μ., στο Μοσχάτο Αττικής, έτους κατασκευής 2005.</p>")
};
const list = (ids) => "<html><body><p>Βρέθηκαν 4 πλειστηριασμοί</p>" + ids.map((i) => '<a href="/Auction/Details/' + i + '">Προβολή</a>').join("") + "<p>Σελίδα 1 από 2</p></body></html>";
let robotsBody = "User-agent: *\nDisallow: /Account\n", hits = [];
const server = http.createServer((req, res) => {
  const u = new URL(req.url, "http://x"); hits.push(u.pathname + u.search);
  res.setHeader("content-type", "text/html; charset=utf-8");
  if (u.pathname === "/robots.txt") { res.setHeader("content-type", "text/plain"); return res.end(robotsBody); }
  if (u.pathname === "/Home/HlektronikoiPleistiriasmoi") { const p = u.searchParams.get("page") || "1"; return res.end(p === "1" ? list([101, 102, 103]) : p === "2" ? list([104]) : list([])); }
  if (PAGES[u.pathname]) return res.end(PAGES[u.pathname]);
  res.statusCode = 404; res.end("no");
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = "http://127.0.0.1:" + server.address().port;
const script = fileURLToPath(new URL("./ingest.mjs", import.meta.url));
const run = (cmd, out) => new Promise((r) => execFile(process.execPath, [script, cmd, "--base", base, "--out", out, "--delay", "0"], (err, stdout) => r({ code: err ? err.code : 0, stdout })));

const out1 = fs.mkdtempSync(path.join(os.tmpdir(), "deal-scanner-"));
const r1 = await run("eauction", out1);
const feed1 = JSON.parse(fs.readFileSync(path.join(out1, "feed.json"), "utf8"));
check("crawl exit code", r1.code, 0);
check("crawl read all four auctions", feed1.stats.read, 4);
check("crawl kept only the cheap south Athens flat", feed1.listings.map((l) => l.id), ["eauction:101"]);
check("crawl record", [feed1.listings[0].areaId, feed1.listings[0].price, feed1.listings[0].sqm, feed1.listings[0].floor, feed1.listings[0].auctionDate, feed1.listings[0].priceType], ["kallithea", 84000, 58.3, 5, "2027-03-10", "starting_bid"]);
check("crawl stored text has no debtor name", /ΔΟΚΙΜΑΣΤΙΚΟΣ/.test(feed1.listings[0].raw), false);
check("crawl asked robots first", hits[0], "/robots.txt");
hits = [];
const r1b = await run("eauction", out1);
check("second run does not fetch known auctions again", hits.filter((h) => h.startsWith("/Auction/")).length, 0);
check("second run keeps the feed", JSON.parse(fs.readFileSync(path.join(out1, "feed.json"), "utf8")).listings.length, 1);

robotsBody = "User-agent: *\nDisallow: /\n"; hits = [];
const out2 = fs.mkdtempSync(path.join(os.tmpdir(), "deal-scanner-"));
const r2 = await run("eauction", out2);
check("robots says no: exit code 2", r2.code, 2);
check("robots says no: nothing else fetched", hits, ["/robots.txt"]);
const r3 = await run("probe", out2);
check("probe respects robots", r3.code, 2);
robotsBody = "User-agent: *\nDisallow: /Account\n";
const r4 = await run("probe", out2);
check("probe finds the links", /links matching detailLinkPattern[^\n]*: 3/.test(r4.stdout), true);
server.close();
if (process.argv.includes("--show")) console.log("\n" + r4.stdout);

console.log("\n" + passed + " passed, " + failed + " failed");
process.exit(failed ? 1 : 0);
