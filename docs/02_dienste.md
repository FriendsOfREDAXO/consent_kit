# Dienste, Domains, Varianten

## Die Übersicht

Eine Tabelle, Gruppen als Zwischenzeilen:

- **Schalter links:** Dienst überall an oder aus. Inaktive Dienste erscheinen nicht im Hinweis und werden nie geladen.
- **Haken je Domain:** Ein Klick legt fest, ob der Dienst auf dieser Domain angeboten wird. Die Spalten erscheinen ab zwei Domains. Die letzte Domain lässt sich nicht abwählen – dafür gibt es den Schalter.
- **Pfeile:** Reihenfolge innerhalb der Gruppe bzw. der Gruppen. So erscheinen sie auch im Hinweis.
- **Marken:** „Unvollständig“ (es fehlt z. B. eine ID, der Dienst wird nicht ausgeliefert), „n Varianten“, Consent-Mode-Signale.

## Dienst aus Vorlage

**Dienst hinzufügen** öffnet die Vorlagen mit Suche und Gruppenfilter. Braucht die Vorlage Angaben (Mess-ID, Pixel-ID, Matomo-URL …), landet man direkt im Formular, der Cursor steht im ersten leeren Feld. Das Format wird schon im Browser geprüft.

Im Formular steht unter „Aus Vorlage“, wann die Angaben geprüft wurden, aus welchen Quellen sie stammen und – falls vorhanden – was sich nicht belegen ließ. **Auf Vorlage zurücksetzen** ersetzt alles außer Schlüssel, Gruppe, Status, Domains und den eingetragenen IDs.

## Eigener Dienst

Für alles ohne Vorlage. Die Reiter:

| Reiter | Inhalt |
| --- | --- |
| Allgemein | Name, Schlüssel, Gruppe, Beschreibung je Sprache, Anbieter, Datenschutz-Link, Verarbeitung außerhalb der EU/des EWR, Domains |
| Cookies & Speicher | Was der Dienst im Browser ablegt: Art (Cookie, Local/Session Storage, IndexedDB), Name mit `*` als Platzhalter, Domain, Laufzeit, Zweck je Sprache |
| Scripts | Code, der erst nach Einwilligung läuft (siehe unten) |
| Ereignisse | Conversions ohne Programmierung: „Wenn Klick auf … / Seite … / Formular … dann melde Anfrage“ (siehe unten) |
| Varianten | Abweichungen je Domain oder Sprache |
| Erweitert | Consent-Mode-Signale; Domains, von denen der Dienst Inhalte einbettet; Merkmal „Nur Einbettung mit Platzhalter“ (siehe unten) |

Der **Schlüssel** ist der Name, unter dem Templates und Module den Dienst ansprechen (`Consent::has('…')`, `data-consent="…"`). Nach dem Anlegen ist das Feld gesperrt; „Schlüssel ändern“ gibt es nach einer Rückfrage frei – Templates müssen dann angepasst werden, und Besucher werden zu diesem Dienst erneut gefragt.

### Die fünf Code-Felder

| Feld | Wann es läuft | Inhalt |
| --- | --- | --- |
| HTML im `<head>` | einmal nach Einwilligung | vollständiges HTML inklusive `<script>`-Tags |
| HTML am Ende des `<body>` | einmal nach Einwilligung | wie oben |
| JavaScript bei Einwilligung | auf jeder Seite, solange die Einwilligung besteht | reines JavaScript, z. B. `fbq('consent','grant')` |
| JavaScript bei Widerruf | beim Abwählen | reines JavaScript, z. B. der Revoke-Aufruf des Anbieters |
| JavaScript vor jeder Entscheidung | immer, als Erstes im `<head>` | z. B. „consent default denied“. Darf nichts laden und keine Cookies setzen. |

Externe Scripts behalten ihre Reihenfolge, solange sie kein `async` tragen. Mit einer nonce-basierten Content-Security-Policy (`rex_response::getNonce()`) bekommen Consent Kit selbst, sein CSS, die HTML-Felder und die JavaScript-Felder die Nonce der Seite; `'unsafe-eval'` und `'unsafe-inline'` sind nicht nötig, auch nicht in `style-src`. Das CSS der Komponenten kommt als Constructable Stylesheet (`adoptedStyleSheets`) – damit reicht auch `style-src 'self'` ganz ohne Nonce. Scripts, die ein Anbieter-Snippet seinerseits nachlädt (z. B. `matomo.js`), tragen keine Nonce: Dafür braucht die Policy `'strict-dynamic'` oder die Hosts des Anbieters.

Beim Widerruf werden außerdem alle unter „Cookies & Speicher“ eingetragenen Cookies und Storage-Einträge gelöscht, soweit der Browser das zulässt (eigene Domain und deren Überdomains; Cookies fremder Domains sind für die Website nicht erreichbar).

### Domains eingebetteter Inhalte

Manche Dienste laufen nicht als Script, sondern als eingebetteter Inhalt: ein YouTube-Video, eine Google-Karte, ein Facebook-Post. Damit Consent Kit solche iframes und Editor-Einbettungen erkennt und diesem Dienst zuordnet, stehen unter **Erweitert** die Domains, von denen der Dienst einbettet – bei YouTube etwa `youtube.com` und `youtube-nocookie.com`, bei Facebook `facebook.com`. Subdomains zählen automatisch mit.

Genutzt wird die Liste an drei Stellen: von der automatischen Umwandlung der `<oembed>`-Tags aus den Editoren, von „iframes bekannter Dienste automatisch sperren“ und bei `Consent::embed()` nur zur Anzeige des Namens. Die Vorlagen bringen die passenden Domains mit. Dienste, die nichts einbetten (Statistik, Pixel), lassen das Feld leer.

### Content Security Policy

Sendet die Website eine Content Security Policy (CSP), dürfen nur erlaubte Hosts Skripte, Daten, Bilder oder iframes liefern. Consent Kit ermittelt die Hosts jedes aktiven Dienstes selbst:

| Quelle | Direktive |
|---|---|
| `<script src>` im Code | `script-src` |
| `<iframe src>` im Code, **Domains eingebetteter Inhalte** (mit Subdomains) | `frame-src` |
| `<img src>` im Code | `img-src` |
| `<video>`/`<audio>`/`<source>` | `media-src` |
| Stylesheets (`<link rel="stylesheet">`) | `style-src` |
| übrige URLs im JavaScript (`https://…`, `//…`) | `script-src`, `connect-src`, `img-src` |
| Vorlage (`presets/_csp.json`, z. B. Google Analytics, Meta, Hotjar) | wie dort angegeben |
| **Erweitert → Zusätzliche Quellen** | je Zeile `direktive quelle …` |

Ausgewertet wird der Code, wie er ausgeliefert wird – nach Varianten und Parametern (eine Matomo-URL aus einem Parameter zählt also mit). Die eigene Domain deckt `'self'` ab und wird nicht wiederholt.

- **Mit upkeep:** Ist im AddOn upkeep die CSP eingeschaltet („Nur melden“ oder „Durchsetzen“), meldet Consent Kit die Hosts dort an (`KLXM\Upkeep\Csp::allow(…, 'consent_kit')`) – je Domain die ihrer aktiven Dienste. upkeep zeigt sie unter *Schutz → Content Security Policy* bei den AddOn-Quellen. Kommt ein Dienst dazu oder fällt weg, ändert sich die Richtlinie mit dem nächsten Seitenaufruf.
- **Ohne upkeep** (oder mit ausgeschalteter CSP): Die Übersicht der Dienste zeigt unten unter **Content Security Policy** alle Hosts mit den Diensten dazu und fertige Zeilen zum Übernehmen in die eigene Richtlinie.

Gemeldet werden alle aktiven Dienste, nicht erst die eingewilligten: Nach „Akzeptieren“ lädt Consent Kit die Skripte ohne neuen Seitenaufruf, die Richtlinie der bereits geladenen Seite muss die Hosts dann schon enthalten. Ob geladen wird, entscheidet weiterhin die Einwilligung – die CSP begrenzt nur auf bekannte Hosts.

**Tag Manager und nachgeladene Skripte:** Ein Tag Manager lädt Skripte von Hosts nach, die vorher niemand kennt. Für die üblichen Google-Tags stehen die Hosts in der Vorlage. Für alles Weitere hilft `'strict-dynamic'` in `script-src` (upkeep: *Eigene Quellen* `script-src 'strict-dynamic'`): Dann dürfen Skripte mit Nonce weitere Skripte nachladen. Achtung: Mit `'strict-dynamic'` ignorieren Browser Host-Angaben und `'self'` in `script-src` – **jedes** `<script>` der Website braucht dann die Nonce (`rex_response::getNonce()`), auch eingebundene Dateien im Template.

### Nur Einbettung mit Platzhalter

Das Merkmal unter **Erweitert** sagt: Dieser Dienst lädt ausschließlich über 2-Klick-Platzhalter (`Consent::embed()`, gesperrte iframes, Editor-Einbettungen) und holt die Einwilligung dort ein. Sind nur solche Dienste aktiv, entfällt mit [„Hinweis nur, wenn nötig“](01_einrichtung.md#hinweis-nur-wenn-nötig) der Hinweis beim Seitenaufruf.

Das Merkmal allein reicht nicht – der Dienst muss außerdem:

- Domains eingebetteter Inhalte haben (sonst gibt es keinen Platzhalter),
- nicht in der Gruppe Statistik oder Marketing stehen,
- ohne Consent-Mode-Signale, Ereignisse und JavaScript vor der Entscheidung auskommen,
- Code (HTML im `<head>`/`<body>`, JavaScript bei Einwilligung) höchstens vom Anbieter der Einbettung laden – etwa `embed.js` von `instagram.com` bei Instagram. Ein Script von einem anderen Host zählt nicht.

Passt etwas nicht, nennt das Formular den Grund, und der Hinweis erscheint weiterhin. Vorlagen der Gruppe „Externe Medien“ (YouTube, Vimeo, Google Maps, OpenStreetMap, Spotify, Instagram …) bringen das Merkmal mit; beim Update auf 1.6.0 übernehmen bestehende Dienste aus solchen Vorlagen es automatisch. Eigene Dienste starten ohne Merkmal.

## Ereignisse (Conversions)

Im Reiter **Ereignisse** legt man ohne Code fest, wann ein Dienst eine Conversion melden soll: „Wenn Klick auf `a[href^="mailto:"]` dann melde Anfrage“. Auslöser sind Klick, Seitenaufruf und Formular; die Vorlage kennt den Aufruf je Anbieter. Ausführlich mit Beispielen: [Conversions und Ereignisse](10_ereignisse.md).

## Varianten je Domain oder Sprache

Gleicher Dienst, andere Angaben – typischerweise eine andere Website-ID je Domain oder ein eigenes Konto für die englische Seite.

1. Dienst öffnen, Reiter **Varianten**, **Variante hinzufügen**.
2. „Gilt für Domain“ und/oder „Gilt für Sprache“ wählen.
3. Nur eintragen, was abweicht. Leere Felder übernehmen den Wert des Dienstes. Unter „Eigener Code“ lässt sich auch jedes der fünf Code-Felder ersetzen.

Passen mehrere Varianten, gewinnt die genaueste:

1. Domain **und** Sprache
2. nur Domain
3. nur Sprache
4. alle Domains/alle Sprachen
5. die Angaben des Dienstes selbst

In jedem Code stehen außerdem `{{lang}}` (z. B. `de`) und `{{domain}}` (z. B. `example.org`) bereit – oft reicht das schon:

```html
<script src="https://cdn.example.com/widget.js" data-locale="{{lang}}"></script>
```

Varianten ändern, *wie* ein Dienst geladen wird, nicht *ob* er angeboten wird. Dafür ist die Domain-Matrix da.

## Gruppen

Gruppen bündeln Dienste im Hinweis; Besucher können eine Gruppe als Ganzes schalten oder aufklappen und jeden Dienst einzeln wählen. Eine Gruppe mit **Notwendig** ist immer aktiv und nicht abwählbar – nur für technisch zwingend erforderliche Dienste verwenden. Gruppen ohne aktive Dienste erscheinen nicht.

Dienste in **Notwendig** laden ohne Einwilligung. Das ist nur für unbedingt Erforderliches zulässig (§ 25 Abs. 2 TDDDG). Spricht ein solcher Dienst fremde Hosts an (im Code, in Parametern oder Varianten), nutzt er Google Consent Mode oder stammt er aus einer Vorlage der Gruppen Statistik oder Marketing, warnen Status, Dienstliste („Prüfen: lädt ohne Einwilligung“) und Formular.

### Verarbeitung außerhalb der EU/des EWR

Das Feld nennt die Länder außerhalb der EU/des EWR, in denen der Anbieter Daten verarbeitet (Art. 44 ff. DSGVO), z. B. `USA`. Es erscheint in den Details des Dienstes, in `Consent::overview()` und in der Zusammenfassung des Hinweises. Vorlagen bringen einen Wert mit; er ist ein Hinweis zum Prüfdatum der Vorlage und muss gegen die aktuelle Datenschutzerklärung und den Vertrag mit dem Anbieter geprüft werden (Angemessenheitsbeschluss wie das EU-US Data Privacy Framework, Standardvertragsklauseln).

## Wann Besucher erneut gefragt werden

Jeder Dienst hat einen Fingerabdruck aus Gruppe, Schlüssel, Anbieter und den Einträgen unter „Cookies & Speicher“. Ändert sich einer davon oder kommt ein Dienst hinzu, wird **nur dieser Dienst** erneut abgefragt; alle anderen Entscheidungen bleiben gültig. Texte, Scripts, IDs, Drittländer und Reihenfolge lösen nichts aus (Texte erzeugen aber einen neuen [Stand](06_protokoll.md#der-stand) für den Nachweis). Wer alle Entscheidungen verwerfen will: **Einstellungen → Alle Besucher erneut fragen**.

## Eigene Vorlagen

Unter **Werkzeuge → Eigene Vorlagen** lassen sich angelegte Dienste als Vorlagen-Datei exportieren und fremde Vorlagen importieren – ohne die eingetragenen IDs, die im Code als Platzhalter `{{…}}` stehen bleiben. Ausführlich: [Eigene Vorlagen](11_vorlagen.md).
