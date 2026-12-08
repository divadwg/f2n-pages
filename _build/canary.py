"""Build crypto-break-canary-watch.html from the Crypto Break Canary Watch dashboard.

Usage: python3 _build/canary.py signals.json events.json dashboard-index.html crypto-break-canary-watch.html

signals.json and events.json are the dashboard's two data files; dashboard-index.html is the text of its
files/index.html document. All text from the data is HTML-escaped. Fails loudly if the dashboard markup changes.
"""
import json, sys, re, html, datetime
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
# strip dashboard-only attributes
body = re.sub(r' data-(?:draw|source|field|row|where|family)="[^"]*"', '', body).replace(' class="dash-skeleton"', '')
body = body.replace('<h3 style="margin:0;font-size:1rem;font-weight:500">', '<h3>')
note = ' This page is republished from the dashboard each morning.'
assert 'The ratings are judgement, not measurement.</p>' in body
body = body.replace('The ratings are judgement, not measurement.</p>', 'The ratings are judgement, not measurement.' + note + '</p>')
assert 'data-' not in body and '—' not in body, re.findall(r'.{40}(?:data-|—).{40}', body)[:5]

css = ''':root {
  --bg: #f6f5f8;
  --surface: #ffffff;
  --fg: #1c1a22;
  --muted: #5f5a6b;
  --rule: #dcd9e3;
  --accent: #a3195b;
  --accent-soft: #f6e4ed;
  --ok: #1d7a4c; --warn: #9a6200; --bad: #c22b2b;
  --font-body: "Barlow", "Helvetica Neue", Arial, sans-serif;
  --font-label: "Barlow Semi Condensed", "Barlow", "Arial Narrow", Arial, sans-serif;
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
    --bg: #15131a; --surface: #1d1a24; --fg: #ece9f2; --muted: #a39db1;
    --rule: #2e2a38; --accent: #ff7ab0; --accent-soft: #33192a;
    --ok: #5fcf95; --warn: #e8b04a; --bad: #ff7b72;
    color-scheme: dark;
  }
}
:root[data-theme="dark"] {
  --bg: #15131a; --surface: #1d1a24; --fg: #ece9f2; --muted: #a39db1;
  --rule: #2e2a38; --accent: #ff7ab0; --accent-soft: #33192a;
    --ok: #5fcf95; --warn: #e8b04a; --bad: #ff7b72;
  color-scheme: dark;
}
body {
  margin: 0;
  background: var(--bg);
  color: var(--fg);
  font-family: var(--font-body);
  font-size: 17px;
  line-height: 1.6;
  padding-block: 2.5rem 4rem;
  padding-left: max(16px, env(safe-area-inset-left, 0px));
  padding-right: max(16px, env(safe-area-inset-right, 0px));
}
.cw { max-width: 68rem; margin: 0 auto; display: flex; flex-direction: column; gap: 2.75rem; }
.cw h1 { font-size: clamp(2rem, 6vw, 3rem); line-height: 1.08; font-weight: 700; letter-spacing: -0.01em; margin: 0; text-wrap: balance; }
.cw h2 { font-size: 1.55rem; line-height: 1.2; font-weight: 700; margin: 0; text-wrap: balance; }
.cw h3 { font-size: 1.12rem; line-height: 1.3; font-weight: 600; margin: 0; text-wrap: balance; }
.cw p { margin: 0; }
a { color: var(--accent); text-decoration-thickness: 1px; text-underline-offset: 2px; }
a:focus-visible, summary:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; border-radius: 2px; }
.cw-intro { display: flex; flex-direction: column; gap: 0.8rem; max-width: 41rem; }
.cw-eyebrow, .cw-cat, .cw-k, .cw-k2, .cw-grp {
  font-family: var(--font-label); font-weight: 600; letter-spacing: 0.07em; text-transform: uppercase;
}
.cw-eyebrow { font-size: 0.82rem; letter-spacing: 0.09em; color: var(--accent); }
.cw-take { font-size: 1.3rem; line-height: 1.4; }
.cw-take b, .cw-num, time { font-variant-numeric: tabular-nums; }
.cw-verdict { font-size: 1.05rem; }
.cw-muted { color: var(--muted); }
.cw-err { color: var(--bad); }
.cw-tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(160px, 100%), 1fr)); gap: 1rem; }
.cw-tile, .cw-card, .cw-famcard, .cw-chartbox {
  background: var(--surface); border: 1px solid var(--rule); border-radius: 6px;
  display: flex; flex-direction: column; min-width: 0;
}
.cw-tile { padding: 1.1rem 1.2rem; gap: 0.3rem; }
.cw-num { font-size: 2.6rem; font-weight: 700; line-height: 1; }
.cw-lbl { font-weight: 600; }
.cw-sub { font-size: 0.92rem; color: var(--muted); line-height: 1.4; }
.cw-dot { display: inline-block; width: 9px; height: 9px; border-radius: 50%; margin-right: 7px; vertical-align: 1px; }
.cw-dot.calm { background: var(--ok); }
.cw-dot.watch { background: var(--warn); }
.cw-dot.alarm { background: var(--bad); }
.cw-section { display: flex; flex-direction: column; gap: 1.1rem; min-width: 0; scroll-margin-top: 1rem; }
.cw-section > .cw-muted { max-width: 41rem; }
.cw-fams { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(260px, 100%), 1fr)); gap: 1rem; }
.cw-famcard { padding: 1rem 1.2rem; gap: 0.5rem; color: inherit; text-decoration: none; }
.cw-famcard:hover { border-color: var(--accent); }
.cw-famcard p { font-size: 0.97rem; line-height: 1.45; }
.cw-famhead { display: flex; justify-content: space-between; align-items: center; gap: 0.6rem; flex-wrap: wrap; }
.cw-famname { font-weight: 700; font-size: 1.12rem; }
.cw-k2 { display: block; font-size: 0.74rem; color: var(--muted); }
.cw-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(300px, 100%), 1fr)); gap: 1rem; }
.cw-card { padding: 1.2rem; gap: 0.55rem; }
.cw-card p { font-size: 0.97rem; line-height: 1.5; overflow-wrap: break-word; }
.cw-card-top { display: flex; justify-content: space-between; align-items: center; gap: 0.6rem; flex-wrap: wrap; }
.cw-chip { display: inline-flex; align-items: center; gap: 6px; font-size: 0.85rem; font-weight: 600; padding: 1px 10px; border-radius: 999px; border: 1px solid currentColor; }
.cw-chip::before { content: ""; width: 8px; height: 8px; border-radius: 50%; background: currentColor; }
.cw-chip.calm { color: var(--ok); }
.cw-chip.watch { color: var(--warn); }
.cw-chip.alarm { color: var(--bad); }
.cw-cat { font-size: 0.76rem; color: var(--muted); }
.cw-card p.cw-k { font-size: 0.74rem; color: var(--muted); margin-top: 0.35rem; }
.cw-card p.cw-src { font-size: 0.88rem; color: var(--muted); margin-top: auto; padding-top: 0.7rem; border-top: 1px solid var(--rule); }
.cw-src a { color: inherit; }
.cw-chartbox { padding: 1.2rem; gap: 0.4rem; }
.cw-tl { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
.cw-tl li { display: grid; grid-template-columns: 4.6em minmax(0, 1fr); gap: 0.75rem; padding: 0.65rem 0; border-bottom: 1px solid var(--rule); }
.cw-tl li:last-child { border-bottom: 0; }
.cw-tl time { font-size: 0.9rem; color: var(--muted); padding-top: 1px; }
.cw-ev { line-height: 1.45; min-width: 0; }
.cw-grp { font-size: 0.74rem; color: var(--muted); margin-left: 8px; white-space: nowrap; }
.cw-explain { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(260px, 100%), 1fr)); gap: 1.5rem; }
.cw-explain div { display: flex; flex-direction: column; gap: 0.35rem; min-width: 0; }
.cw-explain p { font-size: 0.99rem; line-height: 1.55; }
.cw details { border-top: 1px solid var(--rule); padding-top: 1rem; }
.cw summary { cursor: pointer; font-weight: 600; }
.cw details p { margin-top: 0.7rem; line-height: 1.55; max-width: 41rem; }
'''
page = '''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="Action-only warning signs of a quiet AI-led break in RSA, elliptic curves, lattices or hashes and ciphers, as read on %s.">
<title>Crypto Break Canary Watch</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow:ital,wght@0,400;0,500;0,600;0,700;1,400&family=Barlow+Semi+Condensed:wght@500;600&display=swap">
<style>
/* Layout: intro in one reading column; signal cards in an auto-fill grid that drops to one column on phones. */
%s</style>
</head>
<body>
%s
</body>
</html>
''' % (tally['latest'], css, body)
open(out, 'w').write(page)
print(tally, keep, len(page))
