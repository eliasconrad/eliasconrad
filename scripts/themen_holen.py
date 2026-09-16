"""Holt die Wikipedia-Artikel hinter "Was mich interessiert" (DE + EN).

Aufruf:  python3 scripts/themen_holen.py
Ergebnis: scripts/wikipedia-roh/<slug>.<sprache>.json

Die englischen Titel kommen aus den Sprachverknuepfungen des deutschen
Artikels - so ist es derselbe Artikel und keine geratene Uebersetzung.
Danach baut scripts/themen_bauen.py die Seiten.
"""

import json
import pathlib
import time
import urllib.parse
import urllib.request

WURZEL = pathlib.Path(__file__).resolve().parent
ROH = WURZEL / "wikipedia-roh"

# slug -> deutscher Artikel. Die Reihenfolge ist die auf der Startseite.
THEMEN = {
    "business": "Unternehmertum",
    "religion": "Religion",
    "neurowissenschaft": "Neurowissenschaften",
    "geschichte": "Geschichte",
    "politik": "Politik",
    "maschinen": "Maschine",
    "roboter": "Roboter",
    "design": "Design",
    "markenaufbau": "Markenführung",
    "sport": "Sport",
    "tennis": "Tennis",
    "technik": "Technik",
}

KENNUNG = "TestEliasConradWebsite/1.0 (https://www.eliasconrad.eu; persoenliche Seite)"


def abrufen(sprache: str, titel: str) -> dict:
    parameter = {
        "action": "parse",
        "page": titel,
        "prop": "text|sections|displaytitle|revid|langlinks",
        "format": "json",
        "formatversion": "2",
        "disableeditsection": "1",
        "disabletoc": "1",
        "redirects": "1",
    }
    adresse = f"https://{sprache}.wikipedia.org/w/api.php?" + urllib.parse.urlencode(parameter)
    anfrage = urllib.request.Request(adresse, headers={"User-Agent": KENNUNG})
    with urllib.request.urlopen(anfrage, timeout=60) as antwort:
        daten = json.load(antwort)
    if "error" in daten:
        raise RuntimeError(f"{sprache}:{titel}: {daten['error']}")
    return daten["parse"]


def main() -> None:
    ROH.mkdir(exist_ok=True)
    for slug, titel in THEMEN.items():
        de = abrufen("de", titel)
        de["abgerufen"] = time.strftime("%Y-%m-%d")
        (ROH / f"{slug}.de.json").write_text(json.dumps(de, ensure_ascii=False), encoding="utf-8")

        en_titel = next((l["title"] for l in de.get("langlinks", []) if l["lang"] == "en"), None)
        if not en_titel:
            print(f"  {slug}: kein englischer Artikel verknuepft")
            continue
        en = abrufen("en", en_titel)
        en["abgerufen"] = de["abgerufen"]
        (ROH / f"{slug}.en.json").write_text(json.dumps(en, ensure_ascii=False), encoding="utf-8")
        print(f"  {slug}: {de['title']} ({len(de['text']) // 1024} KB) / {en['title']} ({len(en['text']) // 1024} KB)")
        time.sleep(0.5)


if __name__ == "__main__":
    main()
