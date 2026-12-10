"""Build crypto-break-canary-watch.html from the Crypto Break Canary Watch dashboard.

Usage: python3 _build/canary.py signals.json events.json dashboard-index.html crypto-break-canary-watch.html

signals.json and events.json are the dashboard's two data files; dashboard-index.html is the text of its
files/index.html document. All text from the data is HTML-escaped. Fails loudly if the dashboard markup changes.

The "What's new" section compares today's data with the previous check. The previous check is read from a JSON
block (id="cw-state") inside the existing output file, so the output file is the only state. Running twice on
the same day gives the same page.
"""
import json, sys, re, html, datetime, hashlib, os
signals, events, raw, out = sys.argv[1:5]
S = json.load(open(signals))
EV = json.load(open(events))
if isinstance(S, dict): S = S['rows']
if isinstance(EV, dict): EV = EV['rows']
src = open(raw).read()
body = src[src.index('<div class="cw">'):src.index('<script>')].strip()
e = html.escape
LABEL = {'calm': 'Calm', 'watch': 'Watch', 'alarm': 'Alarm'}
RANK = {'calm': 0, 'watch': 1, 'alarm': 2}
FAM = {'rsa': 'RSA', 'ecc': 'Elliptic curves', 'lattice': 'Lattices', 'symmetric': 'Hashes and ciphers', 'any': 'Any family'}
def dt(s, f): 
    x = datetime.date.fromisoformat(s); return f.replace('%-d', str(x.day)) and x.strftime(f.replace('%-d', str(x.day)))
n = {k: sum(1 for r in S if r['status'] == k) for k in LABEL}
latest = max(r['checked'] for r in S)
tally = dict(n, total=len(S), latest=dt(latest, '%-d %B %Y'))

def fill_span(m):
    return m.group(1) + e(str(tally[m.group(2)])) + m.group(3)
# tally numbers and latest date
body = re.sub(r'(<(?:b|span)[^>]*data-source="tally" data-field="(\w+)"[^>]*>)—(</(?:b|span)>)', fill_span, body)
assert 'data-source="tally"' in body and '>—<' not in re.sub(r'data-source="families"[^>]*>—<', '', body)
# family chips
def fam_chip(m):
    f = m.group(1); rows = [r for r in S if r['family'] == f]
    w = max((r['status'] for r in rows), key=lambda s: RANK[s]) if rows else 'calm'
    return '<span class="cw-chip %s">%s</span>' % (w, LABEL[w])
body, c = re.subn(r'<span data-draw="fam" data-family="(\w+)"[^>]*>—</span>', fam_chip, body); assert c == 5
# cards
def cards(m):
    f = m.group(1); o = []
    for r in sorted((r for r in S if r['family'] == f), key=lambda r: float(r['order'])):
        url = str(r.get('source_url') or '')
        s = ('<a href="%s" target="_blank" rel="noopener">%s</a>' % (e(url, True), e(r['source_name']))) if re.match(r'https?://', url) else '<span>%s</span>' % e(r['source_name'])
        o.append('''<article class="cw-card" id="sig-%s">
        <div class="cw-card-top"><span class="cw-chip %s">%s</span><span class="cw-cat">%s</span></div>
        <h3>%s</h3>
        <p class="cw-k">Latest reading</p><p>%s</p>
        <p class="cw-k">What it means</p><p>%s</p>
        <p class="cw-k">It would be alarming if</p><p>%s</p>
        <p class="cw-src">%s · checked %s</p>
      </article>''' % (e(r['id'], True), e(r['status'], True), e(LABEL.get(r['status'], r['status'])), e(r['category']), e(r['signal']), e(r['reading']), e(r['meaning']), e(r['alarm_if']), s, dt(r['checked'], '%-d %b %Y')))
    return '<div class="cw-cards">\n      ' + '\n      '.join(o) + '\n    </div>'
body, c = re.subn(r'<div class="cw-cards" data-draw="cards" data-family="(\w+)" data-source="signals"></div>', cards, body); assert c == 5
# timeline
li = []
for r in sorted(EV, key=lambda r: r['date'], reverse=True):
    li.append('<li><time datetime="%s">%s</time><div class="cw-ev"><i class="cw-dot %s" role="img" aria-label="%s"></i><span>%s</span><span class="cw-grp">%s</span></div></li>' % (e(r['date'], True), dt(r['date'], '%-d %b'), e(r['status'], True), e(LABEL.get(r['status'], r['status'])), e(r['event']), e(FAM.get(r['family'], r['family']))))
body, c = re.subn(r'<ul class="cw-tl"[^>]*></ul>', lambda m: '<ul class="cw-tl">\n      ' + '\n      '.join(li) + '\n    </ul>', body); assert c == 1
# verdict
body = body.replace('<span data-draw="verdict"></span>\n', '')
keep = 'some' if n['alarm'] > 0 else 'none'
drop = 'none' if keep == 'some' else 'some'
body, c = re.subn(r'\s*<p class="cw-verdict[^"]*" data-verdict="%s"[^>]*>.*?</p>' % drop, '', body, flags=re.S); assert c == 1
body = body.replace(' data-verdict="%s" hidden' % keep, '').replace(' data-verdict="%s"' % keep, '')
# what's new: diff against the previous check, kept in the existing output file
def hx(s): return hashlib.sha1(s.encode()).hexdigest()[:12]
cur = {'date': latest,
       'signals': {r['id']: {'name': r['signal'], 'status': r['status'], 'h': hx(r['reading'])} for r in S},
       'events': [hx(r['date'] + '|' + r['event']) for r in EV]}
old = open(out).read() if os.path.exists(out) else ''
m = re.search(r'<script type="application/json" id="cw-state">(.*?)</script>', old, re.S)
if m:
    st = json.loads(m.group(1))
elif old:
    # page from before this section existed: read the previous check from its markup
    d = datetime.datetime.strptime(re.search(r'last checked <span>([^<]+)</span>', old).group(1), '%d %B %Y').date().isoformat()
    sg = {i: {'name': html.unescape(nm), 'status': stt, 'h': hx(html.unescape(rd))} for i, stt, nm, rd in re.findall(
        r'<article class="cw-card" id="sig-([^"]+)">\s*<div class="cw-card-top"><span class="cw-chip (\w+)">.*?<h3>(.*?)</h3>\s*<p class="cw-k">Latest reading</p><p>(.*?)</p>', old, re.S)}
    ev = [hx(dd + '|' + html.unescape(t)) for dd, t in re.findall(r'<li><time datetime="([^"]+)">.*?</i><span>(.*?)</span>', old, re.S)]
    assert sg and ev
    st = {'prev': None, 'cur': {'date': d, 'signals': sg, 'events': ev}, 'log': []}
else:
    st = {'prev': None, 'cur': None, 'log': []}
assert not st['cur'] or st['cur']['date'] <= latest, 'existing page is newer than the data'
base = st['prev'] if st['cur'] and st['cur']['date'] == latest else st['cur']
log = [x for x in st['log'] if x['date'] != latest]
if base:
    b = base['signals']; c = cur['signals']
    ent = {'date': latest,
           'ratings': [{'id': i, 'name': c[i]['name'], 'from': b[i]['status'], 'to': c[i]['status']} for i in c if i in b and b[i]['status'] != c[i]['status']],
           'added': [{'id': i, 'name': c[i]['name'], 'status': c[i]['status']} for i in c if i not in b],
           'removed': [b[i]['name'] for i in b if i not in c],
           'readings': [{'id': i, 'name': c[i]['name']} for i in c if i in b and b[i]['status'] == c[i]['status'] and b[i]['h'] != c[i]['h']],
           'events': [{'date': r['date'], 'status': r['status'], 'event': r['event'], 'family': r['family']} for r in sorted(EV, key=lambda r: r['date'], reverse=True) if hx(r['date'] + '|' + r['event']) not in base['events']]}
    if any(ent[k] for k in ('ratings', 'added', 'removed', 'readings', 'events')): log.append(ent)
log = sorted(log, key=lambda x: x['date'], reverse=True)[:30]
state = {'prev': base, 'cur': cur, 'log': log}
ids = set(cur['signals'])
def sig(x): return ('<a href="#sig-%s">%s</a>' % (e(x['id'], True), e(x['name']))) if x['id'] in ids else e(x['name'])
def dot(s): return '<i class="cw-dot %s" role="img" aria-label="%s"></i>' % (e(s, True), e(LABEL.get(s, s)))
def entry(x):
    o = []
    for r in x['ratings']: o.append('<li>%s<b>Rating changed:</b> %s moved from %s to %s</li>' % (dot(r['to']), sig(r), e(LABEL.get(r['from'], r['from'])), e(LABEL.get(r['to'], r['to']))))
    for r in x['added']: o.append('<li>%s<b>New sign:</b> %s</li>' % (dot(r['status']), sig(r)))
    for r in x['removed']: o.append('<li><b>Sign removed:</b> %s</li>' % e(r))
    for r in x['events']: o.append('<li>%s<b>New action:</b> %s (%s)<span class="cw-grp">%s</span></li>' % (dot(r['status']), e(r['event']), dt(r['date'], '%-d %b'), e(FAM.get(r['family'], r['family']))))
    if x['readings']: o.append('<li><b>%s updated, rating unchanged:</b> %s</li>' % ('Reading' if len(x['readings']) == 1 else 'Readings', '; '.join(sig(r) for r in x['readings'])))
    return '<li><time datetime="%s">%s</time><ul class="cw-chg">%s</ul></li>' % (e(x['date'], True), dt(x['date'], '%-d %b'), ''.join(o))
rows = [entry(x) for x in log]
if base and not (log and log[0]['date'] == latest):
    rows.insert(0, '<li><time datetime="%s">%s</time><div class="cw-ev cw-muted">No changes since the previous check.</div></li>' % (latest, dt(latest, '%-d %b')))
def tl(r): return ('\n    <ul class="cw-tl">\n      ' + '\n      '.join(r) + '\n    </ul>') if r else ''
new = '''<section class="cw-section" id="whats-new">
    <h2>What's new</h2>
    <p class="cw-muted">%s</p>%s
  </section>

  ''' % ('What changed at the most recent daily check. Earlier checks are folded away below.' if rows else 'Changes will be listed here from the next daily check.',
         tl(rows[:1]) + (('\n    <details class="cw-more"><summary>Show earlier checks (%d)</summary>' % len(rows[1:]) + tl(rows[1:]) + '\n    </details>') if rows[1:] else ''))
anchor = re.findall(r'<section class="cw-tiles"[^>]*>', body); assert len(anchor) == 1
body = body.replace(anchor[0], new + anchor[0])
# strip dashboard-only attributes
body = re.sub(r' data-(?:draw|source|field|row|where|family)="[^"]*"', '', body).replace(' class="dash-skeleton"', '')
body = body.replace('<h3 style="margin:0;font-size:1rem;font-weight:500">', '<h3>')
note = ' This page is republished from the dashboard each morning.'
assert 'The ratings are judgement, not measurement.</p>' in body
body = body.replace('The ratings are judgement, not measurement.</p>', 'The ratings are judgement, not measurement.' + note + '</p>')
assert 'data-' not in body and '—' not in body, re.findall(r'.{40}(?:data-|—).{40}', body)[:5]

css = ''':root {
  --desk: #dfe0e3; --shell: #e8e9eb; --tray: #f1f2f3; --card: #fbfbfc; --white: #fff; --well: #e9eaec; --line: #e2e3e6;
  --ink: #1c1d1f; --body: #45484d; --muted: #6b6f76; --faint: #a4a8ae; --key: #27282a; --key-top: #3a3b3e;
  --lime: #c8f04a; --lime-deep: #4d6b00; --alert: #f0502e; --alert-deep: #c23a1c;
  --sh-card: 0 1px 0 #fff inset, 0 1px 2px rgba(20,22,26,.04), 0 10px 24px -8px rgba(20,22,26,.10);
  --sh-shell: 0 1px 0 #fff inset, 0 30px 60px -20px rgba(20,22,26,.25);
  --sh-key: inset 0 1px 0 rgba(255,255,255,.18), inset 0 -2px 4px rgba(0,0,0,.35), 0 1px 2px rgba(20,22,26,.25), 0 8px 16px -6px rgba(20,22,26,.35);
  --font-body: "Outfit", system-ui, "Helvetica Neue", Arial, sans-serif;
  --font-label: "JetBrains Mono", ui-monospace, "SF Mono", Menlo, Consolas, monospace;
  color-scheme: light;
}
/* Atlas 3D: four layers back to front. Desk (body), shell (.cw), tray (each section), card. */
body {
  margin: 0;
  background: linear-gradient(180deg, #e9eaec, var(--desk)) fixed;
  color: var(--body);
  font-family: var(--font-body);
  font-size: 16px;
  line-height: 1.5;
  padding-block: 14px 3rem;
  padding-left: max(14px, env(safe-area-inset-left, 0px));
  padding-right: max(14px, env(safe-area-inset-right, 0px));
}
.cw { max-width: 70rem; margin: 0 auto; display: flex; flex-direction: column; gap: 10px;
  background: var(--shell); border-radius: 28px; box-shadow: var(--sh-shell); padding: 10px; }
.cw h1 { font-size: clamp(2.1rem, 6.5vw, 3.4rem); line-height: 1.05; font-weight: 300; letter-spacing: -0.035em; color: var(--ink); margin: 0; text-wrap: balance; }
.cw h2 { font-size: 1.35rem; line-height: 1.2; font-weight: 500; letter-spacing: -0.01em; color: var(--ink); margin: 0; text-wrap: balance; }
.cw h3 { font-size: 1.05rem; line-height: 1.3; font-weight: 500; color: var(--ink); margin: 0; text-wrap: balance; }
.cw p { margin: 0; }
a { color: var(--ink); text-decoration-color: var(--faint); text-decoration-thickness: 1px; text-underline-offset: 3px; }
a:hover { text-decoration-color: var(--ink); }
a:focus-visible, summary:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
.cw-intro { display: flex; flex-direction: column; gap: 0.8rem; max-width: 44rem; padding: 1.4rem 1rem 1.2rem; }
.cw-eyebrow, .cw-cat, .cw-k, .cw-k2, .cw-grp, .cw-tl time, .cw summary {
  font-family: var(--font-label); font-weight: 500; letter-spacing: 0.14em; text-transform: uppercase; font-size: 0.66rem; color: var(--muted);
}
.cw-eyebrow { line-height: 1.7; }
.cw-eyebrow::before { content: ""; display: inline-block; width: 8px; height: 8px; margin-right: 10px; border-radius: 50%; background: var(--lime); box-shadow: 0 0 0 3px rgba(200,240,74,.35); }
.cw-take { font-size: 1.3rem; line-height: 1.4; font-weight: 300; color: var(--ink); }
.cw-take b { font-weight: 500; }
.cw-take b, .cw-num, time { font-variant-numeric: tabular-nums; }
.cw-verdict { font-size: 1rem; }
.cw-verdict.cw-err, .cw-err { color: var(--alert-deep); }
.cw-muted { color: var(--muted); }
/* trays */
.cw-section, .cw-tiles, .cw-chartbox, .cw > details {
  background: var(--tray); border-radius: 22px; padding: 14px; min-width: 0; scroll-margin-top: 1rem;
}
.cw-section, .cw-chartbox { display: flex; flex-direction: column; gap: 12px; }
.cw-section > h2, .cw-chartbox > h2, .cw-chartbox > h3 { padding: 6px 6px 0; }
.cw-section > p, .cw-chartbox > p { padding: 0 6px; max-width: 44rem; font-size: 0.95rem; }
/* cards */
.cw-tile, .cw-card, .cw-famcard, .cw-explain > div, .cw-tl {
  background: var(--card); border-radius: 18px; box-shadow: var(--sh-card);
  display: flex; flex-direction: column; min-width: 0;
}
.cw-tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(160px, 100%), 1fr)); gap: 10px; }
.cw-tile { padding: 1rem 1.15rem 1.1rem; gap: 0.35rem; }
.cw-num { font-size: 3.4rem; font-weight: 300; letter-spacing: -0.04em; line-height: 1; color: var(--ink); }
.cw-lbl { font-family: var(--font-label); font-size: 0.7rem; letter-spacing: 0.14em; text-transform: uppercase; font-weight: 500; color: var(--ink); }
.cw-sub { font-size: 0.9rem; color: var(--muted); line-height: 1.4; }
/* signals: lime is calm, a hollow ring is watch, red-orange is alarm */
.cw-dot { display: inline-block; box-sizing: border-box; width: 10px; height: 10px; border-radius: 50%; margin-right: 8px; vertical-align: -1px; }
.cw-dot.calm { background: var(--lime); box-shadow: inset 0 0 0 1px rgba(77,107,0,.45); }
.cw-dot.watch { border: 2px solid var(--ink); }
.cw-dot.alarm { background: var(--alert); }
.cw-chip { display: inline-flex; align-items: center; gap: 7px; font-family: var(--font-label); font-size: 0.66rem; letter-spacing: 0.14em; text-transform: uppercase; font-weight: 500;
  padding: 4px 11px; border-radius: 999px; background: var(--white); color: var(--ink); box-shadow: var(--sh-card); white-space: nowrap; }
.cw-chip::before { content: ""; box-sizing: border-box; width: 8px; height: 8px; border-radius: 50%; }
.cw-chip.calm { background: var(--lime); }
.cw-chip.calm::before { background: var(--ink); }
.cw-chip.watch::before { border: 2px solid var(--ink); }
.cw-chip.alarm { color: var(--alert-deep); }
.cw-chip.alarm::before { background: var(--alert); }
.cw-fams { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(260px, 100%), 1fr)); gap: 10px; }
.cw-famcard { padding: 1rem 1.15rem; gap: 0.5rem; color: inherit; text-decoration: none; transition: transform .15s ease; }
.cw-famcard:hover { transform: translateY(-2px); }
.cw-famcard p { font-size: 0.95rem; line-height: 1.45; }
.cw-famhead { display: flex; justify-content: space-between; align-items: center; gap: 0.6rem; flex-wrap: wrap; }
.cw-famname { font-weight: 500; font-size: 1.1rem; color: var(--ink); }
.cw-k2 { display: block; margin-bottom: 1px; }
.cw-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(300px, 100%), 1fr)); gap: 10px; }
.cw-card { padding: 1.1rem 1.15rem; gap: 0.5rem; }
.cw-card p { font-size: 0.95rem; line-height: 1.5; overflow-wrap: break-word; }
.cw-card-top { display: flex; justify-content: space-between; align-items: center; gap: 0.6rem; flex-wrap: wrap; margin-bottom: 0.2rem; }
.cw-card p.cw-k { font-size: 0.66rem; margin-top: 0.4rem; }
.cw-card p.cw-src { font-size: 0.85rem; color: var(--muted); margin-top: auto; padding-top: 0.75rem; border-top: 1px dotted var(--faint); }
.cw-src a { color: inherit; }
.cw-tl { list-style: none; margin: 0; padding: 4px 16px; }
.cw-tl > li { display: grid; grid-template-columns: 4.6em minmax(0, 1fr); gap: 0.75rem; padding: 0.7rem 0; border-bottom: 1px dotted var(--faint); }
.cw-tl > li:last-child { border-bottom: 0; }
.cw-tl time { padding-top: 4px; }
.cw-ev { line-height: 1.45; min-width: 0; }
.cw-grp { margin-left: 8px; white-space: nowrap; }
.cw-chg { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.45rem; min-width: 0; line-height: 1.45; }
.cw-chg b { font-weight: 500; color: var(--ink); }
.cw-explain { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(260px, 100%), 1fr)); gap: 10px; }
.cw-explain > div { padding: 1rem 1.15rem; gap: 0.4rem; }
.cw-explain p { font-size: 0.95rem; line-height: 1.55; }
/* summaries are raised white keys; the one at the foot is the charcoal key */
.cw summary { cursor: pointer; display: inline-flex; align-items: center; gap: 8px; list-style: none; color: var(--ink);
  background: var(--white); border-radius: 999px; box-shadow: var(--sh-card); padding: 8px 15px; }
.cw summary::-webkit-details-marker { display: none; }
.cw summary::before { content: "+"; font-size: 0.9rem; line-height: 1; letter-spacing: 0; }
.cw details[open] > summary::before { content: "\\2212"; }
.cw details.cw-more { display: flex; flex-direction: column; align-items: flex-start; }
.cw details.cw-more > summary { margin-left: 2px; }
.cw details.cw-more > .cw-tl { margin-top: 12px; width: 100%; box-sizing: border-box; }
.cw > details > summary { background: linear-gradient(180deg, var(--key-top), var(--key)); color: #fff; box-shadow: var(--sh-key); }
.cw > details p { margin: 0.9rem 6px 4px; line-height: 1.55; max-width: 44rem; font-size: 0.95rem; }
@media (max-width: 520px) {
  .cw { border-radius: 22px; padding: 8px; }
  .cw-section, .cw-tiles, .cw-chartbox, .cw > details { border-radius: 18px; padding: 10px; }
  .cw-tile, .cw-card, .cw-famcard, .cw-explain > div, .cw-tl { border-radius: 14px; }
  .cw-intro { padding: 1.1rem 0.6rem 1rem; }
  .cw-tl { padding: 2px 12px; }
  .cw-tl > li { grid-template-columns: 1fr; gap: 0.3rem; }
}
'''
page = '''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="Action-only warning signs of a quiet AI-led break in RSA, elliptic curves, lattices or hashes and ciphers, as read on %s.">
<title>Crypto Break Canary Watch</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600&family=JetBrains+Mono:wght@400;500&display=swap">
<style>
/* Style: Atlas 3D (Oxano). */
%s</style>
</head>
<body>
%s
<script type="application/json" id="cw-state">%s</script>
</body>
</html>
''' % (tally['latest'], css, body, json.dumps(state, separators=(',', ':')).replace('<', '\\u003c'))
open(out, 'w').write(page)
print(tally, keep, len(page))
