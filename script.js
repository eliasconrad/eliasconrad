const languageSwitch = document.querySelector("[data-language-switch]");
const translatableItems = document.querySelectorAll("[data-i18n]");
const metaDescription = document.querySelector('meta[name="description"]');
const menuToggle = document.querySelector(".menu-toggle");
const localTime = document.querySelector("[data-local-time]");

/*
 * Titel und Beschreibung stehen hier UND im Kopf der Seite. Das ist eine Doppelung mit Tuecke:
 * Was hier steht, ueberschreibt beim Laden, was dort steht. Wer nur das <meta>-Tag anpasst,
 * aendert die Vorschau in der Suche nicht - ein Besucher sieht die alte Fassung, sobald das
 * Skript gelaufen ist. Beide Stellen muessen zusammenpassen.
 */
const metaCopy = {
  de: "Elias Conrad aus Pfarrkirchen: Gründer von Scooly und FORMA. Baut Marken-Websites und digitale Güter für lokale Unternehmen, Projekte und persönliche Marken.",
  en: "Elias Conrad from Pfarrkirchen, Germany: founder of Scooly and FORMA. Builds brand websites and digital goods for local businesses, projects, and personal brands.",
};

/*
 * Der Titel trägt in beiden Sprachen denselben Zusatz. Vorher hiess die deutsche Fassung nur
 * "Elias Conrad" - genau der Titel, den auch die Seite des gleichnamigen Gitarristen trägt.
 */
const titleCopy = {
  de: "Elias Conrad - Gründer von Scooly",
  en: "Elias Conrad - Founder of Scooly",
};

function setLanguage(language) {
  const nextLanguage = language === "en" ? "en" : "de";

  document.documentElement.lang = nextLanguage;
  document.title = titleCopy[nextLanguage];

  if (metaDescription) {
    metaDescription.setAttribute("content", metaCopy[nextLanguage]);
  }

  translatableItems.forEach((item) => {
    const translation = item.dataset[nextLanguage];
    if (translation) {
      item.innerHTML = translation;
    }
  });

  if (languageSwitch) {
    languageSwitch.textContent = nextLanguage === "en" ? "EN / DE" : "DE / EN";
    languageSwitch.setAttribute(
      "aria-label",
      nextLanguage === "en" ? "Switch to German" : "Auf Englisch umschalten",
    );
  }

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

  localStorage.setItem("site-language", nextLanguage);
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
const savedLanguage = localStorage.getItem("site-language");
setLanguage(urlSprache === "en" || urlSprache === "de" ? urlSprache : savedLanguage || "de");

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

if (languageSwitch) {
  languageSwitch.addEventListener("click", () => {
    const nextLanguage = document.documentElement.lang === "de" ? "en" : "de";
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

    if (menuToggle) {
      menuToggle.checked = false;
    }

    zeigeAktivitaet();
    updateAlter();
  });
}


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
