#!/usr/bin/env python3
"""Build ai-discovery-ledger.html (the Knock-on Ledger) from chains.json and weekly-log.json.

    python3 -I _build/chains.py _build/chains.json _build/weekly-log.json ai-discovery-ledger.html

chains.json: {"chains": [...], "watch": [...], "checked": "YYYY-MM-DD"}
  chain: id, field, title, trigger, date, status, source, summary, nodes
  node:  id, parent (null = hangs directly off the trigger), state (fallen | leaning | standing),
         evidence (Reported | Implied | Inference), claim, why, source ("" or https), tag (leaning only)
  watch: title, note, source
weekly-log.json: array of {week (YYYY-MM-DD), rank, chain, change, source}; may be empty.
All text is escaped. Links must be https. A node may sit at most three levels below its trigger.
"""
import datetime
import html
import json
import sys
from urllib.parse import urlparse

STATES = {"fallen": ("bad", "False"), "leaning": ("mid", "Weakened"), "standing": ("ok", "Standing")}
EVIDENCE = {"Reported": "", "Implied": "Not yet reported", "Inference": "Our inference"}
CHAIN_KEYS = {"id", "field", "title", "trigger", "date", "status", "source", "summary", "nodes"}
NODE_KEYS = {"id", "parent", "state", "evidence", "claim", "why", "source"}
MAX_DEPTH = 3


def e(text):
    return html.escape(str(text), quote=True)


def long_date(iso):
    d = datetime.date.fromisoformat(iso)
    return f"{d.day} {d.strftime('%B %Y')}"


def link(url, text=None):
    assert url.startswith("https://"), f"not an https link: {url}"
    host = urlparse(url).netloc
    host = host[4:] if host.startswith("www.") else host
    return f'<a href="{e(url)}" target="_blank" rel="noopener">{e(text or host)}</a>'


def prepare(chain):
    assert CHAIN_KEYS <= set(chain), f"chain {chain.get('id')} is missing keys"
    by_id = {}
    for n in chain["nodes"]:
        assert NODE_KEYS <= set(n), f"node {n.get('id')} is missing keys"
        assert n["state"] in STATES, f"unknown state on {n['id']}"
        assert n["evidence"] in EVIDENCE, f"unknown evidence on {n['id']}"
        assert n["id"] not in by_id, f"duplicate node id {n['id']}"
        by_id[n["id"]] = n
        n["kids"] = []
    roots = []
    for n in chain["nodes"]:
        if n["parent"] is None:
            roots.append(n)
        else:
            assert n["parent"] in by_id, f"{n['id']} has unknown parent {n['parent']}"
            by_id[n["parent"]]["kids"].append(n)

    def depth(n, d):
        n["depth"] = d
        assert d <= MAX_DEPTH, f"{n['id']} is deeper than {MAX_DEPTH} levels"
        for k in n["kids"]:
            depth(k, d + 1)
    for r in roots:
        depth(r, 1)
    chain["roots"] = roots
    chain["depth"] = max(n["depth"] for n in chain["nodes"])
    for s in STATES:
        chain[s] = sum(n["state"] == s for n in chain["nodes"])
    chain["unreported"] = sum(n["evidence"] != "Reported" for n in chain["nodes"])
    return chain


def node_html(n, counter):
    counter[0] += 1
    dot, word = STATES[n["state"]]
    word = n.get("tag") or word
    badge = EVIDENCE[n["evidence"]]
    badge_html = f'<span class="badge">{e(badge)}</span>' if badge else ""
    src = f'<p class="small">{link(n["source"])}</p>' if n["source"] else ""
    kids = ""
    if n["kids"]:
        kids = '<div class="kids">' + "".join(node_html(k, counter) for k in n["kids"]) + "</div>"
    return (f'<div class="node"><article class="claim {n["state"]}" style="--d:{n["depth"]};--i:{counter[0]}">'
            f'<div class="top"><span class="label"><i class="dot {dot}"></i>{e(word)}</span>{badge_html}</div>'
            f'<h3>{e(n["claim"])}</h3><p class="why">{e(n["why"])}</p>{src}</article>{kids}</div>')


def chain_html(c):
    counter = [0]
    width = min(440, (1050 - c["depth"] * 34) // (c["depth"] + 1))
    counts = []
    if c["fallen"]:
        counts.append(f'<span><i class="dot bad"></i>{c["fallen"]} false</span>')
    if c["leaning"]:
        counts.append(f'<span><i class="dot mid"></i>{c["leaning"]} weakened</span>')
    if c["standing"]:
        counts.append(f'<span><i class="dot ok"></i>{c["standing"]} standing</span>')
    if c["unreported"]:
        counts.append(f'<span>{c["unreported"]} not yet reported</span>')
    kids = '<div class="kids">' + "".join(node_html(r, counter) for r in c["roots"]) + "</div>"
    return f"""  <section class="chain" id="{e(c['id'])}" style="--w:{width}px">
    <span class="label">{e(c['field'])}</span>
    <h2>{e(c['title'])}</h2>
    <p class="note">{e(c['summary'])}</p>
    <div class="bar"><div class="counts">{''.join(counts)}</div><button class="btn p push" type="button">Push again</button></div>
    <div class="tree"><div class="node"><article class="claim trigger">
      <div class="top"><span class="label">Trigger</span><span class="label">{e(c['date'])}</span></div>
      <p class="what">{e(c['trigger'])}</p>
      <p class="small">{e(c['status'])}. {link(c['source'])}</p>
    </article>{kids}</div></div>
  </section>"""


def overview_row(c):
    levels = []
    for d in range(1, c["depth"] + 1):
        dots = "".join(f'<i class="dot {STATES[n["state"]][0]}"></i>' for n in c["nodes"] if n["depth"] == d)
        levels.append(f'<span class="lvl">{dots}</span>')
    return (f'<a class="ov-row" href="#{e(c["id"])}"><span class="ov-title">{e(c["title"])}</span>'
            f'<span class="ov-dots"><i class="sq"></i>{"".join(levels)}</span></a>')


def week_html(log):
    if not log:
        return """  <section>
    <h2>This week</h2>
    <div class="card"><p>The first weekly run has not happened yet. Each Monday the chains below are re-checked, new AI results are tested for things they contradict, and the changes are listed here.</p></div>
  </section>"""
    latest = max(r["week"] for r in log)
    rows = sorted((r for r in log if r["week"] == latest), key=lambda r: int(r["rank"]))
    cards = "\n".join(f"""    <article class="card ranked">
      <div class="rank">{e(r['rank'])}</div>
      <div class="body"><span class="label">{e(r['chain'])}</span><p class="lead-item">{e(r['change'])}</p><p class="small">{link(r['source'])}</p></div>
    </article>""" for r in rows)
    return f"""  <section>
    <h2>Week of {e(long_date(latest))}</h2>
    <p class="note">What moved this week, most significant first: new chains, new links, and links that changed status.</p>
{cards}
  </section>"""


CSS = """
:root {
  --desk: #f7f6f3; --card: #ffffff; --white: #fff; --well: #e9eaec;
  --ink: #1c1d1f; --body: #45484d; --muted: #6b6f76; --faint: #a4a8ae;
  --key: #27282a; --key-top: #3a3b3e; --lime: #c8f04a; --alert: #f0502e;
  --sh-card: 0 1px 0 #fff inset, 0 1px 2px rgba(20,22,26,.04), 0 10px 24px -8px rgba(20,22,26,.10);
  --sh-lean: 0 1px 0 #fff inset, 0 2px 3px rgba(20,22,26,.05), 6px 16px 26px -10px rgba(20,22,26,.16);
  --sh-well: inset 0 1px 2px rgba(20,22,26,.08), inset 0 0 0 1px rgba(20,22,26,.03);
  --sh-key: inset 0 1px 0 rgba(255,255,255,.18), inset 0 -2px 4px rgba(0,0,0,.35), 0 1px 2px rgba(20,22,26,.25), 0 8px 16px -6px rgba(20,22,26,.35);
  --sh-key-down: inset 0 1px 0 rgba(255,255,255,.10), inset 0 -1px 2px rgba(0,0,0,.35), 0 1px 1px rgba(20,22,26,.25);
  --font: "Barlow", system-ui, "Helvetica Neue", Arial, sans-serif;
  color-scheme: light;
}
* { box-sizing: border-box; }
html { scroll-behavior: smooth; }
body {
  margin: 0; background: var(--desk); color: var(--body);
  font: 400 17px/1.5 var(--font); -webkit-text-size-adjust: 100%;
  padding-block: 1.5rem 4rem;
  padding-left: max(16px, env(safe-area-inset-left, 0px));
  padding-right: max(16px, env(safe-area-inset-right, 0px));
}
.page { max-width: 70rem; margin: 0 auto; display: flex; flex-direction: column; gap: 3.5rem; }
header, section { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
header { padding-top: 1.5rem; gap: 1rem; }
p { margin: 0; }
h1 { margin: 0; font-weight: 300; letter-spacing: -.02em; color: var(--ink); font-size: clamp(2.6rem, 8vw, 4.6rem); line-height: 1.02; text-wrap: balance; }
h2 { margin: 0; font-weight: 500; color: var(--ink); font-size: 1.5rem; line-height: 1.2; text-wrap: balance; max-width: 44rem; }
h3 { margin: 0; font-weight: 500; color: var(--ink); font-size: 1rem; line-height: 1.3; }
.label { display: inline-flex; align-items: center; gap: 7px; font-size: 12px; letter-spacing: .08em; text-transform: uppercase; color: var(--muted); font-weight: 500; }
.intro { font-size: 1.25rem; line-height: 1.45; font-weight: 300; color: var(--ink); max-width: 42rem; }
.note { max-width: 44rem; }
.small { font-size: .88rem; color: var(--muted); }
a { color: var(--ink); text-decoration-color: var(--faint); text-underline-offset: 3px; overflow-wrap: anywhere; }
a:focus-visible, .btn:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }

.dot { flex: none; display: inline-block; width: 10px; height: 10px; border-radius: 50%; }
.dot.ok { background: var(--lime); box-shadow: inset 0 0 0 1px rgba(77,107,0,.45); }
.dot.mid { border: 2px solid var(--ink); }
.dot.bad { background: var(--alert); }
.sq { flex: none; display: inline-block; width: 10px; height: 10px; border-radius: 3px; background: var(--key); }

.card { background: var(--card); border-radius: 18px; box-shadow: var(--sh-card); padding: 18px 20px; }
.stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; }
.stat-card { display: flex; flex-direction: column; gap: 6px; }
.stat { font-weight: 300; font-size: 54px; line-height: 1; letter-spacing: -.02em; color: var(--ink); }

.ov-row { display: grid; grid-template-columns: minmax(0, 6fr) minmax(0, 5fr); gap: 18px; align-items: center; padding: 11px 0; border-bottom: 1px dotted var(--faint); text-decoration: none; }
.ov-row:first-child { padding-top: 0; }
.ov-row:last-child { border-bottom: 0; padding-bottom: 0; }
.ov-title { color: var(--ink); font-weight: 500; }
.ov-dots { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 0; }
.ov-dots .dot { margin-right: 5px; }
.lvl { display: inline-flex; align-items: center; padding-left: 12px; margin-left: 7px; border-left: 1px solid var(--faint); }
.ov-dots .sq + .lvl { margin-left: 12px; }

.key-row { display: grid; grid-template-columns: minmax(0, 3fr) minmax(0, 7fr); gap: 16px; padding: 10px 0; border-bottom: 1px dotted var(--faint); }
.key-row:first-child { padding-top: 0; }
.key-row:last-child { border-bottom: 0; padding-bottom: 0; }
.key-name { display: flex; align-items: baseline; gap: 9px; color: var(--ink); font-weight: 500; }

.btn { display: inline-flex; align-items: center; gap: 8px; border: 0; border-radius: 999px; background: var(--white); color: var(--ink); box-shadow: var(--sh-card); padding: 8px 16px; font: 400 15px/1.2 var(--font); cursor: pointer; }
.btn.p { background: linear-gradient(180deg, var(--key-top), var(--key)); color: #fff; box-shadow: var(--sh-key); }
.btn.p:active { transform: translateY(1px); box-shadow: var(--sh-key-down); }
.badge { display: inline-flex; align-items: center; background: var(--white); border-radius: 999px; box-shadow: var(--sh-card); color: var(--ink); padding: 3px 10px; font-size: 12px; white-space: nowrap; }

.chain { scroll-margin-top: 1.5rem; }
.bar { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px; margin-top: 4px; }
.counts { display: flex; flex-wrap: wrap; gap: 6px 18px; font-size: .92rem; color: var(--muted); }
.counts span { display: inline-flex; align-items: center; gap: 7px; }

/* The tree. Phone and tablet: an indented outline with a rail down the left. */
.tree { padding: 10px 0 6px; }
.kids { display: flex; flex-direction: column; gap: 14px; margin: 14px 0 0 24px; }
.kids > .node { position: relative; }
.kids > .node::before { content: ""; position: absolute; left: -13px; top: 27px; width: 13px; border-top: 1px solid var(--faint); }
.kids > .node::after { content: ""; position: absolute; left: -13px; top: -14px; bottom: 0; border-left: 1px solid var(--faint); }
.kids > .node:last-child::after { bottom: auto; height: 41px; }

.claim { position: relative; z-index: 1; background: var(--card); border-radius: 16px; box-shadow: var(--sh-card); padding: 14px 16px; display: flex; flex-direction: column; gap: 8px; transform-origin: 12% 100%;
  transition: transform .55s cubic-bezier(.3,1.5,.5,1), box-shadow .5s ease, background-color .5s ease;
  transition-delay: calc(var(--d, 0) * 380ms + var(--i, 0) * 45ms); }
.claim .top { display: flex; justify-content: space-between; align-items: center; gap: 8px; min-height: 22px; }
.claim .why { font-size: .93rem; line-height: 1.45; }
.claim h3 { text-decoration: line-through transparent 1px; transition: color .5s ease, text-decoration-color .5s ease; transition-delay: inherit; }
.claim.fallen { background: var(--well); box-shadow: var(--sh-well); transform: translateY(3px) scale(.985); }
.claim.fallen h3 { color: var(--muted); text-decoration-color: var(--faint); }
.claim.leaning { transform: rotate(-1.5deg) translateY(2px); box-shadow: var(--sh-lean); }
.claim.trigger { background: linear-gradient(180deg, var(--key-top), var(--key)); box-shadow: var(--sh-key); color: rgba(255,255,255,.72); }
.claim.trigger .label { color: rgba(255,255,255,.6); }
.claim.trigger .what { color: #fff; }
.claim.trigger .small { color: rgba(255,255,255,.6); }
.claim.trigger a { color: #fff; text-decoration-color: rgba(255,255,255,.45); }
.claim.trigger a:focus-visible { outline-color: #fff; }

/* Before a chain has been pushed, every card stands. Without script the page shows the end state. */
.js .chain:not(.played) .claim { transition: none; }
.js .chain:not(.played) .claim.fallen { background: var(--card); box-shadow: var(--sh-card); transform: none; }
.js .chain:not(.played) .claim.fallen h3 { color: var(--ink); text-decoration-color: transparent; }
.js .chain:not(.played) .claim.leaning { transform: none; box-shadow: var(--sh-card); }
.chain.played .claim.trigger { animation: press .5s ease both; }
@keyframes press { 0% { transform: none; } 35% { transform: translateY(3px); box-shadow: var(--sh-key-down); } 100% { transform: none; } }

.ranked { display: grid; grid-template-columns: 3.2rem minmax(0, 1fr); gap: 8px; align-items: start; }
.rank { font-weight: 300; font-size: 44px; line-height: 1; letter-spacing: -.02em; color: var(--ink); }
.ranked .body { display: flex; flex-direction: column; gap: 8px; }
.lead-item { color: var(--ink); }
.watch-row { display: flex; flex-direction: column; gap: 4px; padding: 12px 0; border-bottom: 1px dotted var(--faint); }
.watch-row:first-child { padding-top: 0; }
.watch-row:last-child { border-bottom: 0; padding-bottom: 0; }
.watch-row strong { font-weight: 500; color: var(--ink); }
footer { display: flex; flex-direction: column; gap: 8px; max-width: 44rem; }

/* Wide screens: the tree runs left to right, one column per step away from the trigger. */
@media (min-width: 1150px) {
  .tree .node { display: flex; align-items: flex-start; }
  .tree .claim { width: var(--w, 236px); flex: none; }
  .tree .kids { margin: 0 0 0 34px; position: relative; }
  .tree .kids::before { content: ""; position: absolute; left: -34px; top: 27px; width: 17px; border-top: 1px solid var(--faint); }
  .tree .kids > .node::before { left: -17px; width: 17px; }
  .tree .kids > .node::after { left: -17px; }
  .tree .kids > .node:first-child::after { top: 27px; }
  .tree .kids > .node:last-child::after { bottom: auto; height: 41px; }
  .tree .kids > .node:first-child:last-child::after { display: none; }
}
@media (max-width: 720px) {
  .stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .stat { font-size: 44px; }
  .key-row, .ov-row { grid-template-columns: minmax(0, 1fr); gap: 6px; }
  .kids { margin-left: 18px; }
}
@media (prefers-reduced-motion: reduce) {
  html { scroll-behavior: auto; }
  .claim, .claim h3 { transition: none; }
  .chain.played .claim.trigger { animation: none; }
}
"""

JS = """
(function () {
  var chains = document.querySelectorAll(".chain");
  function play(c) { c.classList.remove("played"); void c.offsetWidth; c.classList.add("played"); }
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.closest(".chain").classList.add("played"); io.unobserve(en.target); }
      });
    }, { rootMargin: "0px 0px -35% 0px" });
    chains.forEach(function (c) { io.observe(c.querySelector(".tree")); });
  } else {
    chains.forEach(function (c) { c.classList.add("played"); });
  }
  document.querySelectorAll(".push").forEach(function (b) {
    b.addEventListener("click", function () { play(b.closest(".chain")); });
  });
})();
"""


def build(data, log):
    chains = [prepare(c) for c in data["chains"]]
    chains.sort(key=lambda c: (-(c["fallen"] + c["leaning"]), c["title"]))
    nodes = [n for c in chains for n in c["nodes"]]
    fallen = sum(n["state"] == "fallen" for n in nodes)
    leaning = sum(n["state"] == "leaning" for n in nodes)
    unreported = sum(n["evidence"] != "Reported" for n in nodes)
    stats = [
        ("Chains traced", len(chains), ""),
        ("Claims now false", fallen, '<i class="dot bad"></i>'),
        ("Weakened or unsupported", leaning, '<i class="dot mid"></i>'),
        ("Links not yet reported", unreported, ""),
    ]
    stat_html = "\n".join(
        f'    <div class="card stat-card"><span class="label">{dot}{e(label)}</span><span class="stat">{n}</span></div>'
        for label, n, dot in stats)
    key = [
        ('<i class="sq"></i>', "Trigger", "The AI result that starts the chain, with how far it has been checked."),
        ('<i class="dot bad"></i>', "False", "The claim cannot be true if the trigger holds. Its card sinks into the page."),
        ('<i class="dot mid"></i>', "Weakened", "The claim has lost its proof or its main support, or is contested, but has not been shown false. Its card tilts. The label on the card says which."),
        ('<i class="dot ok"></i>', "Standing", "Something close to the trigger that people might expect to fall, and that has not."),
        ("", "Not yet reported", "The link follows from a published theorem or definition, and we found no source that states it."),
        ("", "Our inference", "The link is our own reasoning. It may be wrong, and it is dated so it can be checked later."),
    ]
    key_html = "\n".join(
        f'      <div class="key-row"><span class="key-name">{icon}{e(name)}</span><span>{e(text)}</span></div>'
        for icon, name, text in key)
    watch_html = "\n".join(
        f'      <div class="watch-row"><strong>{e(w["title"])}</strong><span>{e(w["note"])}</span><span class="small">{link(w["source"])}</span></div>'
        for w in data.get("watch", []))
    watch_section = f"""  <section>
    <h2>Results waiting to be traced</h2>
    <p class="note">AI results that contradict something, where the dependants have not been followed yet or the result itself is unchecked.</p>
    <div class="card">
{watch_html}
    </div>
  </section>

""" if watch_html else ""
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="description" content="When an AI system proves or finds something, other claims stop being true. {len(chains)} chains traced from the result to what it makes false and what loses its footing after that. Updated weekly.">
<title>Knock-on Ledger</title>
<script>document.documentElement.className = "js";</script>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow:wght@300;400;500&display=swap">
<style>
/* Style: Atlas 3D Simple (Oxano, styles/atlas-3d-simple.md). Two layers: the desk and the cards on it.
   A claim that still stands is a raised card. A false one sinks into the desk as a well. A weakened one tilts.
   Built by _build/chains.py from _build/chains.json and _build/weekly-log.json. Do not edit by hand. */{CSS}</style>
</head>
<body>
<div class="page">

  <header>
    <span class="label"><i class="dot ok"></i>AI Discovery Ledger. Checked {e(long_date(data['checked']))}</span>
    <h1>Knock-on Ledger</h1>
    <p class="intro">When an AI system proves or finds something, other claims that people relied on can stop being true. This page follows those chains: the result, what it makes false, and what loses its footing after that. Some links have been reported. Others follow from published work and nobody seems to have written them down.</p>
  </header>

  <section class="stats" aria-label="Summary">
{stat_html}
  </section>

  <section>
    <h2>All chains</h2>
    <p class="note">One row per chain. The square is the trigger and each group of dots is one step further from it.</p>
    <div class="card">
      {''.join(overview_row(c) for c in chains)}
    </div>
  </section>

  <section>
    <h2>How to read a chain</h2>
    <div class="card">
{key_html}
    </div>
  </section>

{week_html(log)}

{(chr(10) + chr(10)).join(chain_html(c) for c in chains)}

{watch_section}  <footer class="small">
    <p>A link is marked Reported only when the linked source states it. Links marked Not yet reported or Our inference are this page's own reading and should be treated as claims to check. Nothing is removed: if a trigger fails review, its chain stays and is marked.</p>
    <p>Compiled by <a href="https://f2n.co" target="_blank" rel="noopener">F2N</a> with Claude. Re-checked each Monday.</p>
  </footer>

</div>
<script>{JS}</script>
</body>
</html>
"""


def main():
    data_path, log_path, out_path = sys.argv[1:4]
    with open(data_path, encoding="utf-8") as f:
        data = json.load(f)
    with open(log_path, encoding="utf-8") as f:
        log = json.load(f)
    page = build(data, log)
    assert "—" not in page, "em dash in output"
    with open(out_path, "w", encoding="utf-8") as f:
        f.write(page)
    n = sum(len(c["nodes"]) for c in data["chains"])
    print(f"wrote {out_path}: {len(data['chains'])} chains, {n} links, {len(log)} weekly log rows")


if __name__ == "__main__":
    main()
