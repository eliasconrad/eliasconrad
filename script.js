const sprachKnoepfe = document.querySelectorAll("[data-sprache]");
const umschalter = document.querySelector(".umschalter");
const translatableItems = document.querySelectorAll("[data-i18n]");
const metaDescription = document.querySelector('meta[name="description"]');
const localTime = document.querySelector("[data-local-time]");

/*
 * Titel und Beschreibung stehen hier UND im Kopf der Seite. Das ist eine Doppelung mit Tuecke:
 * Was hier steht, ueberschreibt beim Laden, was dort steht. Wer nur das <meta>-Tag anpasst,
 * aendert die Vorschau in der Suche nicht - ein Besucher sieht die alte Fassung, sobald das
 * Skript gelaufen ist. Beide Stellen muessen zusammenpassen.
 */
const metaCopy = {
  de: "Elias Conrad aus Pfarrkirchen: Gründer der Lern-App Scooly und von Elias Conrad Services. Baut Websites, Marken und digitale Produkte.",
  en: "Elias Conrad from Pfarrkirchen, Germany: founder of the learning app Scooly and of Elias Conrad Services. Builds websites, brands and digital products.",
};

/*
 * Der Titel trägt in beiden Sprachen denselben Zusatz. Vorher hiess die deutsche Fassung nur
 * "Elias Conrad" - genau der Titel, den auch die Seite des gleichnamigen Gitarristen trägt.
 */
const titleCopy = {
  de: "Elias Conrad - Gründer von Scooly",
  en: "Elias Conrad - Founder of Scooly",
};

/* Die helle Flaeche im Umschalter gleitet unter den aktiven Knopf.
   Gemessen statt geraten: "Deutsch" und "English" sind verschieden breit. */
function umschalterSetzen() {
  if (!umschalter) return;
  const aktiv = umschalter.querySelector('[aria-pressed="true"]');
  if (!aktiv) return;
  umschalter.style.setProperty("--x", `${aktiv.offsetLeft}px`);
  umschalter.style.setProperty("--breite", `${aktiv.offsetWidth}px`);
}

/* Themenseiten haben ihre Sprache fest im HTML (eigene Adresse je Sprache).
   Dort schaltet der Umschalter die Seite, nicht den Text. */
const festeSprache = document.documentElement.dataset.festeSprache || "";

function setLanguage(language) {
  const nextLanguage = language === "en" ? "en" : "de";

  if (festeSprache && nextLanguage !== festeSprache) return;

  document.documentElement.lang = nextLanguage;
  if (document.querySelector('link[rel="canonical"][href="https://www.eliasconrad.eu/"]')) {
    document.title = titleCopy[nextLanguage];
  }

  if (metaDescription) {
    metaDescription.setAttribute("content", metaCopy[nextLanguage]);
  }

  translatableItems.forEach((item) => {
    const translation = item.dataset[nextLanguage];
    if (translation) {
      item.innerHTML = translation;
    }
  });

  sprachKnoepfe.forEach((knopf) => {
    knopf.setAttribute("aria-pressed", String(knopf.dataset.sprache === nextLanguage));
  });
  umschalterSetzen();

  /*
   * Die Vorschau beim Teilen zieht aus den og-/twitter-Angaben, nicht aus <title>. Ohne diese
   * Zeilen traegt ein geteilter englischer Link eine deutsche Vorschau.
   */
  const adresse =
    nextLanguage === "en" ? "https://www.eliasconrad.eu/?lang=en" : "https://www.eliasconrad.eu/";

  const vorschau = [
    ['meta[property="og:title"]', "content", titleCopy[nextLanguage]],
    ['meta[name="twitter:title"]', "content", titleCopy[nextLanguage]],
    ['meta[property="og:image:alt"]', "content", titleCopy[nextLanguage]],
    ['meta[property="og:description"]', "content", metaCopy[nextLanguage]],
    ['meta[name="twitter:description"]', "content", metaCopy[nextLanguage]],
    ['meta[property="og:url"]', "content", adresse],
    ['meta[property="og:locale"]', "content", nextLanguage === "en" ? "en_US" : "de_DE"],
    ['meta[property="og:locale:alternate"]', "content", nextLanguage === "en" ? "de_DE" : "en_US"],
  ];
  vorschau.forEach(([wahl, attribut, wert]) => {
    const el = document.querySelector(wahl);
    if (el) el.setAttribute(attribut, wert);
  });

  const kanonisch = document.querySelector('link[rel="canonical"]');
  if (kanonisch) {
    kanonisch.setAttribute(
      "href",
      nextLanguage === "en" ? "https://www.eliasconrad.eu/?lang=en" : "https://www.eliasconrad.eu/",
    );
  }

  try {
    localStorage.setItem("site-language", nextLanguage);
  } catch (fehler) {
    /* Gesperrter Speicher: Die Wahl gilt dann nur fuer diesen Besuch. */
  }
}

/*
 * Sprachwahl, in dieser Reihenfolge: Adresse, dann Gespeichertes, dann Deutsch.
 *
 * Die Adresse steht vorne, weil `?lang=en` sonst wirkungslos waere, sobald jemand einmal Deutsch
 * gewaehlt hat - und weil genau diese Adresse in `hreflang` steht. Eine Suchmaschine, die sie
 * aufruft, muss dort Englisch vorfinden, sonst sind beide Adressen dieselbe deutsche Seite und
 * die englische Fassung existiert fuer die Suche nicht.
 */
const urlSprache = new URLSearchParams(location.search).get("lang");
let savedLanguage = null;
try {
  savedLanguage = localStorage.getItem("site-language");
} catch (fehler) {
  /* Privates Fenster: dann Deutsch. */
}
// Themenseiten: die Adresse bestimmt die Sprache, nicht die gespeicherte Wahl -
// sonst landet ein geteilter /en/-Link bei Leuten mit Deutsch auf der deutschen Seite.
setLanguage(
  festeSprache ||
    (urlSprache === "en" || urlSprache === "de" ? urlSprache : savedLanguage || "de"),
);

/* ---------------------------------------------------------------------------
 * Alter in Stunden und Minuten
 * ------------------------------------------------------------------------ */

const alterFeld = document.querySelector("[data-alter]");

/*
 * Der Zeitpunkt steht mit ausdruecklichem Zonenversatz da, nicht als "2011-05-23T14:00".
 * Ohne Versatz legt der Browser die Zone des Betrachters zugrunde - in London kaeme dann eine
 * Stunde zu viel heraus, in New York sechs. `+02:00` ist die Sommerzeit, die im Mai 2011 in
 * Deutschland galt.
 */
const GEBURT = new Date("2011-05-23T14:00:00+02:00");

const alterTexte = {
  de: { stunden: "Stunden", minuten: "Minuten", und: "und" },
  en: { stunden: "hours", minuten: "minutes", und: "and" },
};

function updateAlter() {
  if (!alterFeld) return;

  const sprache = document.documentElement.lang === "en" ? "en" : "de";
  const texte = alterTexte[sprache];
  const zahl = new Intl.NumberFormat(sprache === "en" ? "en-GB" : "de-DE");

  const vergangen = Date.now() - GEBURT.getTime();
  const stunden = Math.floor(vergangen / 3600000);
  const minuten = Math.floor((vergangen % 3600000) / 60000);

  alterFeld.textContent =
    `${zahl.format(stunden)} ${texte.stunden} ${texte.und} ${zahl.format(minuten)} ${texte.minuten}`;
}

function updateLocalTime() {
  if (!localTime) {
    return;
  }

  localTime.textContent = new Intl.DateTimeFormat("de-DE", {
    timeZone: "Europe/Berlin",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date());
}

updateLocalTime();
updateAlter();
setInterval(() => {
  updateLocalTime();
  updateAlter();
}, 1000);

sprachKnoepfe.forEach((knopf) => {
  knopf.addEventListener("click", () => {
    const nextLanguage = knopf.dataset.sprache;
    if (nextLanguage === document.documentElement.lang) return;

    if (knopf.dataset.ziel) {
      try {
        localStorage.setItem("site-language", nextLanguage);
      } catch (fehler) {
        /* egal - die Adresse traegt die Sprache ohnehin */
      }
      // Erst die Flaeche gleiten lassen, dann wechseln.
      sprachKnoepfe.forEach((k) => k.setAttribute("aria-pressed", String(k === knopf)));
      umschalterSetzen();
      window.setTimeout(() => { location.href = knopf.dataset.ziel; }, 220);
      return;
    }
    setLanguage(nextLanguage);

    // Die Adresse mitfuehren, damit ein geteilter Link die Sprache mitbringt, die der Absender
    // gesehen hat. `replaceState` statt `pushState`: Der Zurueck-Knopf soll die Seite verlassen
    // und nicht durch Sprachwechsel blaettern.
    const neueAdresse = new URL(location.href);
    if (nextLanguage === "en") {
      neueAdresse.searchParams.set("lang", "en");
    } else {
      neueAdresse.searchParams.delete("lang");
    }
    history.replaceState(null, "", neueAdresse);

    zeigeAktivitaet();
    updateAlter();
  });
});

// Die Schrift aendert die Knopfbreiten, sobald sie geladen ist.
window.addEventListener("resize", umschalterSetzen);
if (document.fonts) document.fonts.ready.then(umschalterSetzen);

/* ---------------------------------------------------------------------------
 * Commit-Aktivität
 *
 * Liest `activity.json`, die von der GitHub Action geschrieben wird. Die Datei enthaelt
 * Projektname, Zeitpunkt und Anzahl - keine Commit-Nachrichten, keine SHAs, keine Dateien.
 * Faellt die Datei aus (fehlt, kaputt, leer), bleibt der Abschnitt versteckt statt einen leeren
 * Kasten zu zeigen.
 * ------------------------------------------------------------------------ */

const aktivitaetsBereich = document.querySelector("#aktivitaet");
const aktivitaetsListe = document.querySelector("[data-aktivitaet-liste]");
const aktivitaetsSumme = document.querySelector("[data-aktivitaet-summe]");

let aktivitaet = null;

const aktivitaetsTexte = {
  de: {
    summe: (d) => `(${d.commitsGesamt} Commits in ${d.projekteGesamt} Projekten, ${d.zeitraumTage} Tage - die letzten ${d.zeigt})`,
    heute: "heute",
    gestern: "gestern",
  },
  en: {
    summe: (d) => `(${d.commitsGesamt} commits across ${d.projekteGesamt} projects, ${d.zeitraumTage} days - showing the last ${d.zeigt})`,
    heute: "today",
    gestern: "yesterday",
  },
};

/* Kalendertage vergleichen, nicht Stunden: Ein Commit um 23:50 ist gestern, auch wenn er
   weniger als 24 Stunden her ist. */
function tagesAbstand(datum, jetzt) {
  const a = new Date(datum.getFullYear(), datum.getMonth(), datum.getDate());
  const b = new Date(jetzt.getFullYear(), jetzt.getMonth(), jetzt.getDate());
  return Math.round((b - a) / 86400000);
}

function tagLabel(datum, sprache) {
  const texte = aktivitaetsTexte[sprache];
  const abstand = tagesAbstand(datum, new Date());

  if (abstand === 0) return texte.heute;
  if (abstand === 1) return texte.gestern;

  return new Intl.DateTimeFormat(sprache === "en" ? "en-GB" : "de-DE", {
    day: "2-digit",
    month: "2-digit",
  }).format(datum);
}

function zeigeAktivitaet() {
  if (!aktivitaet || !aktivitaetsBereich || !aktivitaetsListe) return;

  const sprache = document.documentElement.lang === "en" ? "en" : "de";
  const texte = aktivitaetsTexte[sprache];

  aktivitaetsListe.innerHTML = "";

  /*
   * Das Datum steht nur in der ersten Zeile eines Tages. Ohne das wiederholt sich bei vierzig
   * Commits vom selben Nachmittag vierzigmal "gestern", und man sieht der Liste nicht mehr an,
   * wo ein Tag aufhoert. Es faellt kein Commit weg - nur die Beschriftung.
   */
  let letzterTag = null;

  aktivitaet.eintraege.forEach((eintrag) => {
    const datum = new Date(eintrag.zeit);
    const zeile = document.createElement("li");

    const beschriftung = tagLabel(datum, sprache);
    const neuerTag = beschriftung !== letzterTag;
    if (neuerTag) zeile.classList.add("commit-tagwechsel");
    letzterTag = beschriftung;

    const tag = document.createElement("span");
    tag.className = "commit-tag";
    tag.textContent = neuerTag ? beschriftung : "";

    const uhr = document.createElement("span");
    uhr.className = "commit-uhr";
    uhr.textContent = new Intl.DateTimeFormat("de-DE", {
      timeZone: "Europe/Berlin",
      hour: "2-digit",
      minute: "2-digit",
    }).format(datum);

    const projekt = document.createElement("span");
    projekt.className = "commit-projekt";
    projekt.textContent = eintrag.projekt;

    // Nur der Anfang der Nachricht, und der ist schon in activity.json abgeschnitten. Hier steht
    // bewusst kein `title`-Attribut: Ein Tooltip mit dem ganzen Satz waere genau das Gegenteil.
    const anfang = document.createElement("span");
    anfang.className = "commit-anfang";
    anfang.textContent = eintrag.anfang || "";

    zeile.append(tag, uhr, projekt, anfang);
    aktivitaetsListe.append(zeile);
  });

  if (aktivitaetsSumme) {
    aktivitaetsSumme.textContent = texte.summe(aktivitaet);
  }

  aktivitaetsBereich.hidden = false;
}

fetch("activity.json", { cache: "no-cache" })
  .then((antwort) => (antwort.ok ? antwort.json() : Promise.reject(antwort.status)))
  .then((daten) => {
    if (!daten || !Array.isArray(daten.eintraege) || daten.eintraege.length === 0) return;
    aktivitaet = daten;
    zeigeAktivitaet();
  })
  .catch(() => {
    /* Kein Netz, keine Datei, kaputtes JSON - der Abschnitt bleibt einfach weg. */
  });

/* ---------------------------------------------------------------------------
 * Cookie-Hinweis
 *
 * Nur ein Hinweis, keine Abfrage: Die Seite setzt keine Cookies, es gibt also nichts
 * einzuwilligen und nichts abzulehnen. Deshalb auch kein Sperrbildschirm - der Kasten liegt
 * unten links und laesst sich wegklicken.
 *
 * Dass er weggeklickt wurde, merkt sich - passend zur Aussage - der localStorage und kein Cookie.
 * ------------------------------------------------------------------------ */

const cookieHinweis = document.querySelector("#cookie-hinweis");
const cookieSchliessen = document.querySelector("[data-cookie-schliessen]");

if (cookieHinweis && cookieSchliessen) {
  let weggeklickt = false;
  try {
    weggeklickt = localStorage.getItem("cookie-hinweis") === "gelesen";
  } catch (fehler) {
    /* Privates Fenster oder gesperrter Speicher: dann eben jedes Mal zeigen. */
  }

  if (!weggeklickt) {
    cookieHinweis.hidden = false;
  }

  function cookieHinweisSchliessen() {
    cookieHinweis.hidden = true;
    try {
      localStorage.setItem("cookie-hinweis", "gelesen");
    } catch (fehler) {
      /* Nicht schlimm - der Hinweis kommt beim naechsten Mal wieder. */
    }
  }

  /*
   * Die Figur ist freiwillig. Liegt keine Datei da, meldet das Bild einen Fehler und der Kasten
   * bleibt schmal - statt ein kaputtes Bildsymbol und eine Luecke im Text zu zeigen.
   */
  const cookieFigur = cookieHinweis.querySelector(".cookie-figur");
  if (cookieFigur) {
    if (cookieFigur.complete && cookieFigur.naturalWidth > 0) {
      cookieHinweis.classList.add("hat-figur");
    } else {
      cookieFigur.addEventListener("load", () => cookieHinweis.classList.add("hat-figur"));
    }
  }

  cookieSchliessen.addEventListener("click", cookieHinweisSchliessen);

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !cookieHinweis.hidden) {
      cookieHinweisSchliessen();
    }
  });
}

/* ---------------------------------------------------------------------------
 * Mailadresse kopieren (die "npm i"-Pille des Vorbilds)
 * ------------------------------------------------------------------------ */

document.querySelectorAll("[data-kopieren]").forEach((knopf) => {
  let uhr = null;
  knopf.addEventListener("click", async () => {
    const text = knopf.dataset.kopieren;
    try {
      await navigator.clipboard.writeText(text);
    } catch (fehler) {
      // Ohne Zwischenablage (http, alter Browser) bleibt der Weg ueber das Mailprogramm.
      location.href = `mailto:${text}`;
      return;
    }
    knopf.classList.add("kopiert");
    window.clearTimeout(uhr);
    uhr = window.setTimeout(() => knopf.classList.remove("kopiert"), 1600);
  });
});

/* ---------------------------------------------------------------------------
 * Projektkarten öffnen einen Dialog.
 *
 * Der volle Text bleibt in der Karte stehen (die Suche liest ihn dort), der
 * Dialog kopiert ihn nur. So gibt es eine Quelle, und die Sprachumschaltung
 * muss nichts doppelt pflegen.
 * ------------------------------------------------------------------------ */

const blatt = document.querySelector(".blatt:not(.inhalt-blatt)");
let blattKarte = null;
// Nur wer per Tastatur geöffnet hat, bekommt den Fokus danach zurück.
let blattPerTastatur = false;

function blattFuellen() {
  if (!blatt || !blattKarte) return;
  const k = blattKarte;
  const q = (sel) => blatt.querySelector(sel);
  const kopf = k.querySelectorAll(".zelle-kopf > *");
  const quelle = kopf[1];

  q("[data-blatt-nummer]").textContent = kopf[0] ? kopf[0].textContent : "";
  q("[data-blatt-domain]").textContent = quelle ? quelle.textContent : "";
  q("[data-blatt-titel]").innerHTML = k.querySelector(".projekt-fuss h3").innerHTML;
  q("[data-blatt-rolle]").textContent = k.querySelector(".projekt-fuss p").textContent;
  q("[data-blatt-text]").innerHTML = k.querySelector(".projekt-text p").innerHTML;

  const kugel = q("[data-blatt-kugel]");
  kugel.className = k.querySelector(".kugel").className;
  kugel.style.filter = k.id === "forma" ? "saturate(0.7)" : "";

  const link = q("[data-blatt-link]");
  const ziel = quelle && quelle.getAttribute("href");
  const extern = ziel && /^https?:/.test(ziel);
  link.hidden = !ziel;
  if (ziel) {
    link.href = ziel;
    if (extern) link.target = "_blank";
    else link.removeAttribute("target");
    link.innerHTML = `<span>${quelle.textContent}</span><svg class="pille-icon" aria-hidden="true"><use href="#i-arrow"/></svg>`;
  }

  const kanaele = q("[data-blatt-kanaele]");
  const mini = k.querySelector(".mini-links");
  kanaele.innerHTML = mini ? mini.innerHTML : "";
}

function blattAuf(karte) {
  if (!blatt) return;
  blattKarte = karte;
  blattFuellen();
  blatt.classList.remove("schliesst");
  blatt.showModal();
}

function blattZu() {
  if (!blatt || !blatt.open || blatt.classList.contains("schliesst")) return;
  const ruhig = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (ruhig) {
    blatt.close();
    return;
  }
  blatt.classList.add("schliesst");
  blatt.addEventListener("animationend", function fertig(e) {
    if (e.target !== blatt) return;
    blatt.removeEventListener("animationend", fertig);
    blatt.classList.remove("schliesst");
    blatt.close();
  });
}

if (blatt) {
  blatt.querySelector("[data-blatt-zu]").addEventListener("click", blattZu);

  // Interner Link (z. B. "anfragen" -> #kontakt): erst schliessen, dann springen.
  blatt.querySelector("[data-blatt-link]").addEventListener("click", (e) => {
    const ziel = e.currentTarget.getAttribute("href") || "";
    if (!ziel.startsWith("#")) return;
    e.preventDefault();
    blatt.close();
    const el = document.getElementById(decodeURIComponent(ziel.slice(1)));
    if (el) sanftScrollen(el.getBoundingClientRect().top + window.scrollY - KOPF_ABSTAND);
  });

  // Klick auf den Schleier ausserhalb des Blatts schliesst.
  blatt.addEventListener("click", (e) => {
    if (e.target === blatt) blattZu();
  });

  // Esc: eigene Ausblendung statt des harten Schliessens.
  blatt.addEventListener("cancel", (e) => {
    e.preventDefault();
    blattZu();
  });

  // Fokus zurück auf die Karte, von der man kam.
  blatt.addEventListener("close", () => {
    const zurueck = blattKarte && blattKarte.querySelector(".zelle-schalter");
    if (zurueck && blattPerTastatur) zurueck.focus({ preventScroll: true });
    blattPerTastatur = false;
  });

  // Sprachwechsel bei offenem Dialog: neu aus der (schon übersetzten) Karte füllen.
  new MutationObserver(() => {
    if (blatt.open) blattFuellen();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
}

// Nur auf Touch-Geräten (Handy, iPad). Mit Maus zeigt die Karte den Text beim Drüberfahren.
const mitMaus = window.matchMedia("(hover: hover) and (pointer: fine)");

document.querySelectorAll(".projekt").forEach((karte) => {
  karte.addEventListener("click", (e) => {
    if (mitMaus.matches || e.target.closest("a")) return;
    blattPerTastatur = e.detail === 0;
    blattAuf(karte);
  });
});

// Wechselt ein Gerät den Eingabemodus (iPad mit Trackpad), soll kein Dialog offen hängen.
mitMaus.addEventListener("change", () => {
  if (mitMaus.matches && blatt && blatt.open) blatt.close();
});

/* ---------------------------------------------------------------------------
 * Einlauf gestaffelt: jede Karte bekommt ihre Stelle als Verzoegerung.
 * ------------------------------------------------------------------------ */

document.querySelectorAll(".raster > .zelle").forEach((zelle, i) => {
  zelle.style.setProperty("--i", String(Math.min(i, 12)));
});

/* ---------------------------------------------------------------------------
 * Navigation: der Punkt, in dessen Bereich man gerade liest, leuchtet.
 * ------------------------------------------------------------------------ */

const navLinks = document.querySelectorAll("[data-nav]");
const navZiele = [
  ["home", document.querySelector(".held")],
  ["projekte", document.querySelector("#scooly")],
  ["einblicke", document.querySelector("#einblicke")],
  ["fragen", document.querySelector("#fragen")],
].filter(([, el]) => el);

function navSetzen() {
  const linie = window.innerHeight * 0.35;
  let aktiv = "home";
  navZiele.forEach(([name, el]) => {
    if (el.getBoundingClientRect().top <= linie) aktiv = name;
  });
  navLinks.forEach((link) => {
    if (link.dataset.nav === aktiv) link.setAttribute("aria-current", "true");
    else link.removeAttribute("aria-current");
  });
}

if (navLinks.length) {
  let wartet = false;
  window.addEventListener("scroll", () => {
    if (wartet) return;
    wartet = true;
    window.requestAnimationFrame(() => {
      navSetzen();
      wartet = false;
    });
  }, { passive: true });
  navSetzen();
}

/* ---------------------------------------------------------------------------
 * Weiches Scrollen zu Abschnitten.
 *
 * Nicht per CSS `scroll-behavior`: Das schaltet der Browser bei "Bewegung
 * reduzieren" ab, und dann springt die Seite. Hier laeuft eine eigene Kurve
 * (langsam an, langsam aus), deren Dauer mit der Strecke waechst. Bei
 * reduzierter Bewegung wird sie nur kuerzer, nicht abgeschaltet.
 * Ein Mausrad oder Finger unterbricht sofort - niemand soll gegen die Seite
 * kaempfen muessen.
 * ------------------------------------------------------------------------ */

const KOPF_ABSTAND = 80;
let scrollLauf = null;

function sanftScrollen(zielY) {
  const start = window.scrollY;
  const max = document.documentElement.scrollHeight - window.innerHeight;
  const ziel = Math.max(0, Math.min(zielY, max));
  const strecke = ziel - start;
  if (Math.abs(strecke) < 2) return;

  // Im Hintergrund-Tab laufen keine Animationsschritte - dann direkt hin.
  if (document.hidden) {
    window.scrollTo(0, ziel);
    return;
  }

  const ruhig = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const dauer = ruhig
    ? 480
    : Math.min(1200, Math.max(550, Math.abs(strecke) * 0.45));
  const kurve = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  if (scrollLauf) cancelAnimationFrame(scrollLauf);
  const beginn = performance.now();

  function schritt(jetzt) {
    const t = Math.min(1, (jetzt - beginn) / dauer);
    window.scrollTo(0, start + strecke * kurve(t));
    scrollLauf = t < 1 ? requestAnimationFrame(schritt) : null;
  }
  scrollLauf = requestAnimationFrame(schritt);
}

function scrollAbbrechen() {
  if (scrollLauf) {
    cancelAnimationFrame(scrollLauf);
    scrollLauf = null;
  }
}
["wheel", "touchstart", "keydown"].forEach((art) =>
  window.addEventListener(art, scrollAbbrechen, { passive: true }),
);

document.addEventListener("click", (e) => {
  const link = e.target.closest('a[href^="#"], a[href^="./#"]');
  if (!link || e.defaultPrevented || e.metaKey || e.ctrlKey) return;
  const hash = link.getAttribute("href").replace(/^\.\//, "");
  if (hash === "#") return;

  // getElementById statt querySelector: Wikipedia-Anker enthalten Punkte, Klammern & Co.
  const ziel = hash === "#home" ? document.body : document.getElementById(decodeURIComponent(hash.slice(1)));
  if (!ziel) return;

  e.preventDefault();
  const y = hash === "#home"
    ? 0
    : ziel.getBoundingClientRect().top + window.scrollY - KOPF_ABSTAND;
  sanftScrollen(y);
  history.replaceState(null, "", hash === "#home" ? location.pathname + location.search : hash);
});

/* ---------------------------------------------------------------------------
 * Themenseiten: Inhaltsverzeichnis markiert den Abschnitt, in dem man liest.
 * Auf schmalen Bildschirmen startet es zugeklappt und klappt nach einem
 * Sprung wieder zu.
 * ------------------------------------------------------------------------ */

const inhalt = document.querySelector(".thema-inhalt");
if (inhalt) {
  const liste = inhalt.querySelector("details");
  const schmal = window.matchMedia("(max-width: 999px)");
  if (schmal.matches && liste) liste.open = false;

  const links = Array.from(inhalt.querySelectorAll('a[href^="#"]'));
  const koepfe = links
    .map((a) => document.getElementById(decodeURIComponent(a.getAttribute("href").slice(1))))
    .filter(Boolean);

  inhalt.addEventListener("click", (e) => {
    if (e.target.closest("a") && schmal.matches && liste) liste.open = false;
  });

  let wartet = false;
  function markieren() {
    wartet = false;
    let aktiv = null;
    for (const k of koepfe) {
      if (k.getBoundingClientRect().top <= 120) aktiv = k;
      else break;
    }
    links.forEach((a) => {
      const an = aktiv && a.getAttribute("href") === `#${aktiv.id}`;
      if (an) a.setAttribute("aria-current", "true");
      else a.removeAttribute("aria-current");
    });
    if (aktiv && !schmal.matches) {
      const a = links.find((l) => l.getAttribute("aria-current"));
      if (a) {
        const r = a.getBoundingClientRect();
        const box = inhalt.getBoundingClientRect();
        if (r.top < box.top + 40 || r.bottom > box.bottom - 40) {
          inhalt.scrollTop += r.top - box.top - box.height / 2;
        }
      }
    }
  }
  window.addEventListener("scroll", () => {
    if (!wartet) {
      wartet = true;
      requestAnimationFrame(markieren);
    }
  }, { passive: true });
  markieren();
}

/* ---------------------------------------------------------------------------
 * Themenseiten auf Handy und Tablet
 *
 * - "Inhalt"-Knopf im Dock oeffnet das Inhaltsverzeichnis als Blatt von unten
 *   (das Verzeichnis oben ist nach dem ersten Scrollen ausser Reichweite).
 * - Das Dock taucht beim Lesen nach unten weg und kommt beim Hochscrollen zurueck.
 * - Duenne Leiste oben zeigt, wie weit man im Artikel ist.
 * - Tabellen zeigen per weichem Rand, dass man seitlich wischen kann.
 * ------------------------------------------------------------------------ */

function dialogZu(dialog) {
  if (!dialog.open || dialog.classList.contains("schliesst")) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    dialog.close();
    return;
  }
  dialog.classList.add("schliesst");
  dialog.addEventListener("animationend", function fertig(e) {
    if (e.target !== dialog) return;
    dialog.removeEventListener("animationend", fertig);
    dialog.classList.remove("schliesst");
    dialog.close();
  });
}

const inhaltBlatt = document.querySelector(".inhalt-blatt");
if (inhaltBlatt) {
  const auf = document.querySelector("[data-inhalt-auf]");
  auf?.addEventListener("click", () => {
    inhaltBlatt.classList.remove("schliesst");
    inhaltBlatt.showModal();
    // Den Abschnitt, in dem man gerade ist, markieren und in die Mitte holen.
    const aktiv = document.querySelector('.thema-inhalt a[aria-current="true"]');
    inhaltBlatt.querySelectorAll("a").forEach((a) => {
      const an = aktiv && a.getAttribute("href") === aktiv.getAttribute("href");
      if (an) {
        a.setAttribute("aria-current", "true");
        a.scrollIntoView({ block: "center" });
      } else {
        a.removeAttribute("aria-current");
      }
    });
  });
  inhaltBlatt.querySelector("[data-inhalt-zu]").addEventListener("click", () => dialogZu(inhaltBlatt));
  inhaltBlatt.addEventListener("click", (e) => {
    if (e.target === inhaltBlatt) dialogZu(inhaltBlatt);
  });
  inhaltBlatt.addEventListener("cancel", (e) => {
    e.preventDefault();
    dialogZu(inhaltBlatt);
  });
  // Sprung aus dem Blatt: sofort schliessen, dann weich scrollen.
  inhaltBlatt.addEventListener("click", (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a) return;
    e.preventDefault();
    inhaltBlatt.close();
    const ziel = document.getElementById(decodeURIComponent(a.getAttribute("href").slice(1)));
    if (ziel) sanftScrollen(ziel.getBoundingClientRect().top + window.scrollY - KOPF_ABSTAND);
  }, true);
}

const dock = document.querySelector(".dock");
const fortschritt = document.querySelector("[data-fortschritt]");
const artikelEl = document.querySelector(".artikel");
if (dock && artikelEl) {
  const schmalDock = window.matchMedia("(max-width: 999px)");
  let letzteY = window.scrollY;
  let wartetDock = false;

  function lesen() {
    wartetDock = false;
    const y = window.scrollY;

    if (fortschritt) {
      const r = artikelEl.getBoundingClientRect();
      const gesamt = r.height - window.innerHeight * 0.6;
      const anteil = Math.min(1, Math.max(0, (-r.top + 80) / Math.max(1, gesamt)));
      fortschritt.style.transform = `scaleX(${anteil})`;
    }

    if (schmalDock.matches && !scrollLauf) {
      const runter = y > letzteY + 6;
      const hoch = y < letzteY - 6;
      const unten = y + window.innerHeight > document.documentElement.scrollHeight - 200;
      if (runter && y > 320 && !unten) dock.classList.add("dock-weg");
      else if (hoch || unten || y < 320) dock.classList.remove("dock-weg");
    } else if (!schmalDock.matches) {
      dock.classList.remove("dock-weg");
    }
    if (Math.abs(y - letzteY) > 6) letzteY = y;
  }

  window.addEventListener("scroll", () => {
    if (!wartetDock) {
      wartetDock = true;
      requestAnimationFrame(lesen);
    }
  }, { passive: true });
  lesen();
}

document.querySelectorAll(".artikel .tabelle").forEach((huelle) => {
  function rand() {
    const mehr = huelle.scrollWidth - huelle.clientWidth > 2;
    huelle.classList.toggle("mehr-rechts", mehr && huelle.scrollLeft < huelle.scrollWidth - huelle.clientWidth - 2);
    huelle.classList.toggle("mehr-links", mehr && huelle.scrollLeft > 2);
  }
  huelle.addEventListener("scroll", rand, { passive: true });
  window.addEventListener("resize", rand);
  rand();
});
