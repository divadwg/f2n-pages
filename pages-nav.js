/* Built by _build/nav.py from _build/pages.json. Edit those, not this file. */
(function () {
  "use strict";
  var PAGES = [{"slug":"athens-deal-scanner","title":"Athens Deal Scanner","blurb":"Scores unrenovated flats in south Athens by what they cost all-in against what a renovated one sells for.","description":"A prototype for spotting mispriced, unrenovated flats in south Athens. It adds the price, the buying fees and the renovation cost, compares the total with what a renovated flat sells for in the same neighbourhood, and scores the gap. Paste a Greek listing from Facebook or a classified site and it reads the price, size and floor, and flags legal traps such as bare ownership and unpermitted building work. Shows a few real agency listings next to invented samples."},{"slug":"event-family-trees","title":"Event family trees","blurb":"The causes and effects of an event, drawn as a family tree.","description":"A family tree of cause and effect. Each event sits in the middle with its three main causes above it as parents and grandparents, and its three main effects below as children and grandchildren. Twenty-five trees, from the fall of Rome and the printing press to penicillin, the Moon landing and the smartphone."},{"slug":"ai-diffusion-race","title":"AI diffusion race","blurb":"How fast AI's output reaches eight sectors of the real economy, 2027 to 2042.","description":"An animated race from 2027 to 2042 showing how fast AI's output reaches eight sectors of the real economy, from houses and lawsuits to medicines and mines. Each sector lets work through only as fast as its slowest stage, so most of what AI prepares waits in a queue. A funnel for each sector shows where it gets stuck."},{"slug":"ai-discovery-ledger","title":"Knock-on Ledger","blurb":"What stops being true when an AI system proves or finds something. Updated weekly.","description":"When an AI system proves or finds something, other claims that people relied on can stop being true. This page follows those chains: the result, what it makes false, and what loses its footing after that. Updated weekly."},{"slug":"crypto-break-canary-watch","title":"Crypto Break Canary Watch","blurb":"Warning signs of a quiet AI-led break in encryption. Read daily.","description":"Action-only warning signs of a quiet AI-led break in RSA, elliptic curves, lattices or hashes and ciphers. Read daily."},{"slug":"latent-space-explorer","title":"Latent space explorer","blurb":"Wikipedia passages from different subjects that a language model treats as close.","description":"Reads what a large open language model holds internally after reading each of 107 Wikipedia passages, and lists passages from different subjects that share internal features. Built on Gemma 3 with sparse autoencoder features and a natural language autoencoder."},{"slug":"emergent-coalition-model","title":"Emergent Coalition Model","blurb":"A simulation where sex differences in group behaviour emerge from identical starts, or fail to.","description":"An evolutionary simulation in which males and females start with identical behaviour, biology is fixed to published figures, and sex differences in leaving home, fighting, competition and captive-taking emerge or fail to."},{"slug":"head-voice","title":"Head voice","blurb":"Tune a recording of your voice until it sounds the way you hear yourself.","description":"Tune a recording of your voice until it sounds the way you hear yourself. Record one sentence, then move the dials by ear or let a one-or-two listening test narrow them down. Everything runs in the browser."},{"slug":"dot-by-dot","title":"Dot by Dot","blurb":"Maths practice for people who see numbers as patterns, and for people with dyscalculia.","description":"A maths practice game for people who see numbers as patterns and for people with dyscalculia (number dyslexia). Nine untimed mini-games cover number sense, adding and taking away, multiplication, money, clock reading, unit conversion and simple equations. Every number is shown as countable dots."},{"slug":"top-microdrama-plots","title":"Top Microdrama Plots","blurb":"Which microdrama plots chart most and score best in late 2026.","description":"Which microdrama plots chart most and score best in late 2026, with evidence, market differences and what is changing."}];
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
