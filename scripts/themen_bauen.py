"""Baut die Themenseiten und das Impressum.

Aufruf:  python3 scripts/themen_bauen.py
Voraussetzung: scripts/themen_holen.py ist gelaufen (wikipedia-roh/ gefuellt).

Ergebnis:
  themen/<slug>/index.html      deutscher Artikel
  themen/<slug>/en/index.html   englischer Artikel
  impressum/index.html

Die Artikel stehen unter CC BY-SA 4.0. Jede Seite traegt deshalb Quelle,
Version, Autorenverweis, Lizenz und den Hinweis auf die Aenderungen
(Darstellung angepasst, Bilder und Navigationsleisten entfernt). Die Seiten
sind `noindex`: kopierter Wikipedia-Text ist fuer Google doppelter Inhalt.
"""

import html
import json
import pathlib
import re
import urllib.parse

from bs4 import BeautifulSoup, Comment

WURZEL = pathlib.Path(__file__).resolve().parent.parent
ROH = pathlib.Path(__file__).resolve().parent / "wikipedia-roh"

# slug -> (Anzeige DE, Anzeige EN). Reihenfolge wie auf der Startseite.
THEMEN = {
    "business": ("Business", "Business"),
    "religion": ("Religion", "Religion"),
    "neurowissenschaft": ("Neurowissenschaft", "Neuroscience"),
    "geschichte": ("Geschichte", "History"),
    "politik": ("Politik", "Politics"),
    "maschinen": ("Maschinen", "Machines"),
    "roboter": ("Roboter", "Robots"),
    "design": ("Design", "Design"),
    "markenaufbau": ("Markenaufbau", "Brand building"),
    "sport": ("Sport", "Sports"),
    "tennis": ("Tennis", "Tennis"),
    "technik": ("Technik", "Technology"),
}

# Die Box "Für Faule" unter dem Inhaltsverzeichnis: das Thema in einem Satz,
# selbst geschrieben (Wikipedia liefert so etwas nicht).
FAUL = {
    "business": (
        "Du hast eine Idee, fängst einfach an und trägst das Risiko. Klappt es, verdienst du damit Geld. Das ist Unternehmertum.",
        "You have an idea, just start, and carry the risk. If it works, you make money from it. That is entrepreneurship."),
    "religion": (
        "Menschen glauben an etwas Größeres als sich selbst - einen Gott, mehrere oder eine höhere Ordnung - und leben nach den Regeln, die daraus folgen.",
        "People believe in something bigger than themselves - one god, several, or a higher order - and live by the rules that come with it."),
    "neurowissenschaft": (
        "Die Wissenschaft davon, wie dein Gehirn und deine Nerven funktionieren. Also: warum du denkst, fühlst und dich bewegst.",
        "The science of how your brain and nerves work. In other words: why you think, feel and move."),
    "geschichte": (
        "Alles, was schon passiert ist - und die Frage, woher wir das überhaupt wissen.",
        "Everything that has already happened - and the question of how we even know."),
    "politik": (
        "Wie eine Gruppe von Menschen entscheidet, welche Regeln für alle gelten, und wer das bestimmen darf.",
        "How a group of people decides which rules apply to everyone, and who gets to decide."),
    "maschinen": (
        "Ein Ding mit beweglichen Teilen, das Kraft umwandelt, damit du weniger schuften musst.",
        "A thing with moving parts that converts force so you have to work less hard."),
    "roboter": (
        "Eine Maschine, die selbst etwas wahrnimmt und dann eigenständig handelt - ohne dass bei jedem Schritt jemand einen Knopf drückt.",
        "A machine that senses things on its own and then acts by itself - without someone pressing a button for every step."),
    "design": (
        "Etwas bewusst so gestalten, dass es gut aussieht und gut funktioniert. Beides - nicht nur eins.",
        "Deliberately shaping something so it looks good and works well. Both - not just one."),
    "markenaufbau": (
        "Dafür sorgen, dass Leute bei deinem Namen sofort ein bestimmtes Gefühl haben - und dir deshalb vertrauen.",
        "Making sure people get a specific feeling the moment they hear your name - and trust you because of it."),
    "sport": (
        "Sich bewegen, meistens nach Regeln und oft gegen andere - aus Spaß, für die Gesundheit oder um zu gewinnen.",
        "Moving your body, usually by rules and often against others - for fun, for your health, or to win."),
    "tennis": (
        "Zwei oder vier Leute schlagen einen Filzball mit Schlägern übers Netz, bis einer ihn nicht mehr zurückbekommt.",
        "Two or four people hit a felt ball over a net with rackets until someone can't get it back."),
    "technik": (
        "Alles, was Menschen erfinden und bauen, um Probleme zu lösen - vom Hammer bis zum Handy.",
        "Everything people invent and build to solve problems - from the hammer to the smartphone."),
}

# Alles, was auf Wikipedia Bedienung, Wartung oder Bild ist - nicht Inhalt.
WEG = [
    "style", "link", "script", "img", "figure", "audio", "video", "map",
    ".mw-editsection", ".navbox", ".navbox-styles", ".vertical-navbox", ".sidebar",
    ".noprint", ".metadata", ".ambox", ".mbox-small", ".ombox", ".tmbox",
    ".shortdescription", ".hatnote", ".navigation-not-searchable", ".sisterproject",
    ".sistersitebox", ".side-box", ".portalbox", ".portal-bar", ".noviewer",
    ".mw-empty-elt", ".thumb", ".gallery", ".mw-gallery-traditional", ".Z3988",
    ".authority-control", ".mw-kartographer-maplink", ".geo-default", ".mw-file-description",
    ".mw-halign-right", ".mw-halign-left", ".mw-default-size", ".wikidata-link",
    ".printfooter", ".catlinks", ".mw-collapsible-toggle", ".plainlinks-print",
    ".webarchiv-memento", ".reference-accessdate + .noprint", "#normdaten", ".NavFrame",
    ".toccolours", ".box-Multiple_issues", ".mw-references-columns ~ .noprint",
    ".infobox-image", ".infobox-caption", ".infobox-below .noprint",
]

NACHWEIS_TEXT = {"de": "Einzelnachweise anzeigen", "en": "Show references"}

EINZELN_WEG_UEBERSCHRIFTEN = {
    "de": {"Weblinks", "Literatur"},
    "en": {"External links", "Further reading", "Bibliography", "Sources"},
}


def lade(slug: str, sprache: str) -> dict:
    return json.loads((ROH / f"{slug}.{sprache}.json").read_text(encoding="utf-8"))


def titel_zu_slug(sprache: str) -> dict:
    """Wikipedia-Titel -> eigene Seite, damit Querverweise zwischen den Themen bei mir bleiben."""
    karte = {}
    for slug in THEMEN:
        daten = lade(slug, sprache)
        karte[daten["title"]] = slug
    return karte


def pfad_zu(slug: str, sprache: str, tiefe: str) -> str:
    return f"{tiefe}themen/{slug}/" + ("en/" if sprache == "en" else "")


def bereinigen(roh_html: str, sprache: str, querverweise: dict, tiefe: str) -> BeautifulSoup:
    doc = BeautifulSoup(roh_html, "lxml")
    wurzel = doc.find("div", class_="mw-parser-output")

    for c in wurzel.find_all(string=lambda t: isinstance(t, Comment)):
        c.extract()
    for wahl in WEG:
        for el in wurzel.select(wahl):
            el.decompose()

    # Abschnitte ohne eigenen Inhalt fuer diese Seite (reine Linklisten) ganz entfernen.
    for kopf in list(wurzel.select("div.mw-heading2")):
        h = kopf.find("h2")
        if not h or h.get_text(strip=True) not in EINZELN_WEG_UEBERSCHRIFTEN[sprache]:
            continue
        el = kopf.next_sibling
        kopf.decompose()
        while el is not None:
            weiter = el.next_sibling
            if getattr(el, "name", None) == "div" and "mw-heading2" in (el.get("class") or []):
                break
            el.extract()
            el = weiter

    # Rote Links (Artikel existiert nicht) und Selbstverweise sind nur Text.
    for a in wurzel.select("a.new, a.mw-selflink, a.selflink"):
        a.unwrap()

    for a in wurzel.find_all("a"):
        href = a.get("href", "")
        if href.startswith("/wiki/"):
            ziel = urllib.parse.unquote(href[len("/wiki/"):])
            seite, _, anker = ziel.partition("#")
            titel = seite.replace("_", " ")
            if titel in querverweise:
                a["href"] = pfad_zu(querverweise[titel], sprache, tiefe) + (f"#{anker}" if anker else "")
                a["class"] = ["intern"]
            else:
                a["href"] = f"https://{sprache}.wikipedia.org{href}"
                a["target"] = "_blank"
                a["rel"] = "noopener"
        elif href.startswith("//"):
            a["href"] = "https:" + href
            a["target"] = "_blank"
            a["rel"] = "noopener nofollow"
        elif href.startswith("/w/"):
            a["href"] = f"https://{sprache}.wikipedia.org{href}"
            a["target"] = "_blank"
            a["rel"] = "noopener nofollow"
        elif href.startswith("http"):
            a["target"] = "_blank"
            a["rel"] = "noopener nofollow"
        for attr in ("title", "data-mw", "typeof"):
            a.attrs.pop(attr, None)

    for el in wurzel.find_all(True):
        for attr in ("style", "about", "data-mw", "data-sort-value", "typeof",
                     "data-file-width", "data-file-height", "srcset", "bgcolor",
                     "width", "height", "align", "valign", "cellpadding", "cellspacing", "border"):
            el.attrs.pop(attr, None)

    # Leere Huellen nach dem Aufraeumen.
    for _ in range(3):
        for el in wurzel.find_all(["p", "div", "span", "li", "td", "ul"]):
            if el.name in ("td",):
                continue
            if not el.get_text(strip=True) and not el.find(["math", "br", "hr", "table"]):
                el.decompose()

    # Einzelnachweise zuklappen - auf dem Handy sind das sonst hunderte Zeilen.
    for liste in wurzel.select("ol.references"):
        huelle = liste.find_parent(class_="mw-references-wrap") or liste
        if huelle.find_parent("details"):
            continue
        anzahl = len(liste.find_all("li", recursive=False))
        klappe = doc.new_tag("details", attrs={"class": "nachweise"})
        kopf = doc.new_tag("summary")
        kopf.string = f"{NACHWEIS_TEXT[sprache]} ({anzahl})"
        klappe.append(kopf)
        huelle.wrap(klappe)
        klappe.insert(0, kopf)

    # Sprungmarken, deren Ziel mit den Bildern/Leisten entfernt wurde, werden Text.
    vorhandene = {el.get("id") for el in wurzel.find_all(id=True)}
    for a in wurzel.select('a[href^="#"]'):
        if urllib.parse.unquote(a["href"][1:]) not in vorhandene:
            a.unwrap()

    # Tabellen horizontal scrollbar machen, statt die Seite zu sprengen.
    for t in wurzel.find_all("table"):
        if t.find_parent("table"):
            continue
        klassen = t.get("class") or []
        if "infobox" in klassen or "toptextcells" in klassen:
            continue
        huelle = doc.new_tag("div", attrs={"class": "tabelle"})
        t.wrap(huelle)

    return wurzel


def inhaltsverzeichnis(wurzel) -> list:
    eintraege = []
    for kopf in wurzel.select("div.mw-heading2 h2, div.mw-heading3 h3"):
        eintraege.append((kopf.name, kopf.get("id", ""), kopf.get_text(" ", strip=True)))
    return eintraege


def sprite() -> str:
    index = (WURZEL / "index.html").read_text(encoding="utf-8")
    a = index.index('<svg class="logo-sprite"')
    b = index.index("</svg>", index.index('<symbol id="i-plus"')) + len("</svg>")
    return index[a:b]


def kopf_html(tiefe: str, aktiv: str = "") -> str:
    def cur(name):
        return ' aria-current="true"' if name == aktiv else ""
    return f'''    <div class="kopf-schleier" aria-hidden="true"></div>

    <header class="kopf" aria-label="Hauptnavigation">
      <a class="marke" href="{tiefe}" aria-label="Elias Conrad - zur Startseite">
        <span class="marke-punkt"></span><span class="marke-text">EC</span>
      </a>

      <nav class="kopf-nav">
        <a href="{tiefe}"{cur("home")}>Home</a>
        <a href="{tiefe}#scooly" data-i18n data-de="Projekte" data-en="Projects">Projekte</a>
        <a href="{tiefe}bilder/" data-i18n data-de="Einblicke" data-en="Photos">Einblicke</a>
        <a href="{tiefe}#fragen" data-i18n data-de="Fragen" data-en="FAQ">Fragen</a>
      </nav>

      <div class="kopf-rechts">
        <span class="pille pille-still" aria-live="polite">
          <span class="live-punkt" aria-hidden="true"></span>
          <span>Pfarrkirchen</span>
          <span class="pille-zahl" data-local-time>--:--</span>
        </span>
        <a class="pille" href="https://github.com/eliasconrad" target="_blank" rel="me noreferrer" aria-label="GitHub">
          <svg class="pille-icon" aria-hidden="true" focusable="false"><use href="#logo-github"/></svg>
          <span>GitHub</span>
        </a>
      </div>
    </header>
'''


def fuss_html(tiefe: str) -> str:
    return f'''      <footer class="fuss">
        <p class="fuss-klein" data-i18n data-de="Selbst entworfen und gebaut von" data-en="Designed and built by">Selbst entworfen und gebaut von</p>
        <a class="fuss-name" href="{tiefe}" data-i18n data-de="mir, Elias Conrad" data-en="me, Elias Conrad">mir, Elias Conrad</a>
        <p class="fuss-hinweis">
          <span data-i18n data-de="Keine Cookies. Nicht ein einziges." data-en="No cookies. Not a single one.">Keine Cookies. Nicht ein einziges.</span>
          <a href="{tiefe}impressum/" data-i18n data-de="Impressum" data-en="Legal notice">Impressum</a>
        </p>
      </footer>
'''


def dock_html(de_ziel: str = "", en_ziel: str = "", aktiv: str = "", inhalt: str = "") -> str:
    """Mit Zielen wechseln die Knoepfe die Seite (Themenseiten), sonst nur die Sprache."""
    def knopf(code, name, ziel):
        gedrueckt = "true" if code == (aktiv or "de") else "false"
        z = f' data-ziel="{ziel}"' if ziel else ""
        return (f'<button type="button" data-sprache="{code}"{z} aria-pressed="{gedrueckt}">'
                f'<span class="umschalter-punkt" aria-hidden="true">{name[0]}</span>{name}</button>')
    inhalt_knopf = (
        f'<button class="dock-inhalt" type="button" aria-haspopup="dialog" data-inhalt-auf>'
        f'<svg aria-hidden="true" viewBox="0 0 16 16"><path d="M3 4h10M3 8h10M3 12h6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>'
        f'<span>{inhalt}</span></button>'
    ) if inhalt else ""
    return f'''    <div class="dock">
      {inhalt_knopf}
      <fieldset class="umschalter" aria-label="Sprache / Language">
        {knopf("de", "Deutsch", de_ziel)}
        {knopf("en", "English", en_ziel)}
      </fieldset>
    </div>
'''


def seite(titel: str, tiefe: str, lang: str, koerper: str, feste_sprache: bool, beschreibung: str) -> str:
    fest = f' data-feste-sprache="{lang}"' if feste_sprache else ""
    return f'''<!doctype html>
<html lang="{lang}"{fest}>
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <title>{html.escape(titel)}</title>
    <meta name="description" content="{html.escape(beschreibung)}">
    <meta name="robots" content="noindex, follow">
    <meta name="theme-color" content="#0a0a0a">
    <link rel="icon" href="{tiefe}assets/favicon.svg" type="image/svg+xml">
    <link rel="preload" href="{tiefe}assets/fonts/inter-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
    <link rel="stylesheet" href="{tiefe}styles.css">
    <script>document.documentElement.classList.add("js")</script>
  </head>
  <body>
    {sprite()}

{koerper}
    <script src="{tiefe}script.js"></script>
  </body>
</html>
'''


TEXTE = {
    "de": {
        "etikett": "Was mich interessiert",
        "unter": "Ein Thema, das mich beschäftigt - hier der ganze Wikipedia-Artikel, in meinem Design.",
        "wiki": "Auf Wikipedia lesen",
        "zurueck": "Zur Startseite",
        "inhalt": "Inhalt",
        "faul": "Für Faule",
        "nachweise": "Einzelnachweise anzeigen",
        "schliessen": "Schließen",
        "weitere": "Weitere Themen",
        "lizenz": ('Dieser Text stammt aus dem Artikel <a href="{url}" target="_blank" rel="noopener">„{titel}“</a> '
                   'der Wikipedia in der <a href="{version}" target="_blank" rel="noopener">Version vom {datum}</a>. '
                   'Die Autorinnen und Autoren stehen in der <a href="{geschichte}" target="_blank" rel="noopener">Versionsgeschichte</a>. '
                   'Der Text steht unter der Lizenz <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.de" target="_blank" rel="noopener">CC BY-SA 4.0</a> '
                   'und darf unter denselben Bedingungen weitergegeben werden. Geändert habe ich die Darstellung; Bilder, '
                   'Navigationsleisten, Weblinks und Wartungshinweise sind entfernt.'),
        "lizenz_titel": "Quelle und Lizenz",
        "seitentitel": "{titel} - was mich interessiert | Elias Conrad",
    },
    "en": {
        "etikett": "What I am into",
        "unter": "A topic I keep coming back to - the full Wikipedia article, in my design.",
        "wiki": "Read on Wikipedia",
        "zurueck": "Home page",
        "inhalt": "Contents",
        "faul": "For the lazy",
        "nachweise": "Show references",
        "schliessen": "Close",
        "weitere": "More topics",
        "lizenz": ('This text is taken from the Wikipedia article <a href="{url}" target="_blank" rel="noopener">“{titel}”</a>, '
                   '<a href="{version}" target="_blank" rel="noopener">revision of {datum}</a>. '
                   'Its authors are listed in the <a href="{geschichte}" target="_blank" rel="noopener">page history</a>. '
                   'It is licensed under <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA 4.0</a> '
                   'and may be shared under the same terms. I changed the presentation and removed images, navigation boxes, '
                   'external links and maintenance notices.'),
        "lizenz_titel": "Source and license",
        "seitentitel": "{titel} - what I am into | Elias Conrad",
    },
}


def themenseite(slug: str, sprache: str, nummer: int, querverweise: dict) -> None:
    tiefe = "../../" if sprache == "de" else "../../../"
    t = TEXTE[sprache]
    daten = lade(slug, sprache)
    wiki_titel = daten["title"]
    anzeige = THEMEN[slug][0 if sprache == "de" else 1]

    wurzel = bereinigen(daten["text"], sprache, querverweise, tiefe)
    verzeichnis = inhaltsverzeichnis(wurzel)
    artikel = wurzel.decode_contents()

    seitenname = urllib.parse.quote(wiki_titel.replace(" ", "_"))
    url = f"https://{sprache}.wikipedia.org/wiki/{seitenname}"
    version = f"https://{sprache}.wikipedia.org/w/index.php?title={seitenname}&oldid={daten['revid']}"
    geschichte = f"https://{sprache}.wikipedia.org/w/index.php?title={seitenname}&action=history"
    j, m, d = daten["abgerufen"].split("-")
    datum = f"{d}.{m}.{j}" if sprache == "de" else f"{j}-{m}-{d}"

    toc = "\n".join(
        f'            <li class="toc-{ebene}"><a href="#{html.escape(anker)}">{html.escape(text)}</a></li>'
        for ebene, anker, text in verzeichnis
    )

    aktuell = ' aria-current="page"'
    weitere = "\n".join(
        f'          <a class="thema-pille" href="{pfad_zu(s, sprache, tiefe)}"'
        f'{aktuell if s == slug else ""}>{THEMEN[s][0 if sprache == "de" else 1]}</a>'
        for s in THEMEN
    )

    de_ziel = pfad_zu(slug, "de", tiefe)
    en_ziel = pfad_zu(slug, "en", tiefe)

    koerper = kopf_html(tiefe) + f'''
    <main class="seite thema-seite">
      <section class="held">
        <p class="held-etikett"><span>{t["etikett"]}</span><span class="pille-zahl">{nummer:02d} / {len(THEMEN):02d}</span></p>
        <h1 id="held-titel">{html.escape(anzeige)}</h1>
        <p class="held-unter">{t["unter"]}</p>
        <div class="held-knoepfe">
          <a class="pille" href="{tiefe}"><span>{t["zurueck"]}</span></a>
          <a class="pille pille-hell" href="{url}" target="_blank" rel="noopener"><span>{t["wiki"]}</span><svg class="pille-icon" aria-hidden="true"><use href="#i-arrow"/></svg></a>
        </div>
      </section>

      <div class="thema-raster">
        <div class="thema-seitenleiste">
          <aside class="zelle thema-inhalt" aria-label="{t["inhalt"]}">
            <details open>
              <summary><span>{t["inhalt"]}</span><span class="pille-zahl">{len([v for v in verzeichnis if v[0] == "h2"])}</span></summary>
              <ol>
{toc}
              </ol>
            </details>
          </aside>

          <aside class="zelle faul-karte" aria-label="{t["faul"]}">
            <p class="faul-etikett">{t["faul"]}</p>
            <p class="faul-text">{html.escape(FAUL[slug][0 if sprache == "de" else 1])}</p>
          </aside>
        </div>

        <article class="zelle artikel" lang="{sprache}">
          <div class="zelle-kopf"><span>{nummer:03d}</span><span>{sprache}.wikipedia.org</span></div>
          <h2 class="artikel-titel">{html.escape(wiki_titel)}</h2>
{artikel}
        </article>

        <section class="zelle lizenz" aria-labelledby="lizenz-titel">
          <div class="zelle-kopf"><span>cc by-sa 4.0</span><span>wikipedia</span></div>
          <h2 id="lizenz-titel">{t["lizenz_titel"]}</h2>
          <p>{t["lizenz"].format(url=url, titel=html.escape(wiki_titel), version=version, datum=datum, geschichte=geschichte)}</p>
        </section>
      </div>

      <nav class="thema-weitere" aria-label="{t["weitere"]}">
        <h2>{t["weitere"]}</h2>
        <div class="thema-pillen">
{weitere}
        </div>
      </nav>

{fuss_html(tiefe)}    </main>

    <div class="lesefortschritt" aria-hidden="true"><span data-fortschritt></span></div>

    <dialog class="blatt inhalt-blatt" aria-labelledby="inhalt-blatt-titel">
      <div class="blatt-inhalt" tabindex="-1" autofocus>
        <div class="inhalt-blatt-kopf">
          <h2 id="inhalt-blatt-titel">{t["inhalt"]}</h2>
          <button class="blatt-schliessen" type="button" data-inhalt-zu aria-label="{t["schliessen"]}"><svg aria-hidden="true"><use href="#i-plus"/></svg></button>
        </div>
        <ol class="inhalt-blatt-liste">
{toc}
        </ol>
      </div>
    </dialog>

''' + dock_html(de_ziel, en_ziel, sprache, t["inhalt"])

    ziel = WURZEL / "themen" / slug / ("en" if sprache == "en" else "") / "index.html"
    ziel.parent.mkdir(parents=True, exist_ok=True)
    beschreibung = t["unter"]
    ziel.write_text(
        seite(t["seitentitel"].format(titel=anzeige), tiefe, sprache, koerper, True, beschreibung),
        encoding="utf-8",
    )
    groesse = ziel.stat().st_size // 1024
    print(f"  themen/{slug}/{'en/' if sprache == 'en' else ''}  {groesse} KB, {len(verzeichnis)} Abschnitte")


def impressum() -> None:
    tiefe = "../"

    def karte(nr, kopf_rechts, de_titel, en_titel, de_text, en_text, extra=""):
        return f'''        <div class="zelle frage recht{extra}">
          <div class="zelle-kopf"><span>{nr:03d}</span><span>{kopf_rechts}</span></div>
          <h2 data-i18n data-de="{html.escape(de_titel)}" data-en="{html.escape(en_titel)}">{de_titel}</h2>
          <div class="recht-text" data-i18n data-de="{html.escape(de_text)}" data-en="{html.escape(en_text)}">{de_text}</div>
        </div>
'''

    anschrift = "<p>Elias Conrad<br>San-Vincenzo-Bogen 4<br>84347 Pfarrkirchen<br>Deutschland</p>"
    anschrift_en = "<p>Elias Conrad<br>San-Vincenzo-Bogen 4<br>84347 Pfarrkirchen<br>Germany</p>"
    mail = '<a href="mailto:hallo@eliasconrad.eu">hallo@eliasconrad.eu</a>'

    karten = "".join([
        karte(1, "§ 5 ddg", "Angaben gemäß § 5 DDG", "Information pursuant to § 5 DDG",
              anschrift, anschrift_en, " recht-gross"),
        karte(2, "kontakt", "Kontakt", "Contact",
              f"<p>E-Mail: {mail}</p>",
              f"<p>Email: {mail}</p>"),
        karte(3, "§ 18 mstv", "Verantwortlich für den Inhalt", "Responsible for the content",
              "<p>Nach § 18 Abs. 2 MStV: Elias Conrad, Anschrift wie oben.</p>",
              "<p>Pursuant to § 18 (2) MStV: Elias Conrad, address as above.</p>"),
        karte(4, "vsbg", "Verbraucherstreitbeilegung", "Consumer dispute resolution",
              "<p>Ich bin weder bereit noch verpflichtet, an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen.</p>",
              "<p>I am neither willing nor obliged to take part in dispute resolution proceedings before a consumer arbitration board.</p>"),
        karte(5, "haftung", "Haftung für Inhalte und Links", "Liability for content and links",
              "<p>Ich schreibe hier nach bestem Wissen. Für fremde Seiten, auf die ich verlinke, sind deren Betreiber verantwortlich. "
              "Zum Zeitpunkt der Verlinkung war dort nichts Rechtswidriges zu erkennen; fällt mir etwas auf, fliegt der Link raus.</p>",
              "<p>I write everything here to the best of my knowledge. External sites I link to are the responsibility of their operators. "
              "Nothing unlawful was apparent when I linked them; if I notice anything, the link goes.</p>"),
        karte(6, "urheberrecht", "Urheberrecht", "Copyright",
              "<p>Texte und Fotos auf dieser Seite: © Elias Conrad. Die Themenseiten unter „Was mich interessiert“ enthalten Texte aus der "
              "Wikipedia unter CC BY-SA 4.0 - Quelle und Autoren stehen jeweils unten auf der Seite. Schriften: Inter und Geist Mono, "
              "beide unter der SIL Open Font License.</p>",
              "<p>Texts and photos on this site: © Elias Conrad. The topic pages under “What I am into” contain Wikipedia texts under "
              "CC BY-SA 4.0 - source and authors are listed at the bottom of each page. Fonts: Inter and Geist Mono, both under the "
              "SIL Open Font License.</p>"),
        karte(7, "cookies", "Cookies", "Cookies",
              "<p>Keine. Steht nur hier, damit niemand fragen muss.</p>",
              "<p>None. It is only here so nobody has to ask.</p>", " recht-breit"),
    ])

    koerper = kopf_html(tiefe) + f'''
    <main class="seite">
      <section class="held">
        <p class="held-etikett"><span data-i18n data-de="Impressum" data-en="Legal notice">Impressum</span></p>
        <h1 data-i18n data-de="Danke, liebe EU." data-en="Thank you, dear EU.">Danke, liebe EU.</h1>
        <p class="held-unter" data-i18n
          data-de="Irgendwo in Brüssel hat ein Gremium im Jahr 2000 beschlossen, dass selbst die kleinste Website eine Postanschrift braucht. Innovation, made in Europe. Deutschland hat das natürlich mit Freude noch strenger umgesetzt. Also bitte - hier ist mein Impressum."
          data-en="Somewhere in Brussels, back in 2000, a committee decided that even the tiniest website needs a postal address. Innovation, made in Europe. Germany, of course, happily made it even stricter. So here you go - my legal notice.">Irgendwo in Brüssel hat ein Gremium im Jahr 2000 beschlossen, dass selbst die kleinste Website eine Postanschrift braucht. Innovation, made in Europe. Deutschland hat das natürlich mit Freude noch strenger umgesetzt. Also bitte - hier ist mein Impressum.</p>
        <div class="held-knoepfe">
          <a class="pille" href="{tiefe}"><span data-i18n data-de="Zur Startseite" data-en="Home page">Zur Startseite</span></a>
        </div>
      </section>

      <div class="raster recht-raster">
{karten}      </div>

{fuss_html(tiefe)}    </main>

''' + dock_html()

    ziel = WURZEL / "impressum" / "index.html"
    ziel.parent.mkdir(exist_ok=True)
    ziel.write_text(
        seite("Impressum | Elias Conrad", tiefe, "de", koerper, False,
              "Impressum von Elias Conrad, Pfarrkirchen."),
        encoding="utf-8",
    )
    print("  impressum/")


def main() -> None:
    karten = {"de": titel_zu_slug("de"), "en": titel_zu_slug("en")}
    for nummer, slug in enumerate(THEMEN, start=1):
        for sprache in ("de", "en"):
            themenseite(slug, sprache, nummer, karten[sprache])
    impressum()


if __name__ == "__main__":
    main()
