#!/usr/bin/env python3
"""Build ai-discovery-ledger.html from the ledger and weekly log.

    python3 -I _build/ledger.py _build/ledger.json _build/weekly-log.json ai-discovery-ledger.html

ledger.json: array of {field, discovery, verification, downstream, recheck, claim, date, checked, source}
weekly-log.json: array of {week (YYYY-MM-DD), rank, field, lead, other, source}; may be empty.
All text is escaped. Sources must be https links.
"""
import datetime
import html
import json
import re
import sys
from urllib.parse import urlparse

FIELDS = [
    "Mathematics", "Drug candidates", "Protein structure and design", "Genomics",
    "Medical imaging and screening", "Materials", "Chemistry and synthesis",
    "Weather and climate", "Chip and algorithm design", "Cybersecurity",
    "Fusion and plasma control", "Physics", "Astronomy", "Geoscience",
    "Neuroscience and connectomics", "Archaeology and ancient texts",
    "Animal communication and ecology", "Economics and social science",
]
STATUSES = [
    ("Independently verified", "ok", "Checked by people or tools outside the team that made the claim: a randomised trial, a formal proof checker, replication on other equipment, or operational use by an outside body."),
    ("Partly verified", "mid", "Peer reviewed or confirmed in part, with gaps: a small trial, a single lab, or independent tests that found limits."),
    ("Self-reported", "self", "The evidence comes from the organisation that made the claim."),
    ("Not yet tested", "wait", "A prediction whose test is still under way."),
    ("Disputed", "bad", "Outside researchers have challenged the claim, or it has not held up."),
]
DOT = {name: cls for name, cls, _ in STATUSES}
LEDGER_KEYS = {"field", "discovery", "verification", "downstream", "recheck", "claim", "date", "checked", "source"}
LOG_KEYS = {"week", "rank", "field", "lead", "other", "source"}


def e(text):
    return html.escape(str(text), quote=True)


def slug(text):
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def long_date(iso):
    d = datetime.date.fromisoformat(iso)
    return f"{d.day} {d.strftime('%B %Y')}"


def link(url):
    assert url.startswith("https://"), f"source is not an https link: {url}"
    host = urlparse(url).netloc
    host = host[4:] if host.startswith("www.") else host
    return f'<a href="{e(url)}" target="_blank" rel="noopener">{e(host)}</a>'


def badge(status):
    return f'<span class="badge"><i class="dot {DOT[status]}"></i>{e(status)}</span>'


def card(row):
    return f"""    <article class="card entry" data-status="{e(row['verification'])}">
      <div class="top">{badge(row['verification'])}<span class="label">{e(row['date'])}</span></div>
      <h3>{e(row['discovery'])}</h3>
      <div class="followed"><span class="label">What followed</span><p>{e(row['downstream'])}</p></div>
      <div class="pair">
        <div><span class="label">Original claim</span><p>{e(row['claim'])}</p></div>
        <div><span class="label">Watching for</span><p>{e(row['recheck'])}</p></div>
      </div>
      <p class="small">Source: {link(row['source'])}. Checked {e(long_date(row['checked']))}.</p>
    </article>"""


def week_section(log, ledger_fields):
    if not log:
        return """  <section>
    <h2>This week</h2>
    <div class="card"><p>The first weekly report has not run yet. The ledger below shows the starting position in each field.</p></div>
  </section>"""
    latest = max(r["week"] for r in log)
    rows = sorted((r for r in log if r["week"] == latest), key=lambda r: int(r["rank"]))
    cards = []
    for r in rows:
        other = f'\n        <p class="small">Also: {e(r["other"])}</p>' if r.get("other") else ""
        cards.append(f"""    <article class="card ranked">
      <div class="rank">{e(r['rank'])}</div>
      <div class="body">
        <span class="label">{e(r['field'])}</span>
        <p class="lead-item">{e(r['lead'])}</p>{other}
        <p class="small">Source: {link(r['source'])}</p>
      </div>
    </article>""")
    quiet = [f for f in ledger_fields if f not in {r["field"] for r in rows}]
    quiet_line = f'\n    <p class="small">Scanned with nothing to report: {e(", ".join(quiet))}.</p>' if quiet else ""
    earlier = sorted({r["week"] for r in log if r["week"] != latest}, reverse=True)
    return f"""  <section>
    <h2>Week of {e(long_date(latest))}</h2>
    <p class="note">The fields with the most significant development this week, ranked by how well evidenced it is and how much it changes the picture. At most seven are reported.</p>
{chr(10).join(cards)}{quiet_line}
  </section>""" + ("" if not earlier else f"""
  <!-- earlier weeks on record: {e(", ".join(earlier))} -->""")


def build(ledger, log):
    for row in ledger:
        assert set(row) == LEDGER_KEYS, f"unexpected ledger keys: {sorted(row)}"
        assert row["verification"] in DOT, f"unknown verification: {row['verification']}"
    for row in log:
        assert LOG_KEYS <= set(row), f"weekly log row is missing keys: {sorted(row)}"
    order = FIELDS + sorted({r["field"] for r in ledger} - set(FIELDS))
    fields = [f for f in order if any(r["field"] == f for r in ledger)]
    counts = {name: sum(r["verification"] == name for r in ledger) for name in DOT}
    checked = max(r["checked"] for r in ledger)

    stats = [
        ("Discoveries tracked", len(ledger), ""),
        ("Fields scanned", len(fields), ""),
        ("Independently verified", counts["Independently verified"], '<i class="dot ok"></i>'),
        ("Disputed", counts["Disputed"], '<i class="dot bad"></i>'),
    ]
    stat_html = "\n".join(
        f'    <div class="card stat-card"><span class="label">{dot}{e(label)}</span><span class="stat">{n}</span></div>'
        for label, n, dot in stats)

    key_html = "\n".join(
        f'      <div class="key-row"><span class="key-name"><i class="dot {cls}"></i>{e(name)}</span><span>{e(text)}</span></div>'
        for name, cls, text in STATUSES)

    status_buttons = '<button class="btn p" type="button" data-filter="">All</button>' + "".join(
        f'<button class="btn" type="button" data-filter="{e(name)}"><i class="dot {cls}"></i>{e(name)} <span class="n">{counts[name]}</span></button>'
        for name, cls, _ in STATUSES if counts[name])
    field_options = '<option value="">All fields</option>' + "".join(
        f'<option value="{e(slug(f))}">{e(f)}</option>' for f in fields)

    sections = []
    for f in fields:
        rows = [r for r in ledger if r["field"] == f]
        sections.append(f"""  <section class="field" id="{e(slug(f))}">
    <h2>{e(f)} <span class="count">{len(rows)}</span></h2>
{chr(10).join(card(r) for r in rows)}
  </section>""")

    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="description" content="What happened after an AI system found something: {len(ledger)} discoveries across {len(fields)} fields, each with its verification status and the effects that followed. Updated weekly.">
<title>AI Discovery Ledger</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow:wght@300;400;500&display=swap">
<style>
/* Style: Atlas 3D Simple (Oxano, styles/atlas-3d-simple.md). Two layers: the desk and the cards on it.
   Built by _build/ledger.py from _build/ledger.json and _build/weekly-log.json. Do not edit by hand. */
:root {{
  --desk: #f7f6f3; --card: #ffffff; --white: #fff; --well: #e9eaec;
  --ink: #1c1d1f; --body: #45484d; --muted: #6b6f76; --faint: #a4a8ae;
  --key: #27282a; --key-top: #3a3b3e; --lime: #c8f04a; --alert: #f0502e;
  --sh-card: 0 1px 0 #fff inset, 0 1px 2px rgba(20,22,26,.04), 0 10px 24px -8px rgba(20,22,26,.10);
  --sh-well: inset 0 1px 2px rgba(20,22,26,.08), inset 0 0 0 1px rgba(20,22,26,.03);
  --sh-key: inset 0 1px 0 rgba(255,255,255,.18), inset 0 -2px 4px rgba(0,0,0,.35), 0 1px 2px rgba(20,22,26,.25), 0 8px 16px -6px rgba(20,22,26,.35);
  --font: "Barlow", system-ui, "Helvetica Neue", Arial, sans-serif;
  color-scheme: light;
}}
* {{ box-sizing: border-box; }}
body {{
  margin: 0; background: var(--desk); color: var(--body);
  font: 400 17px/1.55 var(--font); -webkit-text-size-adjust: 100%;
  padding-block: 1.5rem 4rem;
  padding-left: max(16px, env(safe-area-inset-left, 0px));
  padding-right: max(16px, env(safe-area-inset-right, 0px));
}}
.page {{ max-width: 62rem; margin: 0 auto; display: flex; flex-direction: column; gap: 3rem; }}
header, section {{ display: flex; flex-direction: column; gap: 14px; min-width: 0; }}
header {{ padding-top: 1.5rem; gap: 1rem; }}
p {{ margin: 0; }}
h1 {{ margin: 0; font-weight: 300; letter-spacing: -.02em; color: var(--ink); font-size: clamp(2.5rem, 8vw, 4.4rem); line-height: 1.02; text-wrap: balance; }}
h2 {{ margin: 0; font-weight: 500; color: var(--ink); font-size: 1.35rem; line-height: 1.25; }}
h3 {{ margin: 0; font-weight: 500; color: var(--ink); font-size: 1.15rem; line-height: 1.3; text-wrap: balance; }}
.label {{ display: inline-flex; align-items: center; gap: 7px; font-size: 12px; letter-spacing: .08em; text-transform: uppercase; color: var(--muted); font-weight: 500; }}
.intro {{ font-size: 1.25rem; line-height: 1.45; font-weight: 300; color: var(--ink); max-width: 40rem; }}
.note {{ max-width: 41rem; }}
.small {{ font-size: .9rem; color: var(--muted); }}
a {{ color: var(--ink); text-decoration-color: var(--faint); text-underline-offset: 3px; overflow-wrap: anywhere; }}
.count, .n {{ color: var(--faint); font-weight: 400; }}
.count {{ margin-left: 4px; font-size: 1rem; }}

.dot {{ flex: none; display: inline-block; width: 10px; height: 10px; border-radius: 50%; }}
.dot.ok {{ background: var(--lime); box-shadow: inset 0 0 0 1px rgba(77,107,0,.45); }}
.dot.mid {{ border: 2px solid var(--ink); }}
.dot.self {{ border: 2px solid var(--faint); }}
.dot.wait {{ border: 2px dotted var(--ink); }}
.dot.bad {{ background: var(--alert); }}

.card {{ background: var(--card); border-radius: 18px; box-shadow: var(--sh-card); padding: 18px 20px; }}
.stats {{ display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; }}
.stat-card {{ display: flex; flex-direction: column; gap: 6px; }}
.stat {{ font-weight: 300; font-size: 54px; line-height: 1; letter-spacing: -.02em; color: var(--ink); }}

.key-row {{ display: grid; grid-template-columns: minmax(0, 3fr) minmax(0, 7fr); gap: 16px; padding: 10px 0; border-bottom: 1px dotted var(--faint); }}
.key-row:first-child {{ padding-top: 0; }}
.key-row:last-child {{ border-bottom: 0; padding-bottom: 0; }}
.key-name {{ display: flex; align-items: baseline; gap: 9px; color: var(--ink); font-weight: 500; }}

.filters {{ display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }}
.btn {{ display: inline-flex; align-items: center; gap: 8px; border: 0; border-radius: 999px; background: var(--white); color: var(--ink); box-shadow: var(--sh-card); padding: 8px 15px; font: 400 15px/1.2 var(--font); cursor: pointer; }}
.btn.p {{ background: linear-gradient(180deg, var(--key-top), var(--key)); color: #fff; box-shadow: var(--sh-key); }}
.btn.p .n {{ color: rgba(255,255,255,.6); }}
.in {{ background: var(--well); border: 0; border-radius: 12px; box-shadow: var(--sh-well); padding: 9px 12px; font: 400 15px/1.2 var(--font); color: var(--ink); max-width: 100%; }}
.btn:focus-visible, .in:focus-visible, a:focus-visible {{ outline: 2px solid var(--ink); outline-offset: 2px; }}

.entry {{ display: flex; flex-direction: column; gap: 14px; }}
.top {{ display: flex; justify-content: space-between; align-items: center; gap: 12px; }}
.badge {{ display: inline-flex; align-items: center; gap: 8px; background: var(--white); border-radius: 999px; box-shadow: var(--sh-card); color: var(--ink); padding: 5px 12px 5px 10px; font-size: 14px; }}
.followed, .pair > div {{ display: flex; flex-direction: column; gap: 4px; min-width: 0; }}
.followed p {{ color: var(--ink); }}
.pair {{ display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 20px; padding-top: 14px; border-top: 1px dotted var(--faint); }}
.pair p {{ font-size: .97rem; }}

.ranked {{ display: grid; grid-template-columns: 3.2rem minmax(0, 1fr); gap: 8px; align-items: start; }}
.rank {{ font-weight: 300; font-size: 44px; line-height: 1; letter-spacing: -.02em; color: var(--ink); }}
.ranked .body {{ display: flex; flex-direction: column; gap: 8px; }}
.lead-item {{ color: var(--ink); }}

footer {{ display: flex; flex-direction: column; gap: 8px; max-width: 41rem; }}
[hidden] {{ display: none !important; }}
@media (max-width: 720px) {{
  .stats {{ grid-template-columns: repeat(2, minmax(0, 1fr)); }}
  .stat {{ font-size: 44px; }}
  .pair, .key-row {{ grid-template-columns: minmax(0, 1fr); gap: 12px; }}
  .key-row {{ gap: 4px; }}
}}
</style>
</head>
<body>
<div class="page">

  <header>
    <span class="label"><i class="dot ok"></i>Updated weekly. Last checked {e(long_date(checked))}</span>
    <h1>AI Discovery Ledger</h1>
    <p class="intro">A record of what happened after an AI system found something. Each entry gives the original claim, how far it has been checked by anyone else, and what has followed from it since: trials started, methods adopted by agencies, replications, disputes.</p>
  </header>

  <section class="stats" aria-label="Summary">
{stat_html}
  </section>

{week_section(log, fields)}

  <section>
    <h2>How entries are rated</h2>
    <div class="card">
{key_html}
    </div>
  </section>

  <section>
    <h2>The ledger</h2>
    <div class="filters">
      {status_buttons}
      <select class="in" id="field-filter" aria-label="Field">{field_options}</select>
    </div>
    <p class="small" id="shown" aria-live="polite">Showing all {len(ledger)} entries.</p>
  </section>

{chr(10).join(chr(10) + s for s in sections).lstrip(chr(10))}

  <footer class="small">
    <p>A follow-on effect is recorded only when a source ties it to the AI result. Negative outcomes are recorded the same way as positive ones, and entries are never removed: a claim that fails is marked Disputed.</p>
    <p>Some entries rest on a single source, which is linked on the card. Compiled by <a href="https://f2n.co" target="_blank" rel="noopener">F2N</a> with Claude. All {len(fields)} fields are scanned each Monday.</p>
  </footer>

</div>
<script>
(function () {{
  var status = "", field = "";
  var buttons = document.querySelectorAll("[data-filter]");
  var select = document.getElementById("field-filter");
  var shown = document.getElementById("shown");
  function apply() {{
    var total = 0;
    document.querySelectorAll("section.field").forEach(function (sec) {{
      var n = 0;
      sec.querySelectorAll(".entry").forEach(function (card) {{
        var ok = (!status || card.dataset.status === status) && (!field || sec.id === field);
        card.hidden = !ok;
        if (ok) n++;
      }});
      sec.hidden = n === 0;
      total += n;
    }});
    shown.textContent = total === 0 ? "No entries match." : "Showing " + total + (total === 1 ? " entry." : " entries.");
  }}
  buttons.forEach(function (b) {{
    b.addEventListener("click", function () {{
      status = b.dataset.filter;
      buttons.forEach(function (x) {{ x.classList.toggle("p", x === b); }});
      apply();
    }});
  }});
  select.addEventListener("change", function () {{ field = select.value; apply(); }});
}})();
</script>
</body>
</html>
"""


def main():
    ledger_path, log_path, out_path = sys.argv[1:4]
    with open(ledger_path, encoding="utf-8") as f:
        ledger = json.load(f)
    with open(log_path, encoding="utf-8") as f:
        log = json.load(f)
    page = build(ledger, log)
    assert "—" not in page, "em dash in output"
    with open(out_path, "w", encoding="utf-8") as f:
        f.write(page)
    print(f"wrote {out_path}: {len(ledger)} entries, {len(log)} weekly log rows")


if __name__ == "__main__":
    main()
