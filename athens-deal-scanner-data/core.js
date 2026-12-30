/* Athens Deal Scanner: the shared core.
   One file used by the page (athens-deal-scanner.html) and by the feed script (ingest.mjs),
   so a listing is read and scored the same way in both places.

   What it does:
     parseListing(text)   reads a messy Greek listing and pulls out price, size, floor, year,
                          neighbourhood, seller type, condition and warning signs
     computeDeal(l, s)    turns those into the deal maths and a 1 to 10 score
     verdict(l, d, s)     two plain-English lines
     brief(l, d, s, lang) a short WhatsApp-ready summary, English or Greek
     isOutlier(l, s, t)   the feed's rule for "cheap enough to look at"
*/
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.DealCore = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /* ---------- defaults the user can change on the page ---------- */

  var DEFAULT_SETTINGS = {
    benchmarks: [
      { id: "kallithea", name: "Kallithea", el: "Καλλιθέα", eurSqm: 3400 },
      { id: "palaio-faliro", name: "Palaio Faliro", el: "Παλαιό Φάληρο", eurSqm: 4200 },
      { id: "nea-smyrni", name: "Nea Smyrni", el: "Νέα Σμύρνη", eurSqm: 3600 },
      { id: "moschato", name: "Moschato", el: "Μοσχάτο", eurSqm: 3100 },
      { id: "alimos", name: "Alimos", el: "Άλιμος", eurSqm: 4400 }
    ],
    refurbPerSqm: 850,   /* euros per square metre for a full renovation */
    closingPct: 5,       /* transfer tax, notary, land registry, lawyer */
    agentPct: 2.48,      /* buyer's agent fee on broker listings: 2% plus 24% VAT */
    groundDiscPct: 15,   /* a ground-floor flat resells for this much less than the benchmark */
    basementDiscPct: 40, /* same for a basement or semi-basement */
    targetSpreadPct: 20, /* the spread used for the "price that works" line */
    briefLang: "en"
  };

  var SOURCES = {
    facebook: { en: "Facebook", el: "Facebook" },
    eauction: { en: "e-auction.gr", el: "e-auction.gr" },
    classifieds: { en: "Classifieds", el: "Αγγελίες" },
    whatsapp: { en: "WhatsApp / other", el: "WhatsApp" }
  };

  /* ---------- neighbourhoods the parser recognises ----------
     re is matched against text that has been lower-cased with accents removed and ς written as σ.
     Sub-areas point at the neighbourhood whose benchmark they use. Order matters: longer names first. */

  var L = "(?<![a-zα-ω0-9])";  /* not in the middle of a word */
  var R = "(?![a-zα-ω])";

  var GAZETTEER = [
    { id: "neo-faliro", name: "Neo Faliro", el: "Νέο Φάληρο", re: "νε(ο|ου)\\s*φαληρ(ο|ου)|neo\\s*fali?ro" },
    { id: "palaio-faliro", name: "Palaio Faliro", el: "Παλαιό Φάληρο",
      re: "παλαι(ο|ου)\\s*φαληρ(ο|ου)|παλιο\\s+φαληρο|π\\.\\s*φαληρ(ο|ου)|p(alaio|aleo|\\.)\\s*fali?ro|φαληρ(ο|ου)",
      subs: [
        { name: "Amfithea", el: "Αμφιθέα", re: "αμφιθε(α|ασ)|amfithea" },
        { name: "Panagitsa", el: "Παναγίτσα", re: "παναγιτσα(σ)?" },
        { name: "Flisvos", el: "Φλοίσβος", re: "φλοισβ(οσ|ου|ο)|flisvos" }
      ] },
    { id: "kallithea", name: "Kallithea", el: "Καλλιθέα", re: "καλλιθε(α|ασ)|kall?ithea",
      subs: [
        { name: "Tzitzifies", el: "Τζιτζιφιές", re: "τζιτζιφι(εσ|ων)|tzitzifies" },
        { name: "Charokopou", el: "Χαροκόπου", re: "χαροκοπου|[ch]+arokopou" }
      ] },
    { id: "nea-smyrni", name: "Nea Smyrni", el: "Νέα Σμύρνη", re: "νεα(σ)?\\s*σμυρνη(σ)?|ν\\.\\s*σμυρνη(σ)?|nea\\s*sm[yi]rni" },
    { id: "moschato", name: "Moschato", el: "Μοσχάτο", re: "μοσχατ(ο|ου)|mos[ck]hato" },
    { id: "alimos", name: "Alimos", el: "Άλιμος", re: "αλιμ(οσ|ου|ο)|alimos",
      subs: [
        { name: "Kalamaki", el: "Καλαμάκι", re: "(ανω\\s+|κατω\\s+)?καλαμακι(ου)?|kalamaki" }
      ] },
    { id: "glyfada", name: "Glyfada", el: "Γλυφάδα", re: "γλυφαδα(σ)?|gl[yi]fada" },
    { id: "argyroupoli", name: "Argyroupoli", el: "Αργυρούπολη", re: "αργυρουπολη(σ)?|argyroupoli" },
    { id: "agios-dimitrios", name: "Agios Dimitrios", el: "Άγιος Δημήτριος", re: "αγι(οσ|ου|ο)\\s+δημητρι(οσ|ου|ο)|agios\\s+dimitrios" },
    { id: "neos-kosmos", name: "Neos Kosmos", el: "Νέος Κόσμος", re: "νε(οσ|ου|ο)\\s+κοσμ(οσ|ου|ο)|neos\\s+kosmos" },
    { id: "koukaki", name: "Koukaki", el: "Κουκάκι", re: "κουκακι(ου)?|koukaki" },
    { id: "pagrati", name: "Pagrati", el: "Παγκράτι", re: "παγκρατι(ου)?|pa(g|n)[gk]rati" },
    { id: "kypseli", name: "Kypseli", el: "Κυψέλη", re: "κυψελη(σ)?|k[yi]pseli" },
    { id: "ampelokipoi", name: "Ampelokipoi", el: "Αμπελόκηποι", re: "αμπελοκηπ(οι|ων|ουσ)|ampelokipoi" },
    { id: "zografou", name: "Zografou", el: "Ζωγράφου", re: "ζωγραφου|zografou" },
    { id: "ilioupoli", name: "Ilioupoli", el: "Ηλιούπολη", re: "ηλιουπολη(σ)?|ilioupoli" },
    { id: "dafni", name: "Dafni", el: "Δάφνη", re: "δαφνη(σ)?|dafni" },
    { id: "vyronas", name: "Vyronas", el: "Βύρωνας", re: "βυρωνα(σ)?|v[yi]ronas" },
    { id: "kaisariani", name: "Kaisariani", el: "Καισαριανή", re: "καισαριανη(σ)?|kaisariani" },
    { id: "petralona", name: "Petralona", el: "Πετράλωνα", re: "πετραλων(α|ων)|petralona" },
    { id: "tavros", name: "Tavros", el: "Ταύρος", re: "ταυρ(οσ|ου|ο)|tavros" },
    { id: "piraeus", name: "Piraeus", el: "Πειραιάς", re: "πειραια(σ)?|piraeus" },
    { id: "voula", name: "Voula", el: "Βούλα", re: "βουλα(σ)?|voula" },
    { id: "marousi", name: "Marousi", el: "Μαρούσι", re: "μαρουσι(ου)?|marousi" },
    { id: "chalandri", name: "Chalandri", el: "Χαλάνδρι", re: "χαλανδρι(ου)?|[ch]+alandri" },
    { id: "patisia", name: "Patisia", el: "Πατήσια", re: "πατησι(α|ων)|patis+ia" },
    { id: "exarcheia", name: "Exarcheia", el: "Εξάρχεια", re: "εξαρχει(α|ων)|exarch?[ei]+a" },
    { id: "kolonaki", name: "Kolonaki", el: "Κολωνάκι", re: "κολωνακι(ου)?|kolonaki" },
    { id: "metaxourgeio", name: "Metaxourgeio", el: "Μεταξουργείο", re: "μεταξουργει(ο|ου)|metaxourg[ei]+o" },
    { id: "peristeri", name: "Peristeri", el: "Περιστέρι", re: "περιστερι(ου)?|peristeri" },
    { id: "aigaleo", name: "Aigaleo", el: "Αιγάλεω", re: "αιγαλεω|aigaleo|egaleo" },
    { id: "nikaia", name: "Nikaia", el: "Νίκαια", re: "νικαια(σ)?|nik(ai|e)a" },
    { id: "korydallos", name: "Korydallos", el: "Κορυδαλλός", re: "κορυδαλλ(οσ|ου|ο)|kor[yi]dallos" },
    { id: "galatsi", name: "Galatsi", el: "Γαλάτσι", re: "γαλατσι(ου)?|galatsi" },
    { id: "kifisia", name: "Kifisia", el: "Κηφισιά", re: "κηφισια(σ)?|kifis+ia" },
    { id: "cholargos", name: "Cholargos", el: "Χολαργός", re: "χολαργ(οσ|ου|ο)|[ch]+olargos" }
  ];

  /* ---------- warning signs ----------
     sev red: stop and check before anything else. amber: ask about it.
     penalty: points taken off the score. cap: the score cannot go above this. */

  var FLAGS = {
    bare_ownership: { sev: "red", cap: 2,
      en: "Bare ownership (ψιλή κυριότητα): you would own the flat while someone else keeps the right to live in it or rent it out",
      short: "bare ownership", blocker: "the sale is for bare ownership, so someone else keeps the use of the flat", el: "Ψιλή κυριότητα (η επικαρπία μένει σε άλλον)" },
    fractional: { sev: "red", cap: 2,
      en: "Fractional share (εξ αδιαιρέτου): the sale is for a share of the flat, with co-owners, not the whole flat",
      short: "a share of the flat, not all of it", blocker: "the sale is for a share of the flat, with co-owners", el: "Ποσοστό εξ αδιαιρέτου, όχι ολόκληρο το ακίνητο" },
    basement: { sev: "red", penalty: 1,
      en: "Basement flat (υπόγειο): hard to resell and to mortgage",
      short: "basement", el: "Υπόγειο" },
    semi_basement: { sev: "red", penalty: 1,
      en: "Semi-basement flat (ημιυπόγειο): partly below street level",
      short: "semi-basement", el: "Ημιυπόγειο" },
    unpermitted: { sev: "red", penalty: 2,
      en: "Unpermitted building work (αυθαίρετο): it has to be legalised before the sale can go through, at a cost",
      short: "unpermitted building work", el: "Αυθαίρετη κατασκευή" },
    no_lift: { sev: "red", penalty: 1,
      en: "No lift on a high floor",
      short: "no lift", el: "Ψηλός όροφος χωρίς ασανσέρ" },
    lien: { sev: "amber", penalty: 1,
      en: "Mortgage or lien mentioned (υποθήκη, προσημείωση): have a lawyer check the title",
      short: "mortgage or lien on the title", el: "Αναφέρεται υποθήκη ή προσημείωση" },
    auction: { sev: "amber", penalty: 1,
      en: "Auction: the price is a starting bid, the flat usually cannot be viewed and may be occupied",
      short: "auction, starting bid", el: "Πλειστηριασμός: η τιμή είναι τιμή πρώτης προσφοράς" },
    unfinished: { sev: "amber", penalty: 1,
      en: "Unfinished building work (ημιτελές): the renovation cost used here is too low",
      short: "unfinished", el: "Ημιτελές" },
    regularised: { sev: "amber", penalty: 0.5,
      en: "Unpermitted work that the listing says was legalised (τακτοποιημένο): ask for the certificate",
      short: "legalised unpermitted work", el: "Τακτοποιημένες αυθαιρεσίες: ζητήστε τη βεβαίωση" },
    semi_outdoor: { sev: "amber", penalty: 0.5,
      en: "Enclosed semi-outdoor space (ημιυπαίθριος): often closed in without a permit",
      short: "enclosed semi-outdoor space", el: "Κλειστός ημιυπαίθριος" },
    tenanted: { sev: "amber", penalty: 0.5,
      en: "Tenanted (μισθωμένο): you cannot start work until the tenant leaves",
      short: "tenanted", el: "Μισθωμένο" },
    listed: { sev: "amber", penalty: 0.5,
      en: "Listed building (διατηρητέο): renovation needs approval",
      short: "listed building", el: "Διατηρητέο" },
    ground: { sev: "amber", penalty: 0,
      en: "Ground floor: valued below the neighbourhood benchmark",
      short: "ground floor", el: "Ισόγειο" },
    lift_unknown: { sev: "amber", penalty: 0,
      en: "High floor and the text does not mention a lift: ask",
      short: "lift not mentioned", el: "Δεν αναφέρεται ασανσέρ" },
    basement_mention: { sev: "amber", penalty: 0,
      en: "The text mentions a basement as well as an upper floor: check which unit is for sale",
      short: "basement mentioned", el: "Αναφέρεται και υπόγειο" },
    not_flat: { sev: "amber", penalty: 0,
      en: "May not be a flat (shop, plot, office or storage room)",
      short: "may not be a flat", el: "Ίσως δεν είναι διαμέρισμα" }
  };
  var FLAG_ORDER = Object.keys(FLAGS);

  /* ---------- Greek terms the parser explains ----------
     group: seller, condition, legal, feature. kind: good, bad, info. */

  var TERMS = [
    { id: "private", group: "seller", kind: "good", el: "ιδιώτης", en: "private seller", re: L + "ιδιωτ(ησ|η)" + R },
    { id: "no_agent", group: "seller", kind: "good", el: "χωρίς μεσίτη", en: "no agent", re: "χωρισ\\s+μεσιτ[α-ω]*" },
    { id: "no_agents", group: "seller", kind: "good", el: "μεσίτες αποκλείονται", en: "agents not welcome", re: "(οχι|εκτοσ)\\s+μεσιτ[α-ω]*|μεσιτ[α-ω]*\\s+(γραφεια\\s+)?(αποκλειοντ[α-ω]*|εκτοσ|να\\s+μη[ν]?)" },
    { id: "from_owner", group: "seller", kind: "good", el: "από ιδιοκτήτη", en: "sold by the owner", re: "απο\\s+(τον\\s+|την\\s+)?ιδιοκτητ[α-ω]*" },
    { id: "agent_fee", group: "seller", kind: "info", el: "μεσιτική αμοιβή", en: "agent's fee", re: "μεσιτικ[α-ω]*\\s+αμοιβ[α-ω]*" },
    { id: "agency", group: "seller", kind: "info", el: "μεσιτικό γραφείο", en: "estate agency", re: "μεσιτικ[α-ω]*\\s+(γραφει[α-ω]*|εταιρ[α-ω]*)|το\\s+γραφειο\\s+μασ|real\\s*estate|re\\s*/?\\s*max|century\\s*21" },
    { id: "exclusive", group: "seller", kind: "info", el: "αποκλειστική διάθεση", en: "exclusive agency listing", re: "αποκλειστικ[α-ω]*\\s+(διαθεσ|αναθεσ|εντολ)[α-ω]*" },
    { id: "listing_code", group: "seller", kind: "info", el: "κωδικός ακινήτου", en: "agency listing code", re: "κωδ(ικοσ|\\.)?\\s*(ακινητου|αγγελιασ)?\\s*[:#]\\s*[a-z]*\\d+" },
    { id: "viewing_fee", group: "seller", kind: "info", el: "υπόδειξη", en: "viewing through the agent", re: L + "υποδειξ[α-ω]*" },

    { id: "needs_reno", group: "condition", kind: "info", el: "χρήζει ανακαίνισης", en: "needs renovation", re: "χρηζει\\s+([α-ω]+\\s+)?(ανακαινισησ|επισκευ[α-ω]*|συντηρησησ|εργασιων)|(θελει|χρειαζεται|απαιτει|θελουν|χρειαζονται)\\s+([α-ω]+\\s+)?(ανακαινιση|επισκευ[α-ω]*|δουλεια|φρεσκαρισμα|εργασιεσ)|(προσ|για)\\s+(ολικη\\s+)?ανακαινιση" },
    { id: "original", group: "condition", kind: "info", el: "αρχική κατάσταση", en: "original, unrenovated condition", re: "αρχικη\\s+κατασταση" },
    { id: "old", group: "condition", kind: "info", el: "παλαιό", en: "old", re: L + "παλ(αι|ι)(ο|α|ασ|ου)" + R },
    { id: "part_reno", group: "condition", kind: "info", el: "μερικώς ανακαινισμένο", en: "partly renovated", re: "μερικ(ωσ|α)\\s+ανακαινισμεν[α-ω]*" },
    { id: "renovated", group: "condition", kind: "info", el: "ανακαινισμένο", en: "already renovated", re: "ανακαινισμεν[α-ω]*" },
    { id: "inheritance", group: "condition", kind: "good", el: "κληρονομιά", en: "inheritance sale", re: "κληρονομ(ια|ιασ|οι|ων|ικο|ικη)" + R },
    { id: "bargain", group: "condition", kind: "info", el: "ευκαιρία", en: "advertised as a bargain", re: "ευκαιρια(σ)?" + R },
    { id: "urgent", group: "condition", kind: "good", el: "επείγον", en: "urgent sale", re: "επειγ(ον|ουσα|ει)" + R + "|αμεσ(α|η)\\s+πωληση|λογω\\s+(αναχωρησησ|μετακομισησ|μεταθεσησ)" },
    { id: "negotiable", group: "condition", kind: "good", el: "τιμή συζητήσιμη", en: "price negotiable", re: "συζητησιμ[α-ω]*|διαπραγματευσιμ[α-ω]*" },
    { id: "vacant", group: "condition", kind: "good", el: "άδειο", en: "vacant", re: L + "(αδειο|κενο|ακατοικητο)" + R },
    { id: "tenanted", group: "condition", kind: "bad", el: "μισθωμένο", en: "tenanted", flag: "tenanted", re: L + "(μισθωμεν|ενοικιασμεν|νοικιασμεν)[α-ω]*" },

    { id: "bare_ownership", group: "legal", kind: "bad", el: "ψιλή κυριότητα", en: "bare ownership", flag: "bare_ownership", re: "ψιλ(η|ησ|ην)\\s+κυριοτητ[α-ω]*" },
    { id: "usufruct", group: "legal", kind: "bad", el: "επικαρπία", en: "usufruct: the right to live in the flat or rent it out", flag: "bare_ownership", re: L + "επικαρπ[α-ω]*" },
    { id: "full_ownership", group: "legal", kind: "good", el: "πλήρης κυριότητα", en: "full ownership", re: "πληρ(ησ|η|ουσ)\\s+κυριοτητ[α-ω]*" },
    { id: "unpermitted", group: "legal", kind: "bad", el: "αυθαίρετο", en: "built or altered without a permit", flag: "unpermitted", re: L + "αυθαιρε(τ|σι)[α-ω]*" },
    { id: "regularised", group: "legal", kind: "info", el: "τακτοποιημένο", en: "unpermitted work legalised under the settlement law", re: L + "τακτοποι[α-ω]*" },
    { id: "semi_outdoor", group: "legal", kind: "info", el: "ημιυπαίθριος", en: "semi-outdoor space, often closed in without a permit", flag: "semi_outdoor", re: L + "ημιυπαιθρι[α-ω]*" },
    { id: "free_of_liens", group: "legal", kind: "good", el: "ελεύθερο βαρών", en: "says the title is free of liens", re: "ελευθερ[α-ω]*\\s+(παντοσ\\s+)?βαρ(ων|ουσ)" },
    { id: "lien", group: "legal", kind: "bad", el: "υποθήκη / προσημείωση", en: "mortgage or lien on the title", flag: "lien", re: L + "(υποθηκ|προσημειωσ)[α-ω]*" },
    { id: "listed", group: "legal", kind: "info", el: "διατηρητέο", en: "listed building", flag: "listed", re: L + "διατηρητε[α-ω]*" },
    { id: "unfinished", group: "legal", kind: "info", el: "ημιτελές", en: "unfinished", flag: "unfinished", re: L + "(ημιτελ[α-ω]*|γιαπι)" + R },
    { id: "auction", group: "legal", kind: "info", el: "πλειστηριασμός", en: "auction", re: L + "πλειστηριασμ[α-ω]*" },
    { id: "starting_bid", group: "legal", kind: "info", el: "τιμή πρώτης προσφοράς", en: "starting bid", re: "τιμη\\s+(πρωτησ|1ησ|α['.]?)\\s+προσφορασ" },
    { id: "seizure", group: "legal", kind: "info", el: "κατάσχεση", en: "seizure for debt", re: L + "κατασχε[α-ω]*" },

    { id: "through", group: "feature", kind: "info", el: "διαμπερές", en: "windows on two sides", re: L + "διαμπερ[α-ω]*" },
    { id: "corner", group: "feature", kind: "info", el: "γωνιακό", en: "corner flat", re: L + "γωνιακ[α-ω]*" },
    { id: "bright", group: "feature", kind: "info", el: "φωτεινό", en: "bright", re: L + "φωτειν[α-ω]*" },
    { id: "sea_view", group: "feature", kind: "info", el: "θέα θάλασσα", en: "sea view", re: "θεα\\s+(στη[ν]?\\s+)?θαλασσα" },
    { id: "penthouse", group: "feature", kind: "info", el: "ρετιρέ", en: "top floor, set back", re: L + "ρετιρε" + R },
    { id: "parking", group: "feature", kind: "info", el: "πάρκινγκ", en: "parking space", re: L + "(παρκιν[γκ]*|parking|θεση\\s+σταθμευσησ|γκαραζ)" + R },
    { id: "storage", group: "feature", kind: "info", el: "αποθήκη", en: "storage room", re: L + "αποθηκ(η|ησ)" + R },
    { id: "balcony", group: "feature", kind: "info", el: "βεράντα / μπαλκόνι", en: "balcony", re: L + "(βεραντ|μπαλκον)[α-ω]*" },
    { id: "own_heating", group: "feature", kind: "info", el: "αυτόνομη θέρμανση", en: "its own heating", re: "αυτονομη\\s+θερμανση" },
    { id: "flat", group: "feature", kind: "info", el: "διαμέρισμα", en: "flat", re: L + "(οροφο)?διαμερισμα(τοσ)?" + R },
    { id: "studio", group: "feature", kind: "info", el: "γκαρσονιέρα", en: "studio", re: L + "γκαρσονιερα(σ)?" + R },
    { id: "two_room", group: "feature", kind: "info", el: "δυάρι", en: "one bedroom plus living room", re: L + "δυαρι" + R },
    { id: "three_room", group: "feature", kind: "info", el: "τριάρι", en: "two bedrooms plus living room", re: L + "τριαρι" + R },
    { id: "for_sale", group: "feature", kind: "info", el: "πωλείται", en: "for sale", re: L + "πωλειται" + R }
  ];

  /* ---------- text helpers ---------- */

  /* Lower-case, strip accents, write ς as σ. One output character per input character,
     so a position found in the folded text is the same position in the original. */
  function fold(text) {
    var src = String(text == null ? "" : text).normalize("NFC");
    var out = "";
    for (var i = 0; i < src.length; i++) {
      var c = src[i];
      var n = c.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      if (n.length !== 1) n = n.charAt(0) || " ";
      if (n === "ς") n = "σ";
      else if (n === "\u00a0" || n === "\t" || n === "\r") n = " ";
      else if (n === "’" || n === "‘" || n === "΄" || n === "´" || n === "`" || n === "ʼ" || n === "᾽") n = "'";
      else if (n === "²") n = "2";
      else if (n === "µ") n = "μ";
      out += n;
    }
    return { src: src, norm: out };
  }

  function findAll(re, s) {
    var out = [], m, r = new RegExp(re, "g");
    while ((m = r.exec(s)) !== null) {
      out.push({ index: m.index, end: m.index + m[0].length, m: m });
      if (m[0].length === 0) r.lastIndex++;
    }
    return out;
  }

  function blank(s, start, end) {
    return s.slice(0, start) + new Array(end - start + 1).join(" ") + s.slice(end);
  }

  /* "185.000" 185000, "85.000,00" 85000, "78,50" 78.5, "185,000" 185000 */
  function toNumber(str) {
    var t = String(str).replace(/\s/g, "");
    if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) return parseFloat(t.replace(/\./g, "").replace(",", "."));
    if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) return parseFloat(t.replace(/,/g, ""));
    if (/^\d+,\d{1,2}$/.test(t)) return parseFloat(t.replace(",", "."));
    return parseFloat(t);
  }

  var NEG = /(χωρισ|ανευ|οχι|καμια|κανενα|δεν\s+(εχει|υπαρχ[α-ω]*|διαθετει)|ελευθερ[α-ω]*\s+απο)\s+([α-ω]+\s+)?$/;
  function negated(norm, index) {
    return NEG.test(norm.slice(Math.max(0, index - 26), index));
  }

  function near(norm, index, end, re, before, after) {
    return re.test(norm.slice(Math.max(0, index - before), index)) || re.test(norm.slice(end, end + after));
  }

  var ORDINALS = [["πρωτ", 1], ["δευτερ", 2], ["τριτ", 3], ["τεταρτ", 4], ["πεμπτ", 5], ["εκτ", 6], ["εβδομ", 7], ["ογδο", 8], ["ενατ", 9], ["δεκατ", 10]];

  /* ---------- reading one listing ---------- */

  function customAreaPattern(b) {
    var parts = [];
    var el = fold(b.el || "").norm.trim();
    if (el.length >= 4) parts.push(el.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s*").replace(/(οσ|ασ|ησ|ου|α|η|ο|ι)$/, "") + "[α-ω]{0,3}");
    var en = fold(b.name || "").norm.trim();
    if (en.length >= 4) parts.push(en.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s*"));
    return parts.join("|");
  }

  function findArea(norm, extraAreas) {
    var list = [];
    (extraAreas || []).forEach(function (b) {
      if (GAZETTEER.some(function (g) { return g.id === b.id; })) return;
      var re = customAreaPattern(b);
      if (re) list.push({ id: b.id, name: b.name, el: b.el || b.name, re: re });
    });
    list = list.concat(GAZETTEER);
    var hits = [];
    function take(g, sub, re) {
      findAll(L + "(" + re + ")" + R, norm).forEach(function (h) {
        if (hits.some(function (x) { return h.index < x.end && x.index < h.end; })) return;
        hits.push({ index: h.index, end: h.end, g: g, sub: sub });
      });
    }
    list.forEach(function (g) { (g.subs || []).forEach(function (sub) { take(g, sub, sub.re); }); });
    list.forEach(function (g) { take(g, null, g.re); });
    if (!hits.length) return { area: null, spans: [] };
    hits.sort(function (x, y) { return x.index - y.index; });
    /* the first place named is the flat's; a sub-area of it named anywhere adds detail */
    var first = hits[0], sub = first.sub;
    if (!sub) hits.forEach(function (h) { if (!sub && h.sub && h.g.id === first.g.id) sub = h.sub; });
    return { area: { id: first.g.id, name: first.g.name, el: first.g.el, sub: sub ? sub.name : null }, spans: hits };
  }

  function findPrice(norm) {
    var NUM = "(\\d{1,3}(?:\\.\\d{3})+(?:,\\d{1,2})?|\\d{1,3}(?:,\\d{3})+|\\d+(?:,\\d{1,2})?)";
    var re = "(?<![\\d.,/])(€\\s*)?" + NUM + "(?![\\d])(?:\\s*(χιλιαδεσ|χιλ\\.?|k|κ)" + R + ")?\\s*(€|ευρω|eur[oω]?)?";
    var cands = [];
    findAll(re, norm).forEach(function (h) {
      var m = h.m, value = toNumber(m[2]);
      var thousands = !!m[3], currency = !!(m[1] || m[4]);
      if (thousands && value < 10000) value *= 1000;
      var before = norm.slice(Math.max(0, h.index - 34), h.index);
      var after = norm.slice(h.end, h.end + 14);
      var labelled = /(τιμη[α-ω\s]{0,22}|ζητουμεν[α-ω\s]{0,14}|προσφορασ|πωλειται\s+(προσ\s+)?|διν(ω|ουμε|εται)\s+|μονο\s+)[:\-]?\s*$/.test(before);
      if (!currency && !labelled && !thousands) return;
      if (/^\s*(\/|ανα\s|το\s+τ)/.test(after)) return;                       /* a price per square metre or per month */
      if (/(κοινοχρηστ|ενφια|ενοικι|μισθωμα|εγγυησ|αρραβων|μηνιαι)[α-ω]*[\s:]*$/.test(before)) return;
      if (value < 8000 || value > 20000000) return;
      cands.push({ value: Math.round(value), labelled: labelled, index: h.index, end: h.end });
    });
    if (!cands.length) {
      /* last resort: a bare number written with dot thousands, like 185.000 */
      findAll("(?<![\\d.,/])(\\d{2,3}\\.\\d{3})(?![\\d.,])(?!\\s*(τ\\.?μ|m2|μ2))", norm).forEach(function (h) {
        var v = toNumber(h.m[1]);
        if (v >= 20000 && v <= 3000000) cands.push({ value: v, labelled: false, weak: true, index: h.index, end: h.end });
      });
    }
    if (!cands.length) return null;
    cands.sort(function (a, b) { return (b.labelled - a.labelled) || (b.value - a.value); });
    return cands[0];
  }

  function findSqm(norm) {
    var re = "(?<![\\d.,/])(\\d{1,3}\\.\\d{3}(?:,\\d{1,2})?|\\d{1,4}(?:[.,]\\d{1,2})?)\\s*(τ\\.\\s?μ\\.?|τμ|τετραγωνικ[α-ω]*(\\s+μετρ[α-ω]*)?|τετρ\\.|m\\s?2|μ\\s?2|sq\\.?\\s?m\\.?|sqm)(?![a-zα-ω0-9])";
    var cands = [];
    findAll(re, norm).forEach(function (h) {
      var v = toNumber(h.m[1]);
      if (!(v >= 15 && v <= 600)) return;
      var before = norm.slice(Math.max(0, h.index - 30), h.index);
      var score = 0;
      if (/(επιφανει|εμβαδ|διαμερισμ|γκαρσονιερ|μεζονετ|καθαρ|μικτ|δυαρι|τριαρι|τεσσαρι)[α-ω]*[^.;\n]{0,22}$/.test(before)) score += 2;
      if (/(βεραντ|μπαλκον|αποθηκ|οικοπεδ|κηπο|παρκιν|ταρατσ|αυλη|θεση|γκαραζ|ημιυπαιθρι)[α-ω]*[^.;,\n]{0,14}$/.test(before)) score -= 3;
      cands.push({ value: v, score: score, index: h.index, end: h.end });
    });
    if (!cands.length) return null;
    cands.sort(function (a, b) { return (b.score - a.score) || (a.index - b.index); });
    return cands[0];
  }

  function findFloor(norm) {
    var out = { floor: null, flags: [], spans: [] };
    var STORE = /(αποθηκ|παρκιν|parking|γκαραζ|σταθμευσ|θεση|θεσεισ|πυλωτ|λεβητοστασι|κοινοχρηστ)/;
    var BUILDING = /(αποτελουμεν|αποτελειται|πολυκατοικια[σ]?\s+(με|απο)|υπερ\s+το)\s*[α-ω\s]{0,12}$/;

    var numbered = null;
    findAll("(?<![\\d.,/])(\\d{1,2})\\s*(οσ|ου|ον|ο)?\\s*-?\\s*(οροφ(οσ|ου|ο|ον)|ορ\\.)" + R, norm).forEach(function (h) {
      var n = parseInt(h.m[1], 10);
      if (n >= 1 && n <= 20 && (!numbered || h.index < numbered.index)) numbered = { n: n, index: h.index, end: h.end };
    });
    findAll("οροφοσ\\s*[:\\-]\\s*(\\d{1,2})" + "(?!\\d)", norm).forEach(function (h) {
      var n = parseInt(h.m[1], 10);
      if (n >= 1 && n <= 20 && (!numbered || h.index < numbered.index)) numbered = { n: n, index: h.index, end: h.end };
    });
    ORDINALS.forEach(function (o) {
      findAll(L + o[0] + "(οσ|ου|ο|ον)\\s*(\\(\\s*[α-ω]\\s*'?\\s*\\)\\s*)?(υπερ\\s+το\\s+ισογειο[ν]?\\s+)?οροφ(οσ|ου|ο|ον)" + R, norm).forEach(function (h) {
        if (!numbered || h.index < numbered.index) numbered = { n: o[1], index: h.index, end: h.end };
      });
    });
    if (!numbered) {
      /* "Καλλιθέα, 3ος, 75τμ": a bare ordinal */
      findAll("(?<![\\d.,/])(\\d)(οσ|ου)" + R, norm).forEach(function (h) {
        if (!numbered) numbered = { n: parseInt(h.m[1], 10), index: h.index, end: h.end };
      });
    }

    function real(hits) {
      return hits.filter(function (h) {
        if (near(norm, h.index, h.end, STORE, 28, 28)) return false;
        if (BUILDING.test(norm.slice(Math.max(0, h.index - 44), h.index))) return false;
        return true;
      });
    }
    var semi = real(findAll("ημιυπογει[α-ω]*", norm));
    var base = real(findAll("(?<!ημι)υπογει[α-ω]*", norm));
    var raised = real(findAll("υπερυψωμεν[α-ω]*\\s+ισογει[α-ω]*|ημιωροφ[α-ω]*", norm));
    var ground = real(findAll("(?<!υπερυψωμεν[α-ω]{1,3}\\s)ισογει[α-ω]*", norm)).filter(function (h) {
      return !/^\s*καταστημα/.test(norm.slice(h.end, h.end + 14));
    });

    if (numbered) {
      out.floor = numbered.n;
      out.spans.push(numbered);
      if (semi.length || base.length) out.flags.push("basement_mention");
    } else if (semi.length) { out.floor = -0.5; out.spans.push(semi[0]); }
    else if (base.length) { out.floor = -1; out.spans.push(base[0]); }
    else if (raised.length) { out.floor = 0.5; out.spans.push(raised[0]); }
    else if (ground.length) { out.floor = 0; out.spans.push(ground[0]); }
    return out;
  }

  function findYear(norm) {
    var best = null, reno = null, thisYear = new Date().getFullYear();
    findAll("ανακαιν[α-ω]*\\s+(το\\s+|του\\s+)?((19|20)\\d\\d)(?!\\d)", norm).forEach(function (h) { reno = { value: parseInt(h.m[2], 10), index: h.index, end: h.end }; });
    findAll("(κατασκευ[α-ω]*|ετοσ|οικοδομ[α-ω]*|χτισ[α-ω]*|κτισ[α-ω]*|αδεια[σ]?|του|απο\\s+το)\\s*[:\\-]?\\s*((19|20)\\d\\d)(?!\\d)", norm).forEach(function (h) {
      var y = parseInt(h.m[2], 10);
      if (y < 1900 || y > thisYear) return;
      if (reno && h.index >= reno.index && h.index < reno.end) return;
      var strong = /^(κατασκευ|ετοσ|οικοδομ|χτισ|κτισ)/.test(h.m[1]);
      if (!best || (strong && !best.strong)) best = { value: y, strong: strong, index: h.index, end: h.end };
    });
    if (!best) {
      findAll("(κατασκευ[α-ω]*|του|το)\\s*'(\\d\\d)(?!\\d)", norm).forEach(function (h) {
        var yy = parseInt(h.m[2], 10);
        if (!best) best = { value: yy >= 30 ? 1900 + yy : 2000 + yy, index: h.index, end: h.end };
      });
    }
    if (!best) {
      findAll("(?<![\\d./\\-])((19[3-9]\\d)|(20[0-1]\\d))(?![\\d./\\-])(?!\\s*(€|ευρω|τ\\.?μ))", norm).forEach(function (h) {
        if (reno && h.index >= reno.index && h.index < reno.end) return;
        if (!best) best = { value: parseInt(h.m[1], 10), weak: true, index: h.index, end: h.end };
      });
    }
    return { year: best, reno: reno };
  }

  function parseListing(text, opts) {
    opts = opts || {};
    var f = fold(text), src = f.src, norm = f.norm;
    var out = {
      raw: src, source: opts.source || null, url: null,
      areaId: null, sub: null, price: null, priceType: "asking", sqm: null, floor: null, year: null, renoYear: null,
      seller: "unknown", condition: "unrenovated", lift: null, bedrooms: null,
      flags: [], signals: [], spans: [], notes: []
    };

    var url = src.match(/https?:\/\/[^\s<>"')]+/);
    if (url) out.url = url[0].replace(/[.,;]+$/, "");
    if (!out.source) {
      if (/facebook\.com|fb\.com|fb\.me/.test(norm)) out.source = "facebook";
      else if (/xe\.gr|spitogatos|tospitimou|spiti24|plot\.gr/.test(norm)) out.source = "classifieds";
      else if (/eauction\.gr|τιμη\s+(πρωτησ|1ησ)\s+προσφορασ|πλειστηριασμ/.test(norm)) out.source = "eauction";
    }

    /* neighbourhood first, then blank it out so "Παλαιό" in "Παλαιό Φάληρο" is not read as "old" */
    var a = findArea(norm, opts.areas);
    var work = norm;
    if (a.area) { out.areaId = a.area.id; out.sub = a.area.sub; out.areaName = a.area.name; out.areaEl = a.area.el; }
    a.spans.forEach(function (s) { work = blank(work, s.index, s.end); out.spans.push({ start: s.index, end: s.end, kind: "field" }); });

    var sq = findSqm(work);
    if (sq) { out.sqm = sq.value; out.spans.push({ start: sq.index, end: sq.end, kind: "field" }); }
    var pr = findPrice(sq ? blank(work, sq.index, sq.end) : work);
    if (pr) {
      out.price = pr.value; out.spans.push({ start: pr.index, end: pr.end, kind: "field" });
      if (pr.weak) out.notes.push("The price was read from a number with no euro sign: check it.");
    }
    var fl = findFloor(work);
    out.floor = fl.floor;
    fl.spans.forEach(function (s) { out.spans.push({ start: s.index, end: s.end, kind: "field" }); });
    fl.flags.forEach(function (id) { out.flags.push(id); });
    var yr = findYear(work);
    if (yr.year) { out.year = yr.year.value; out.spans.push({ start: yr.year.index, end: yr.year.end, kind: "field" }); }
    if (yr.reno) out.renoYear = yr.reno.value;

    var bd = work.match(/(?<![\d.,])(\d)\s*(υ\/δ|υπν[α-ω.]*|κρεβατοκαμαρ[α-ω]*)/);
    if (bd) out.bedrooms = parseInt(bd[1], 10);
    else if (/(?<![α-ω])δυαρι(?![α-ω])/.test(work)) out.bedrooms = 1;
    else if (/(?<![α-ω])τριαρι(?![α-ω])/.test(work)) out.bedrooms = 2;
    else if (/(?<![α-ω])τεσσαρι(?![α-ω])/.test(work)) out.bedrooms = 3;

    /* lift */
    var noLift = findAll("(χωρισ|ανευ|δεν\\s+(εχει|διαθετει|υπαρχει))\\s+(ασανσερ|ανελκυστηρα)", work);
    if (noLift.length) { out.lift = false; out.spans.push({ start: noLift[0].index, end: noLift[0].end, kind: "bad" }); }
    else if (/(ασανσερ|ανελκυστηρ)/.test(work)) out.lift = true;

    /* terms */
    var seen = {}, hits = {};
    TERMS.forEach(function (t) {
      findAll(t.re, work).forEach(function (h) {
        var kind = t.kind, neg = negated(work, h.index);
        if (t.id === "renovated" && (hits.needs_reno || hits.part_reno) && near(work, h.index, h.end, /(χρηζει|θελει|μερικ)/, 24, 0)) return;
        if (t.kind === "bad" && neg) return;
        if (t.id === "regularised" && /(δεν|μη|μην|οχι|χωρισ)\s+([α-ω]+\s+)?$/.test(work.slice(Math.max(0, h.index - 16), h.index))) return;
        if (t.id === "lien" && (hits.free_of_liens || []).some(function (f) { return h.index >= f.index && h.index < f.end + 40; })) return;
        hits[t.id] = hits[t.id] || [];
        hits[t.id].push(h);
        out.spans.push({ start: h.index, end: h.end, kind: kind, term: t.id });
        if (!seen[t.id]) { seen[t.id] = true; out.signals.push(t.id); }
      });
    });

    /* seller */
    var privateHit = hits.private || hits.no_agent || hits.no_agents || hits.from_owner;
    var brokerHit = hits.agent_fee || hits.agency || hits.exclusive || hits.listing_code || hits.viewing_fee;
    if (out.source === "eauction") { out.seller = "auction"; out.priceType = "starting_bid"; }
    else if (privateHit && !brokerHit) out.seller = "private";
    else if (brokerHit && !privateHit) out.seller = "broker";
    else if (brokerHit && privateHit) { out.seller = "unknown"; out.notes.push("The text points both at a private seller and at an agent: ask who is selling."); }

    /* condition */
    if (hits.needs_reno || hits.original) out.condition = "unrenovated";
    else if (hits.part_reno) out.condition = "partial";
    else if (hits.renovated) out.condition = "renovated";

    /* legal warning signs */
    TERMS.forEach(function (t) { if (t.flag && hits[t.id] && out.flags.indexOf(t.flag) < 0 && t.flag !== "unpermitted" && t.flag !== "semi_outdoor" && t.flag !== "lien") out.flags.push(t.flag); });
    if (hits.lien && out.source !== "eauction") out.flags.push("lien");
    if (hits.unpermitted) {
      out.flags.push(hits.regularised ? "regularised" : "unpermitted");
    } else if (hits.regularised && (hits.semi_outdoor || /αυθαιρε/.test(work))) out.flags.push("regularised");
    else if (hits.semi_outdoor && /(κλειστ|κλεισμεν)/.test(work)) out.flags.push("semi_outdoor");

    /* a share of the flat, as opposed to the flat's ordinary share of the plot */
    findAll("εξ\\s+αδιαιρετου|εξ\\s*αδ\\.|ιδανικ[α-ω]+\\s+μεριδι[α-ω]+", work).forEach(function (h) {
      var before = work.slice(Math.max(0, h.index - 44), h.index), after = work.slice(h.end, h.end + 22);
      var wide = work.slice(Math.max(0, h.index - 70), h.end + 70);
      var land = /(χιλιοστ|‰|\/\s*1\.?000|οικοπεδ|συνιδιοκτησ)/.test(wide);
      var frac = /(?<![\d/])(\d{1,2})\s*\/\s*(\d{1,2})(?![\d/])/.exec(before) || /^\s*(?:[α-ω]+\s+){0,2}(\d{1,2})\s*\/\s*(\d{1,2})(?![\d/])/.exec(after);
      var small = frac && parseInt(frac[2], 10) >= 2 && parseInt(frac[2], 10) <= 32 && parseInt(frac[1], 10) < parseInt(frac[2], 10);
      /* a small fraction such as 1/2 means a share of the flat; next to plot wording alone it is the normal share of the land */
      var isShare = small || !land;
      if (isShare && out.flags.indexOf("fractional") < 0) {
        out.flags.push("fractional");
        out.spans.push({ start: h.index, end: h.end, kind: "bad", term: "fractional" });
        if (out.signals.indexOf("fractional") < 0) out.signals.push("fractional");
      }
    });

    /* is it a flat at all */
    var isFlat = /(διαμερισμ|γκαρσονιερ|μεζονετ|οροφοδιαμερισμ|δυαρι|τριαρι|τεσσαρι|στουντιο|studio|ρετιρε)/.test(work);
    if (!isFlat && /(καταστημα|οικοπεδ[οα]|αγροτεμαχι|γραφειο[υ]?\s|αποθηκη\s+\d|βιοτεχνι|μονοκατοικια)/.test(work)) out.flags.push("not_flat");
    out.isFlat = isFlat;

    var ad = work.match(/(ημερομηνια|ημ\/νια)\s+(διεξαγωγησ|πλειστηριασμου)\s*[:\-]?\s*(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})/);
    if (ad) out.auctionDate = ad[5] + "-" + ("0" + ad[4]).slice(-2) + "-" + ("0" + ad[3]).slice(-2);

    out.spans.sort(function (x, y) { return x.start - y.start || y.end - x.end; });
    return out;
  }

  /* ---------- the deal maths ---------- */

  function benchmarkFor(areaId, settings) {
    var list = (settings && settings.benchmarks) || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === areaId) return list[i];
    return null;
  }

  function areaLabel(l, settings, lang) {
    var b = benchmarkFor(l.areaId, settings), g = null;
    for (var i = 0; i < GAZETTEER.length; i++) if (GAZETTEER[i].id === l.areaId) g = GAZETTEER[i];
    var name = lang === "el" ? ((b && b.el) || (g && g.el) || (b && b.name) || l.areaName) : ((b && b.name) || (g && g.name) || l.areaName);
    if (!name) return lang === "el" ? "Άγνωστη περιοχή" : "Area not found";
    if (l.sub) {
      var subEl = null;
      if (g) (g.subs || []).forEach(function (s) { if (s.name === l.sub) subEl = s.el; });
      name += " (" + (lang === "el" ? (subEl || l.sub) : l.sub) + ")";
    }
    return name;
  }

  function floorLabel(floor, lang) {
    if (floor === null || floor === undefined || floor === "") return lang === "el" ? "όροφος άγνωστος" : "floor not stated";
    if (lang === "el") {
      if (floor === -1) return "υπόγειο"; if (floor === -0.5) return "ημιυπόγειο"; if (floor === 0) return "ισόγειο"; if (floor === 0.5) return "υπερυψωμένο ισόγειο";
      return floor + "ος όροφος";
    }
    if (floor === -1) return "basement"; if (floor === -0.5) return "semi-basement"; if (floor === 0) return "ground floor"; if (floor === 0.5) return "raised ground floor";
    var s = ["th", "st", "nd", "rd"], v = floor % 100;
    return floor + (s[(v - 20) % 10] || s[v] || s[0]) + " floor";
  }

  function computeDeal(l, settings) {
    var s = settings || DEFAULT_SETTINGS;
    var d = { ok: false, missing: [], flags: [] };
    var bench = benchmarkFor(l.areaId, s);
    d.bench = bench ? bench.eurSqm : null;

    /* warning signs: the ones read from the text plus the ones that follow from floor, lift and source */
    var ids = (l.flags || []).slice();
    function add(id) { if (ids.indexOf(id) < 0) ids.push(id); }
    function drop(id) { var i = ids.indexOf(id); if (i >= 0) ids.splice(i, 1); }
    ["basement", "semi_basement", "ground", "no_lift", "lift_unknown", "auction"].forEach(drop);
    if (l.floor === -1) add("basement");
    if (l.floor === -0.5) add("semi_basement");
    if (l.floor === 0 || l.floor === 0.5) add("ground");
    if (typeof l.floor === "number" && l.floor >= 3) {
      if (l.lift === false) add("no_lift");
      else if (l.lift !== true) add("lift_unknown");
    }
    if (l.source === "eauction" || l.priceType === "starting_bid") add("auction");
    ids.sort(function (x, y) { return FLAG_ORDER.indexOf(x) - FLAG_ORDER.indexOf(y); });
    d.flags = ids;
    d.red = ids.filter(function (id) { return FLAGS[id] && FLAGS[id].sev === "red"; });
    d.amber = ids.filter(function (id) { return FLAGS[id] && FLAGS[id].sev === "amber"; });

    if (!(l.price > 0)) d.missing.push("price");
    if (!(l.sqm > 0)) d.missing.push("size");
    if (d.missing.length) return d;

    d.askSqm = l.price / l.sqm;
    d.closing = l.price * s.closingPct / 100;
    d.agent = l.seller === "broker" ? l.price * s.agentPct / 100 : 0;
    d.refurbShare = l.condition === "renovated" ? 0 : l.condition === "partial" ? 0.5 : 1;
    d.refurb = l.sqm * s.refurbPerSqm * d.refurbShare;
    d.allIn = l.price + d.closing + d.agent + d.refurb;
    if (!bench) { d.missing.push("benchmark"); return d; }

    d.floorDiscPct = l.floor !== null && l.floor !== undefined && l.floor < 0 ? s.basementDiscPct : (l.floor === 0 || l.floor === 0.5) ? s.groundDiscPct : 0;
    d.value = l.sqm * bench.eurSqm * (1 - d.floorDiscPct / 100);
    d.spread = d.value - d.allIn;
    d.spreadPct = d.spread / d.allIn * 100;
    d.belowCompPct = (1 - d.askSqm / bench.eurSqm) * 100;
    /* the asking price at which the spread would reach the target */
    var t = (s.targetSpreadPct || 20) / 100;
    d.priceThatWorks = Math.max(0, (d.value / (1 + t) - d.refurb) / (1 + s.closingPct / 100 + (l.seller === "broker" ? s.agentPct / 100 : 0)));

    /* score: 1 at no spread, 10 at a 40% spread, straight line between; warning signs take points off */
    var raw = 1 + 9 * Math.max(0, Math.min(1, d.spreadPct / 40));
    var penalty = 0, cap = 10;
    ids.forEach(function (id) { var f = FLAGS[id]; if (!f) return; penalty += f.penalty || 0; if (f.cap) cap = Math.min(cap, f.cap); });
    d.rawScore = raw; d.penalty = penalty; d.cap = cap;
    d.blocker = ids.filter(function (id) { return FLAGS[id] && FLAGS[id].cap; })[0] || null;
    d.comparable = !d.blocker;
    d.score = Math.max(1, Math.min(cap, Math.round(raw - penalty)));
    d.ok = true;
    return d;
  }

  /* the feed's rule: cheap per square metre, or far enough below the renovated benchmark */
  function isOutlier(l, settings, thresholds) {
    var t = thresholds || { maxAskEurSqm: 2300, minBelowCompPct: 25 };
    if (!(l.price > 0) || !(l.sqm > 0)) return { outlier: false, reason: "no price or size" };
    var ask = l.price / l.sqm, bench = benchmarkFor(l.areaId, settings || DEFAULT_SETTINGS);
    if (ask <= t.maxAskEurSqm) return { outlier: true, reason: "asking " + Math.round(ask) + " EUR/sqm, at or under " + t.maxAskEurSqm };
    if (bench) {
      var below = (1 - ask / bench.eurSqm) * 100;
      if (below >= t.minBelowCompPct) return { outlier: true, reason: Math.round(below) + "% below the renovated benchmark" };
    }
    return { outlier: false, reason: "not cheap enough" };
  }

  /* ---------- words ---------- */

  function eur(n, lang) {
    if (n === null || n === undefined || isNaN(n)) return "n/a";
    var r = Math.round(n), neg = r < 0, s = String(Math.abs(r)).replace(/\B(?=(\d{3})+(?!\d))/g, lang === "el" ? "." : ",");
    return lang === "el" ? (neg ? "-" : "") + s + " €" : (neg ? "-€" : "€") + s;
  }
  function pct(n) { return (n >= 0 ? "+" : "") + (Math.abs(n) < 10 ? (Math.round(n * 10) / 10) : Math.round(n)) + "%"; }
  function sqmText(n) { return (Math.round(n * 10) / 10) + ""; }

  function sellerLabel(l, lang) {
    var map = {
      en: { private: "private seller, no agent", broker: "through an agent", auction: "court or bank auction", unknown: "seller type not stated" },
      el: { private: "ιδιώτης, χωρίς μεσίτη", broker: "μέσω μεσίτη", auction: "πλειστηριασμός", unknown: "άγνωστος πωλητής" }
    };
    return map[lang === "el" ? "el" : "en"][l.seller || "unknown"];
  }

  function flagText(id, l, lang) {
    var f = FLAGS[id]; if (!f) return id;
    if (lang === "el") return f.el;
    if (id === "no_lift" || id === "lift_unknown") return f.en + " (" + floorLabel(l.floor) + ")";
    return f.en;
  }

  function headline(l, settings, lang) {
    var parts = [areaLabel(l, settings, lang)];
    if (l.sqm) parts.push(sqmText(l.sqm) + (lang === "el" ? " τ.μ." : " sqm"));
    if (l.floor !== null && l.floor !== undefined) parts.push(floorLabel(l.floor, lang));
    if (l.year) parts.push(lang === "el" ? "κατασκευή " + l.year : "built " + l.year);
    return parts.join(" · ");
  }

  /* two lines: the numbers, then what to do about them */
  function verdict(l, d, settings) {
    var s = settings || DEFAULT_SETTINGS, area = areaLabel(l, s);
    if (d.missing.indexOf("price") >= 0 || d.missing.indexOf("size") >= 0) {
      var need = d.missing.filter(function (m) { return m !== "benchmark"; }).join(" or ");
      return ["Could not find the " + need + " in the text, so there are no deal numbers yet.", "Type the missing figure into the boxes below and the maths fills in."];
    }
    if (d.missing.indexOf("benchmark") >= 0) {
      return [(l.areaId ? area : "No neighbourhood found") + ": asking " + eur(l.price) + " for " + sqmText(l.sqm) + " sqm, which is " + eur(d.askSqm) + " per sqm, about " + eur(d.allIn) + " all-in after fees and renovation.",
        l.areaId ? "There is no renovated price per sqm stored for " + area + " yet. Add one under Benchmarks to see the spread and a score." : "Pick the neighbourhood below to see the spread and a score."];
    }
    var priceWord = l.priceType === "starting_bid" ? "Starting bid" : "Asking";
    var one = priceWord + " " + eur(l.price) + " for " + sqmText(l.sqm) + " sqm in " + area + " is " + eur(d.askSqm) + " per sqm, against " + eur(d.bench) + " renovated. All-in about " + eur(d.allIn) + ", worth about " + eur(d.value) + " done up: a spread of " + eur(d.spread) + " (" + pct(d.spreadPct) + ").";
    var two;
    var blocker = d.blocker;
    if (blocker) one = priceWord + " " + eur(l.price) + " for " + sqmText(l.sqm) + " sqm in " + area + " is " + eur(d.askSqm) + " per sqm, against " + eur(d.bench) + " renovated. That looks very cheap, and the reason is in the small print.";
    var shorts = d.red.concat(d.amber.filter(function (id) { return FLAGS[id].penalty > 0; })).map(function (id) { return FLAGS[id].short; });
    var works = d.priceThatWorks > 0 ? eur(Math.floor(d.priceThatWorks / 1000) * 1000) : null;
    if (blocker) {
      two = "Score " + d.score + "/10. The renovated-flat value does not apply, because " + FLAGS[blocker].blocker + ". Pass unless you want that structure.";
    } else if (d.spread <= 0) {
      two = "Score " + d.score + "/10. No margin at this price" + (works ? "; it starts to work at about " + works + " (" + (s.targetSpreadPct || 20) + "% spread)." : ".") + (shorts.length ? " Also: " + shorts.join(", ") + "." : "");
    } else {
      var lead = d.score >= 8 ? "Strong on the numbers." : d.score >= 5 ? "A workable margin." : "A thin margin" + (works && d.priceThatWorks < l.price ? "; it works at about " + works + "." : ".");
      var check = shorts.length ? " Check first: " + shorts.join(", ") + "." : (l.raw ? " No red flags in the text." : " No red flags stated in the listing.");
      var room = "";
      if (l.seller === "private") {
        var why = (l.signals || []).indexOf("inheritance") >= 0 ? "Private seller and an inheritance sale" : (l.signals || []).indexOf("negotiable") >= 0 ? "Private seller and the price is marked negotiable" : null;
        if (why) room = " " + why + ", so there may be room on price.";
      }
      two = "Score " + d.score + "/10. " + lead + check + room;
    }
    return [one, two];
  }

  function fmtDate(iso, lang) {
    if (!iso) return "";
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso); if (!m) return iso;
    var en = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return lang === "el" ? parseInt(m[3], 10) + "/" + parseInt(m[2], 10) + "/" + m[1] : parseInt(m[3], 10) + " " + en[parseInt(m[2], 10) - 1] + " " + m[1];
  }

  /* a short summary to paste into WhatsApp; *stars* show as bold there */
  function brief(l, d, settings, lang) {
    var s = settings || DEFAULT_SETTINGS, el = lang === "el", lines = [];
    lines.push("*" + headline(l, s, lang) + "*");
    var auction = l.priceType === "starting_bid";
    if (!(l.price > 0) || !(l.sqm > 0)) {
      lines.push(el ? "Λείπει τιμή ή εμβαδόν." : "Price or size missing from the listing.");
    } else {
      lines.push((el ? (auction ? "Τιμή πρώτης προσφοράς " : "Ζητούμενη τιμή ") : (auction ? "Starting bid " : "Asking ")) + eur(l.price, lang) + " = " + eur(d.askSqm, lang) + (el ? "/τ.μ." : "/sqm") + " · " + sellerLabel(l, lang));
      var sum = eur(l.price, lang) + " + " + (el ? "έξοδα " : "fees ") + eur(d.closing + d.agent, lang) + " + " + (el ? "ανακαίνιση " : "refurb ") + eur(d.refurb, lang) + " = " + eur(d.allIn, lang);
      lines.push((el ? "Συνολικό κόστος: " : "All-in: ") + sum);
      if (d.ok && !d.comparable) {
        lines.push(el ? "Η σύγκριση με ανακαινισμένο διαμέρισμα δεν ισχύει εδώ. Βαθμολογία " + d.score + "/10" : "The renovated-flat comparison does not apply here. Score " + d.score + "/10");
      } else if (d.ok) {
        lines.push((el ? "Αξία μετά την ανακαίνιση: περίπου " : "Renovated value: about ") + eur(d.value, lang) + " (" + sqmText(l.sqm) + (el ? " τ.μ. × " : " sqm × ") + eur(d.bench, lang) + (d.floorDiscPct ? (el ? ", μείον " : ", less ") + d.floorDiscPct + "%" + (el ? " λόγω ορόφου" : " for the floor") : "") + ")");
        lines.push((el ? "Περιθώριο: " : "Spread: ") + eur(d.spread, lang) + " (" + pct(d.spreadPct) + ") · " + (el ? "Βαθμολογία " : "Score ") + d.score + "/10");
      }
    }
    var warn = d.red.concat(d.amber).map(function (id) { return el ? FLAGS[id].el : FLAGS[id].short; });
    lines.push((el ? "Προσοχή: " : "Red flags: ") + (warn.length ? warn.join("; ") : l.raw ? (el ? "δεν βρέθηκε κάτι στο κείμενο" : "none found in the text") : (el ? "δεν αναφέρεται κάτι στην αγγελία" : "none stated in the listing")));
    var src = (l.agency ? l.agency : SOURCES[l.source] ? SOURCES[l.source][el ? "el" : "en"] : (el ? "Άλλη πηγή" : "Other")) + (l.seen ? " · " + fmtDate(l.seen, lang) : "");
    if (l.auctionDate) src += (el ? " · πλειστηριασμός " : " · auction ") + fmtDate(l.auctionDate, lang);
    lines.push((el ? "Πηγή: " : "Source: ") + src);
    if (l.url) lines.push((el ? "Σύνδεσμος: " : "Link: ") + l.url);
    if (l.sample) lines.push(el ? "ΔΕΙΓΜΑ: επινοημένη αγγελία για δοκιμή, όχι πραγματική." : "SAMPLE DATA: an invented listing for testing, not a real one.");
    return lines.join("\n");
  }

  /* one English sentence or two built from what was recognised. Not a full translation. */
  function summary(l, settings) {
    var s = settings || DEFAULT_SETTINGS, bits = [];
    var what = (l.signals || []).indexOf("studio") >= 0 ? "Studio" : "Flat";
    var first = what + (l.priceType === "starting_bid" ? " up for auction" : " for sale") + (l.areaId ? " in " + areaLabel(l, s) : "");
    if (l.sqm) first += ", " + sqmText(l.sqm) + " sqm";
    if (l.floor !== null && l.floor !== undefined) first += ", " + floorLabel(l.floor);
    if (l.year) first += ", built " + l.year;
    if (l.bedrooms) first += ", " + l.bedrooms + (l.bedrooms === 1 ? " bedroom" : " bedrooms");
    if (l.price) first += ", " + (l.priceType === "starting_bid" ? "starting bid " : "asking ") + eur(l.price);
    bits.push(first + ".");
    var said = [];
    TERMS.forEach(function (t) {
      if ((l.signals || []).indexOf(t.id) < 0) return;
      if (["flat", "studio", "for_sale", "two_room", "three_room", "starting_bid", "auction"].indexOf(t.id) >= 0) return;
      said.push(t.en);
    });
    if ((l.signals || []).indexOf("fractional") >= 0) said.push("a share of the flat (εξ αδιαιρέτου)");
    if (l.lift === true) said.push("lift"); if (l.lift === false) said.push("no lift");
    if (said.length) bits.push("The text says: " + said.join("; ") + ".");
    return bits.join(" ");
  }

  /* ---------- invented listings with known right answers: used by the tests, not shown on the page ---------- */

  var SAMPLES = [
    { id: "sample-01", source: "facebook", seen: "2026-12-29",
      raw: "ΠΩΛΕΙΤΑΙ από ιδιώτη διαμέρισμα 74 τ.μ. στις Τζιτζιφιές Καλλιθέας, 3ος όροφος, κατασκευή 1972. Διαμπερές, 2 υπνοδωμάτια, ασανσέρ. Χρήζει ανακαίνισης. Κληρονομιά, τα αδέρφια θέλουμε να κλείσει άμεσα. 5 λεπτά με τα πόδια από το Ίδρυμα Σταύρος Νιάρχος. Τιμή 148.000€. Χωρίς μεσίτες παρακαλώ.",
      expect: { areaId: "kallithea", sub: "Tzitzifies", price: 148000, sqm: 74, floor: 3, year: 1972, seller: "private", lift: true, flags: [] } },
    { id: "sample-02", source: "facebook", seen: "2026-12-28",
      raw: "Παλαιό Φάληρο, Αμφιθέα. Διαμέρισμα 2ου ορόφου 82 τμ του 1976, σε αρχική κατάσταση, θέλει ολική ανακαίνιση. Γωνιακό, φωτεινό, με ασανσέρ και αποθήκη στο υπόγειο. 10 λεπτά από το ΚΠΙΣΝ και τη θάλασσα. 168.000 ευρώ. Ιδιώτης, μεσίτες αποκλείονται.",
      expect: { areaId: "palaio-faliro", sub: "Amfithea", price: 168000, sqm: 82, floor: 2, year: 1976, seller: "private", lift: true, flags: [] } },
    { id: "sample-03", source: "classifieds", seen: "2026-12-27",
      raw: "Νέα Σμύρνη, κέντρο. Πωλείται διαμέρισμα 68 τ.μ., 1ος όροφος, 2 υ/δ, έτος κατασκευής 1969. Χρήζει ανακαίνισης. Τιμή: 155.000 €. Κωδικός ακινήτου: 48211. Μεσιτική αμοιβή 2% + ΦΠΑ. Η υπόδειξη γίνεται από το γραφείο μας.",
      expect: { areaId: "nea-smyrni", price: 155000, sqm: 68, floor: 1, year: 1969, seller: "broker", flags: [] } },
    { id: "sample-04", source: "eauction", seen: "2026-12-22", auctionDate: "2027-02-17",
      raw: "ΠΕΡΙΛΗΨΗ ΚΑΤΑΣΧΕΤΗΡΙΑΣ ΕΚΘΕΣΗΣ ΑΚΙΝΗΤΗΣ ΠΕΡΙΟΥΣΙΑΣ. Ένα διαμέρισμα του τετάρτου (Δ΄) υπέρ το ισόγειο ορόφου πολυκατοικίας στο Μοσχάτο Αττικής, επιφανείας 90,60 τ.μ., με ποσοστό συνιδιοκτησίας εξ αδιαιρέτου στο οικόπεδο 62/1000, κατά πλήρη κυριότητα. Έτος κατασκευής 1981. Τιμή πρώτης προσφοράς: 142.000,00 €. Ημερομηνία πλειστηριασμού: 17/02/2027.",
      expect: { areaId: "moschato", price: 142000, sqm: 90.6, floor: 4, year: 1981, seller: "auction", flags: [] } },
    { id: "sample-05", source: "facebook", seen: "2026-12-26",
      raw: "ΕΥΚΑΙΡΙΑ στον Άλιμο (Κάτω Καλαμάκι), 300 μέτρα από τη θάλασσα! Ημιυπόγειο διαμέρισμα 55 τ.μ., κατασκευή 1979, άδειο, θέλει φρεσκάρισμα. Μόνο 79.000 ευρώ. Από ιδιοκτήτη.",
      expect: { areaId: "alimos", sub: "Kalamaki", price: 79000, sqm: 55, floor: -0.5, year: 1979, seller: "private", flags: [] } },
    { id: "sample-06", source: "classifieds", seen: "2026-12-24",
      raw: "Πωλείται η ψιλή κυριότητα διαμερίσματος 85 τ.μ., 2ου ορόφου, Καλλιθέα (Χαροκόπου), κατασκευή 1978. Η επικαρπία παραμένει στην ιδιοκτήτρια (82 ετών). Τιμή 95.000 ευρώ. Ιδιώτης.",
      expect: { areaId: "kallithea", sub: "Charokopou", price: 95000, sqm: 85, floor: 2, year: 1978, seller: "private", flags: ["bare_ownership"] } },
    { id: "sample-07", source: "eauction", seen: "2026-12-20", auctionDate: "2027-01-27",
      raw: "Το 1/2 εξ αδιαιρέτου της πλήρους κυριότητας ενός διαμερίσματος του πρώτου (Α΄) ορόφου, επιφανείας 104,00 τ.μ., σε πολυκατοικία στο Παλαιό Φάληρο Αττικής, έτους κατασκευής 1984. Τιμή πρώτης προσφοράς: 98.000,00 €. Ημερομηνία πλειστηριασμού: 27/01/2027.",
      expect: { areaId: "palaio-faliro", price: 98000, sqm: 104, floor: 1, year: 1984, seller: "auction", flags: ["fractional"] } },
    { id: "sample-08", source: "facebook", seen: "2026-12-23",
      raw: "Νέα Σμύρνη, κοντά στην πλατεία. Διαμέρισμα 4ου ορόφου χωρίς ασανσέρ, 62 τ.μ., του 1965. Παλαιό αλλά φωτεινό, θέλει ολική ανακαίνιση. 118.000 ευρώ, συζητήσιμη. Ιδιώτης.",
      expect: { areaId: "nea-smyrni", price: 118000, sqm: 62, floor: 4, year: 1965, seller: "private", lift: false, flags: [] } },
    { id: "sample-09", source: "classifieds", seen: "2026-12-21",
      raw: "Μοσχάτο, προς θάλασσα. Διαμέρισμα 100 τ.μ. 2ου ορόφου, κατασκευής 1985, 3 υ/δ, με κλειστό ημιυπαίθριο (αυθαίρετο, δεν έχει τακτοποιηθεί). Χρειάζεται ανακαίνιση. Τιμή 189.000€. Πωλείται από ιδιώτη.",
      expect: { areaId: "moschato", price: 189000, sqm: 100, floor: 2, year: 1985, seller: "private", flags: ["unpermitted"] } },
    { id: "sample-10", source: "eauction", seen: "2026-12-18", auctionDate: "2027-03-10",
      raw: "Ένα διαμέρισμα του πέμπτου (Ε΄) ορόφου πολυκατοικίας που βρίσκεται στην Καλλιθέα Αττικής, επιφανείας 58,30 τ.μ., με ποσοστό συνιδιοκτησίας στο οικόπεδο 41 χιλιοστά εξ αδιαιρέτου, κατά πλήρη κυριότητα. Η πολυκατοικία διαθέτει ανελκυστήρα. Έτος κατασκευής 1974. Τιμή πρώτης προσφοράς: 84.000,00 €. Ημερομηνία πλειστηριασμού: 10/03/2027.",
      expect: { areaId: "kallithea", price: 84000, sqm: 58.3, floor: 5, year: 1974, seller: "auction", lift: true, flags: [] } }
  ];

  /* examples for the paste box */
  var EXAMPLES = [
    { label: "Facebook group post", source: "facebook",
      text: "Πωλείται διαμέρισμα στην Καλλιθέα, κοντά στο Ίδρυμα Νιάρχου 🏠\n78 τ.μ., 3ος όροφος, κατασκευή 1974, διαμπερές, με ασανσέρ.\nΧρήζει ανακαίνισης, είναι κληρονομιά από τη γιαγιά μας.\nΤιμή 152.000€ (συζητήσιμη). Ιδιώτης, χωρίς μεσίτη." },
    { label: "Classified with problems", source: "classifieds",
      text: "ΕΥΚΑΙΡΙΑ! Π. Φάληρο, ρετιρέ 5ου ορόφου 70 τ.μ. χωρίς ασανσέρ, του 1968, παλαιό. Πωλείται το 50% εξ αδιαιρέτου. Υπάρχει αυθαίρετο δωμάτιο στην ταράτσα. Τιμή 85.000 ευρώ. Μεσιτική αμοιβή 2%." },
    { label: "WhatsApp message", source: "whatsapp",
      text: "Καλησπέρα, έχω ένα δυάρι στο Καλαμάκι, 1ος, 58τμ, του '75, θέλει δουλειά. Το δίνω 125 χιλ. Είναι από τον πατέρα μου, χωρίς μεσιτικά." }
  ];

  function buildSamples() {
    return SAMPLES.map(function (s) {
      var l = parseListing(s.raw, { source: s.source });
      l.id = s.id; l.seen = s.seen; l.sample = true; l.url = null;
      if (s.auctionDate) l.auctionDate = s.auctionDate;
      return l;
    });
  }

  return {
    DEFAULT_SETTINGS: DEFAULT_SETTINGS, SOURCES: SOURCES, GAZETTEER: GAZETTEER, FLAGS: FLAGS, TERMS: TERMS,
    SAMPLES: SAMPLES, EXAMPLES: EXAMPLES, buildSamples: buildSamples,
    fold: fold, toNumber: toNumber, parseListing: parseListing, computeDeal: computeDeal, isOutlier: isOutlier,
    benchmarkFor: benchmarkFor, areaLabel: areaLabel, floorLabel: floorLabel, headline: headline, sellerLabel: sellerLabel,
    flagText: flagText, verdict: verdict, brief: brief, summary: summary, eur: eur, pct: pct, sqmText: sqmText, fmtDate: fmtDate
  };
});
