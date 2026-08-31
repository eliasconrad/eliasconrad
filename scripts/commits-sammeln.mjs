/*
 * Sammelt, WANN an Scooly committet wurde - nicht, was.
 *
 * Warum das ein Skript in einer Action ist und kein fetch() im Browser: Von den sechs
 * Scooly-Repos ist genau eines oeffentlich. Die oeffentliche Events-API zeigt deshalb fast
 * nichts, und ein Feed daraus wuerde behaupten, hier passiere seit Wochen nichts. Nur ein Token
 * sieht die privaten Repos - und ein Token gehoert nicht in eine statische Seite. Also laeuft
 * das hier auf GitHubs Rechner, und ins Repo wandert nur das Ergebnis.
 *
 * Was das Ergebnis NICHT enthaelt: SHAs, Dateinamen, Zeilenzahlen, Branches, und nie die
 * vollstaendige Commit-Nachricht - nur ihren Anfang.
 *
 * ABGESCHNITTEN WIRD HIER, NICHT IM BROWSER. Ein `text-overflow: ellipsis` im CSS saehe genauso
 * aus, aber der ganze Satz stuende im Quelltext und liesse sich in zwei Klicks auslesen. Der
 * Rest der Nachricht verlaesst GitHub gar nicht erst.
 */

/*
 * Welche Repos ueberhaupt gezaehlt werden. Ueber das Muster statt ueber eine feste Liste, damit
 * ein neues Scooly-Repo von selbst mitlaeuft und niemand daran denken muss. Kundenprojekte
 * fallen damit automatisch raus - sie heissen nicht so.
 */
const MUSTER = /scooly/i;

/*
 * Einzelne Ausnahmen, die trotz passendem Namen nicht auftauchen sollen. Kleinschreibung,
 * exakter Repo-Name.
 */
const IGNORIEREN = new Set([
  // "scooly-admin",
]);

const TAGE = 90;
const MAX_EINTRAEGE = 40;

/*
 * Wie viel von der Commit-Nachricht sichtbar wird.
 *
 * `ANTEIL` sorgt dafuer, dass auch kurze Nachrichten gekuerzt werden - sonst waere "Tippfehler
 * behoben" mit seinen 18 Zeichen vollstaendig zu lesen, und "nie ganz" gilt nicht mehr. `MIN`
 * verhindert, dass bei einer sehr kurzen Nachricht nur ein Wortfragment stehen bleibt, `MAX`
 * deckelt die langen.
 */
const FRAGMENT_MAX = 30;
const FRAGMENT_MIN = 12;
const FRAGMENT_ANTEIL = 0.6;

function fragment(nachricht) {
  // Zeilenumbrueche und doppelte Leerzeichen raus - `messageHeadline` ist zwar einzeilig, aber
  // eine Ueberschrift mit Doppelleerzeichen wuerde die Kuerzung verrutschen lassen.
  const sauber = String(nachricht || "").replace(/\s+/g, " ").trim();
  if (!sauber) return "…";

  const ziel = Math.max(FRAGMENT_MIN, Math.min(FRAGMENT_MAX, Math.floor(sauber.length * FRAGMENT_ANTEIL)));
  if (sauber.length <= ziel) return sauber + " …";

  // An der Wortgrenze schneiden: Mitten im Wort abzubrechen liest sich wie ein Darstellungsfehler,
  // nicht wie eine Absicht. Faellt die Grenze zu weit nach vorne, wird hart geschnitten.
  const roh = sauber.slice(0, ziel);
  const grenze = roh.lastIndexOf(" ");
  const kurz = grenze > ziel * 0.5 ? roh.slice(0, grenze) : roh;

  return kurz.replace(/[\s,;:.\-]+$/, "") + " …";
}

const TOKEN = process.env.GH_TOKEN;
if (!TOKEN) {
  console.error("GH_TOKEN fehlt.");
  process.exit(1);
}

async function graphql(query, variables) {
  const antwort = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: {
      Authorization: `bearer ${TOKEN}`,
      "Content-Type": "application/json",
      "User-Agent": "eliasconrad-commit-feed",
    },
    body: JSON.stringify({ query, variables }),
  });

  if (!antwort.ok) {
    throw new Error(`GitHub antwortete ${antwort.status}: ${await antwort.text()}`);
  }

  const daten = await antwort.json();
  if (daten.errors) {
    throw new Error(`GraphQL: ${JSON.stringify(daten.errors)}`);
  }
  return daten.data;
}

const seit = new Date(Date.now() - TAGE * 24 * 60 * 60 * 1000).toISOString();

// Erst die eigene Kennung: `history(author:)` braucht sie, und sie laesst sich nicht in
// derselben Abfrage mitlesen, in der sie schon benutzt wird.
const { viewer } = await graphql(`query { viewer { id login } }`);

/*
 * `first: 100` deckt alle Repos ab; gefiltert wird hier und nicht in der Abfrage, weil GraphQL
 * keinen Namensfilter kennt. `author:` beschraenkt auf die eigenen Commits - ohne das zaehlen in
 * gemeinsamen Repos fremde mit.
 */
const daten = await graphql(
  `query($me: ID!, $seit: GitTimestamp!) {
    viewer {
      repositories(
        first: 100
        orderBy: { field: PUSHED_AT, direction: DESC }
        affiliations: [OWNER, COLLABORATOR, ORGANIZATION_MEMBER]
      ) {
        nodes {
          name
          isPrivate
          defaultBranchRef {
            target {
              ... on Commit {
                history(first: 100, since: $seit, author: { id: $me }) {
                  totalCount
                  nodes { committedDate messageHeadline }
                }
              }
            }
          }
        }
      }
    }
  }`,
  { me: viewer.id, seit },
);

const eintraege = [];
const projekte = new Set();
let gesamt = 0;

for (const repo of daten.viewer.repositories.nodes) {
  if (!MUSTER.test(repo.name)) continue;
  if (IGNORIEREN.has(repo.name.toLowerCase())) continue;

  const verlauf = repo.defaultBranchRef?.target?.history;
  if (!verlauf) continue;

  // `totalCount` zaehlt den ganzen Zeitraum, auch was ueber die 100 abgefragten Knoten
  // hinausgeht - die Gesamtzahl stimmt also auch bei sehr vielen Commits.
  gesamt += verlauf.totalCount;
  if (verlauf.totalCount > 0) projekte.add(repo.name);

  for (const commit of verlauf.nodes) {
    eintraege.push({
      projekt: repo.name,
      privat: repo.isPrivate,
      zeit: commit.committedDate,
      anfang: fragment(commit.messageHeadline),
    });
  }
}

// Jeder Commit bleibt eine eigene Zeile - auch der kleine. Nur die Liste wird gedeckelt, damit
// die Seite nicht auf tausend Zeilen waechst; die Gesamtzahl steht ueber der Liste.
eintraege.sort((a, b) => b.zeit.localeCompare(a.zeit));

const ergebnis = {
  aktualisiert: new Date().toISOString(),
  zeitraumTage: TAGE,
  commitsGesamt: gesamt,
  projekteGesamt: projekte.size,
  zeigt: Math.min(eintraege.length, MAX_EINTRAEGE),
  eintraege: eintraege.slice(0, MAX_EINTRAEGE),
};

const { writeFile } = await import("node:fs/promises");
await writeFile("activity.json", JSON.stringify(ergebnis, null, 2) + "\n");
console.log(
  `${gesamt} Scooly-Commits in ${projekte.size} Repos, ${ergebnis.zeigt} davon in der Datei.`,
);
