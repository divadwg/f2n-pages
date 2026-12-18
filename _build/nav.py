#!/usr/bin/env python3
"""Shared navigation and the Projects page for projects.f2n.co (also served at pages.f2n.co).

Reads _build/pages.json (slug, title, blurb for every public page) and writes:
  pages-nav.js  the bar and footer that every page loads, so each page links to the others
  index.html    the Projects page in the f2n.co site look: these pages, then the list kept on f2n.co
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
TOP = 3  # how many of the projects kept on f2n.co stay above the pages hosted here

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
  var ALL = {slug: "", title: "All projects", blurb: "Everything F2N has built, on one page."};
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
    nav.setAttribute("aria-label", "F2N projects");
    var home = el("a", "label", "F2N projects");
    home.href = "/";
    menuBox = el("details");
    menuBox.appendChild(el("summary", "", "More projects"));
    var menu = el("div", "menu");
    others.forEach(function (p) { menu.appendChild(link(p, "")); });
    menu.appendChild(link(ALL, ""));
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
    nav.setAttribute("aria-label", "More projects from F2N");
    nav.appendChild(el("span", "label", "More from F2N"));
    var grid = el("div", "grid");
    others.forEach(function (p) { grid.appendChild(link(p, "card")); });
    grid.appendChild(link(ALL, "card"));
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
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow:wght@200;300;400;500;600&display=swap" />
<link rel="shortcut icon" href="https://f2n.co/assets/f2n-logo.png" />
<title>F2N Projects</title>
<meta name="description" content="Projects by F2N, a systems design studio in Geneva." />
<style>
/* Built by _build/nav.py. Styles are in _build/f2n-site.css. */
__CSS__</style>
</head>
<body>

<header class="site-header">
  <div class="wrap">
    <a class="brand" href="https://f2n.co/" aria-label="F2N home"><span class="brand-key">F2N</span></a>
    <button class="nav-toggle" type="button" aria-label="Menu" aria-expanded="false" aria-controls="site-nav"><span></span><span></span><span></span></button>
    <nav class="nav" id="site-nav" aria-label="primary">
      <a href="https://f2n.co/consulting">Consulting</a>
      <a class="is-active" href="/" aria-current="page">Projects</a>
      <a href="https://oxano.co">Oxano</a>
      <a href="https://newsletter.f2n.co/">Newsletter</a>
      <a href="mailto:davidpa@mail.grokbot.com">Contact</a>
    </nav>
  </div>
</header>
<script>(function(){var b=document.querySelector('.nav-toggle'),n=document.getElementById('site-nav');if(!b||!n)return;b.addEventListener('click',function(){var o=n.classList.toggle('is-open');b.classList.toggle('is-open',o);b.setAttribute('aria-expanded',o?'true':'false');});})();</script>

<main class="wrap plist">
  <header class="plist__head">
    <h1 class="project__title">Projects</h1>
  </header>

  <div id="projects">
    <div id="projects-top">
__TOP__
    </div>
    <div id="projects-here">
__LOCAL__
    </div>
    <div id="projects-rest">
__REST__
    </div>
  </div>
</main>

<footer class="site-footer">
  <div class="wrap">
    <span>© 2026 F2N</span>
  </div>
</footer>

<script>
/* The projects kept on f2n.co are edited at f2n.co/addproject. The first __TOPN__ of them lead the
   list and the others follow the pages hosted here. The copy above was current when this page
   was built; this swaps in the live list. */
(function () {
  var esc = function (s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };
  fetch("https://f2n.co/api/projects")
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (list) {
      if (!Array.isArray(list) || !list.length) return;
      var draw = function (p) {
        var href = p.page ? "https://f2n.co/" + p.page : (p.url || "");
        var attrs = p.page ? ' class="is-local"' : ' target="_blank" rel="noopener"';
        var name = href
          ? '<a href="' + esc(href) + '"' + attrs + ">" + esc(p.name) + "</a>"
          : esc(p.name);
        return '<article class="plist__item"><h2 class="plist__name">' + name +
               '</h2><p class="plist__desc">' + esc(p.description) + "</p></article>";
      };
      document.getElementById("projects-top").innerHTML = list.slice(0, __TOPN__).map(draw).join("");
      document.getElementById("projects-rest").innerHTML = list.slice(__TOPN__).map(draw).join("");
    })
    .catch(function () {});
})();
</script>

</body>
</html>
"""


def item(name, description, href, local):
    esc = html.escape
    attrs = ' class="is-local"' if local else ' target="_blank" rel="noopener"'
    link = '<a href="%s"%s>%s</a>' % (esc(href, quote=True), attrs, esc(name)) if href else esc(name)
    return ('      <article class="plist__item"><h2 class="plist__name">%s</h2>'
            '<p class="plist__desc">%s</p></article>' % (link, esc(description)))


def f2n_projects():
    """The list kept on f2n.co. Uses the live list when it can be reached, and saves it as the fallback copy."""
    path = os.path.join(ROOT, "_build", "f2n-projects.json")
    try:
        import urllib.request
        with urllib.request.urlopen("https://f2n.co/api/projects", timeout=8) as r:
            live = json.load(r)
        if isinstance(live, list) and live:
            keep = [{k: p[k] for k in ("name", "description", "url", "page") if p.get(k)} for p in live]
            with open(path, "w", encoding="utf-8") as f:
                json.dump(keep, f, ensure_ascii=False, indent=2)
                f.write("\n")
    except Exception:
        pass
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def main():
    with open(os.path.join(ROOT, "_build", "pages.json"), encoding="utf-8") as f:
        pages = json.load(f)
    missing = [p["slug"] for p in pages if not os.path.exists(os.path.join(ROOT, p["slug"] + ".html"))]
    if missing:
        sys.exit("pages.json lists pages with no file: " + ", ".join(missing))

    data = json.dumps(pages, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
    with open(os.path.join(ROOT, "pages-nav.js"), "w", encoding="utf-8") as f:
        f.write(NAV_JS.replace("__PAGES__", data))

    with open(os.path.join(ROOT, "_build", "f2n-site.css"), encoding="utf-8") as f:
        css = f.read()
    local = "\n".join(item(p["title"], p.get("description") or p["blurb"], "/" + p["slug"], True) for p in pages)
    others = [
        item(p["name"], p.get("description", ""), "https://f2n.co/" + p["page"] if p.get("page") else p.get("url", ""), bool(p.get("page")))
        for p in f2n_projects()
    ]
    page = (INDEX.replace("__CSS__", css).replace("__LOCAL__", local)
            .replace("__TOP__", "\n".join(others[:TOP])).replace("__REST__", "\n".join(others[TOP:]))
            .replace("__TOPN__", str(TOP)))
    with open(os.path.join(ROOT, "index.html"), "w", encoding="utf-8") as f:
        f.write(page)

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
