#!/usr/bin/env python3
"""Shared navigation for pages.f2n.co.

Reads _build/pages.json (slug, title, blurb for every public page) and writes:
  pages-nav.js  the bar and footer that every page loads, so each page links to the others
  index.html    the list of all pages, served at pages.f2n.co/
It also adds the one line that loads pages-nav.js to any listed page that lacks it.

    python3 -I _build/nav.py

A page that is not in pages.json is left alone and never linked (the password-protected
proposal page is kept out on purpose).
"""
import html
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TAG = '<script src="/pages-nav.js" defer></script>'

NAV_JS = r"""/* Built by _build/nav.py from _build/pages.json. Edit those, not this file. */
(function () {
  "use strict";
  var PAGES = __PAGES__;
  if (window.__f2nPagesNav || !document.body) return;
  window.__f2nPagesNav = true;

  var here = (location.pathname.replace(/\/+$/, "").replace(/\.html$/, "").split("/").pop() || "").toLowerCase();
  var others = PAGES.filter(function (p) { return p.slug !== here; });
  if (!others.length) return;

  /* Barlow, the one typeface of the Atlas 3D Simple style, if the page has not loaded it already. */
  if (!document.querySelector('link[href*="family=Barlow"]')) {
    var font = document.createElement("link");
    font.rel = "stylesheet";
    font.href = "https://fonts.googleapis.com/css2?family=Barlow:wght@400;500&display=swap";
    document.head.appendChild(font);
  }

  /* A page whose body already has side padding gets no extra gutter. */
  var pad = parseFloat(getComputedStyle(document.body).paddingLeft) >= 8 ? "0px" : "max(16px, env(safe-area-inset-left, 0px))";

  var CSS = [
    ":host{display:block;font:400 15px/1.4 'Barlow',system-ui,-apple-system,'Segoe UI',sans-serif;color:inherit;-webkit-text-size-adjust:100%}",
    "*{box-sizing:border-box}",
    ".wrap{max-width:70rem;margin:0 auto;padding-left:" + pad + ";padding-right:" + pad + "}",
    ".label{font-size:12px;letter-spacing:.08em;text-transform:uppercase;font-weight:500;color:inherit;opacity:.72;text-decoration:none}",
    "a:focus-visible,summary:focus-visible{outline:2px solid #1c1d1f;outline-offset:3px}",
    ".bar{display:flex;align-items:center;justify-content:space-between;gap:12px;padding-top:10px;padding-bottom:10px}",
    "details{position:relative}",
    "summary{list-style:none;cursor:pointer;background:#fff;color:#1c1d1f;border-radius:999px;padding:7px 14px;font-weight:500;font-size:14px;line-height:1;white-space:nowrap;box-shadow:0 1px 0 #fff inset,0 1px 2px rgba(20,22,26,.04),0 10px 24px -8px rgba(20,22,26,.10)}",
    "summary::-webkit-details-marker{display:none}",
    ".menu{position:absolute;right:0;top:calc(100% + 8px);z-index:1000;width:min(330px,calc(100vw - 32px));max-height:min(70vh,520px);overflow:auto;background:#fff;border-radius:18px;padding:8px;display:flex;flex-direction:column;box-shadow:0 1px 0 #fff inset,0 1px 2px rgba(20,22,26,.06),0 18px 40px -10px rgba(20,22,26,.28)}",
    ".menu a{display:block;padding:8px 10px;border-radius:12px;color:#1c1d1f;text-decoration:none}",
    ".menu a:hover{background:#e9eaec}",
    ".t{display:block;font-weight:500;color:#1c1d1f}",
    ".b{display:block;font-size:14px;color:#6b6f76}",
    ".foot{display:flex;flex-direction:column;gap:12px;margin-top:56px;padding-bottom:40px}",
    ".grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(260px,100%),1fr));gap:12px}",
    ".card{display:flex;flex-direction:column;gap:2px;background:#fff;border-radius:18px;padding:12px 16px;text-decoration:none;box-shadow:0 1px 0 #fff inset,0 1px 2px rgba(20,22,26,.04),0 10px 24px -8px rgba(20,22,26,.10)}",
    ".by{font-size:14px;color:inherit;opacity:.72}",
    ".by a{color:inherit;text-underline-offset:3px}"
  ].join("");

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function link(p, cls) {
    var a = el("a", cls);
    a.href = "/" + p.slug;
    a.appendChild(el("span", "t", p.title));
    a.appendChild(el("span", "b", p.blurb));
    return a;
  }
  function host(name, build) {
    var h = document.createElement("div");
    h.setAttribute("data-f2n-pages", name);
    var root = h.attachShadow ? h.attachShadow({mode: "open"}) : h;
    var style = document.createElement("style");
    style.textContent = CSS;
    root.appendChild(style);
    root.appendChild(build());
    return h;
  }

  /* Top bar: a link to the full list, and a menu of the other pages. */
  var menuBox;
  var top = host("bar", function () {
    var nav = el("nav", "wrap bar");
    nav.setAttribute("aria-label", "F2N pages");
    var home = el("a", "label", "F2N pages");
    home.href = "/";
    menuBox = el("details");
    menuBox.appendChild(el("summary", "", "More pages"));
    var menu = el("div", "menu");
    others.forEach(function (p) { menu.appendChild(link(p, "")); });
    menuBox.appendChild(menu);
    nav.appendChild(home);
    nav.appendChild(menuBox);
    return nav;
  });
  document.body.insertBefore(top, document.body.firstChild);
  document.addEventListener("click", function (ev) { if (menuBox.open && ev.target !== top) menuBox.open = false; });
  document.addEventListener("keydown", function (ev) { if (ev.key === "Escape") menuBox.open = false; });

  /* Footer: the other pages, laid out in full. */
  var foot = host("footer", function () {
    var nav = el("nav", "wrap foot");
    nav.setAttribute("aria-label", "More pages from F2N");
    nav.appendChild(el("span", "label", "More from F2N"));
    var grid = el("div", "grid");
    others.forEach(function (p) { grid.appendChild(link(p, "card")); });
    nav.appendChild(grid);
    var by = el("p", "by");
    by.appendChild(document.createTextNode("Made at "));
    var f2n = el("a", "", "F2N");
    f2n.href = "https://f2n.co";
    by.appendChild(f2n);
    by.appendChild(document.createTextNode(", a systems design studio in Geneva."));
    nav.appendChild(by);
    return nav;
  });
  document.body.appendChild(foot);
})();
"""

INDEX = """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>F2N pages</title>
<meta name="description" content="Live pages from F2N, a systems design studio in Geneva.">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow:wght@300;400;500&display=swap">
<style>
/* Style: Atlas 3D Simple (Oxano, styles/atlas-3d-simple.md). Built by _build/nav.py. */
:root{--desk:#f7f6f3;--card:#fff;--ink:#1c1d1f;--body:#45484d;--muted:#6b6f76;--faint:#a4a8ae;
  --sh-card:0 1px 0 #fff inset,0 1px 2px rgba(20,22,26,.04),0 10px 24px -8px rgba(20,22,26,.10);color-scheme:light}
*{box-sizing:border-box}
body{background:var(--desk);color:var(--body);font:400 17px/1.5 'Barlow',system-ui,-apple-system,'Segoe UI',sans-serif;margin:0}
.page{max-width:70rem;margin:0 auto;padding:32px max(16px,env(safe-area-inset-right,0px)) 56px max(16px,env(safe-area-inset-left,0px));display:flex;flex-direction:column;gap:2.75rem}
header{display:flex;flex-direction:column;gap:12px}
h1{font-weight:300;font-size:clamp(38px,8vw,60px);line-height:1.02;letter-spacing:-.02em;color:var(--ink);margin:0}
p{margin:0;max-width:64ch}
.lede{font-size:20px;line-height:1.4;color:var(--ink)}
.label{font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);font-weight:500}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(380px,100%),1fr));gap:18px;list-style:none;margin:0;padding:0}
.grid li{display:flex}
.card{flex:1;display:flex;flex-direction:column;gap:4px;background:var(--card);border-radius:18px;box-shadow:var(--sh-card);padding:16px 18px;text-decoration:none}
.card b{font-weight:500;font-size:20px;line-height:1.2;color:var(--ink)}
.card span{color:var(--muted)}
a:focus-visible{outline:2px solid var(--ink);outline-offset:3px}
.by a{color:var(--ink);text-decoration-color:var(--faint);text-underline-offset:3px}
</style>
</head>
<body>
<div class="page">
  <header>
    <span class="label">pages.f2n.co</span>
    <h1>F2N pages</h1>
    <p class="lede">Live pages from F2N, a systems design studio in Geneva.</p>
  </header>
  <ul class="grid">
__CARDS__
  </ul>
  <p class="by">More about the studio at <a href="https://f2n.co">f2n.co</a>.</p>
</div>
</body>
</html>
"""


def main():
    with open(os.path.join(ROOT, "_build", "pages.json"), encoding="utf-8") as f:
        pages = json.load(f)
    missing = [p["slug"] for p in pages if not os.path.exists(os.path.join(ROOT, p["slug"] + ".html"))]
    if missing:
        sys.exit("pages.json lists pages with no file: " + ", ".join(missing))

    data = json.dumps(pages, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
    with open(os.path.join(ROOT, "pages-nav.js"), "w", encoding="utf-8") as f:
        f.write(NAV_JS.replace("__PAGES__", data))

    cards = "\n".join(
        '    <li><a class="card" href="/%s"><b>%s</b><span>%s</span></a></li>'
        % (html.escape(p["slug"], quote=True), html.escape(p["title"]), html.escape(p["blurb"]))
        for p in pages
    )
    with open(os.path.join(ROOT, "index.html"), "w", encoding="utf-8") as f:
        f.write(INDEX.replace("__CARDS__", cards))

    added = []
    for p in pages:
        path = os.path.join(ROOT, p["slug"] + ".html")
        with open(path, encoding="utf-8") as f:
            text = f.read()
        if "/pages-nav.js" in text:
            continue
        at = text.rfind("</body>")
        if at < 0:
            sys.exit(p["slug"] + ".html has no </body> to add the navigation before")
        with open(path, "w", encoding="utf-8") as f:
            f.write(text[:at] + TAG + "\n" + text[at:])
        added.append(p["slug"])
    print("pages-nav.js and index.html written for %d pages; navigation line added to: %s" % (len(pages), ", ".join(added) or "none"))


if __name__ == "__main__":
    main()
