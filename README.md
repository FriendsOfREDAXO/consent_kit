# ConsentKit

Einwilligungsverwaltung für REDAXO: eine neutrale, barrierefreie Web Component im Frontend, ein kompaktes Backend und ein nachvollziehbares Protokoll.

## Was es kann

- **Dienste einzeln wählbar**, in Gruppen zusammengefasst; „Alle ablehnen“ und „Alle akzeptieren“ sind technisch immer gleichwertig gestaltet.
- **41 Vorlagen** (Deutsch/Englisch) mit Scripts, Cookies, Storage-Einträgen, Laufzeiten und Quellenangabe – geprüft gegen die Dokumentation der Anbieter. Eigene Vorlagen lassen sich [importieren und exportieren](docs/11_vorlagen.md).
- **Dienste × Domains** als Matrix, **Varianten** je Domain oder Sprache (andere IDs, anderer Code).
- **Google Consent Mode v2**, **Global Privacy Control**, Anbieter-Aufrufe für Microsoft UET/Clarity, Meta und weitere.
- **Conversions ohne Code:** „Wenn Klick auf … dann melde Anfrage“ – der Aufruf je Anbieter kommt aus der Vorlage.
- **2-Klick-Platzhalter** für Videos, Karten und Social-Media-Einbettungen; `<oembed>`-Tags aus CKEditor 5 und TinyMCE werden automatisch gesperrt.
- **Hinweis nur, wenn nötig:** Sind nur Einbettungen mit Platzhalter aktiv (YouTube, Vimeo, Karten …), erscheint kein Hinweis beim Seitenaufruf – die Einwilligung holt der Platzhalter ein, vorher lädt nichts.
- **Erste Ebene konkret:** Zwecke, Zahl der Anbieter und Drittländer in einem Satz unter dem Einleitungstext; je Dienst „Verarbeitung außerhalb der EU/des EWR“.
- **Protokoll** ohne IP-Adresse und User-Agent, standardmäßig ohne ID im Cookie, mit Schnappschuss dessen, was zur Auswahl stand und wie es angezeigt wurde (Texte, Darstellung); auch „Inhalt einmal laden“ wird vermerkt, Fehlgeschlagenes nachgereicht.
- **Design-Editor** mit Live-Vorschau, Dark Mode und Kontrastprüfung; Gestaltung über CSS Custom Properties.
- **Eigenes Markup** für Hinweis und Einstellungen (Fragment als Vorlage, z. B. für Bootstrap oder UIkit); die Pflichtfunktionen prüft das Kit, sonst greift der eingebaute Dialog.
- **Barrierefrei:** natives `<dialog>`, Fokusführung, Tastaturbedienung, Fokus wird nicht verdeckt (WCAG 2.2 SC 2.4.11), `prefers-reduced-motion`, `forced-colors`.

## In fünf Minuten

1. AddOn installieren. Der Hinweis wird automatisch auf allen Seiten eingebunden.
2. **Einstellungen → Rechtstexte und Domains:** Datenschutzerklärung und Impressum wählen. Domains aus YRewrite erscheinen von selbst.
3. **Dienste → Dienst hinzufügen:** Vorlage wählen, ID eintragen, speichern.

Solange kein einwilligungspflichtiger Dienst aktiv ist, sehen Besucher keinen Hinweis. Sind nur Einbettungen mit Platzhalter aktiv, fragt der Platzhalter statt eines Hinweises beim Seitenaufruf ([Hinweis nur, wenn nötig](docs/01_einrichtung.md#hinweis-nur-wenn-nötig)).

## Kapitel

1. [Einrichtung](docs/01_einrichtung.md)
2. [Dienste, Domains, Varianten](docs/02_dienste.md)
3. [Einbindung im Template](docs/03_einbindung.md)
4. [Gestaltung](docs/04_design.md)
5. [Consent Mode und Signale](docs/05_signale.md)
6. [Conversions und Ereignisse](docs/10_ereignisse.md)
7. [Protokoll und Nachweis](docs/06_protokoll.md)
8. [Eigene Vorlagen](docs/11_vorlagen.md)
9. [API-Referenz](docs/07_api.md)
10. [Tipps und Tricks](docs/08_tipps.md)
11. [Umstieg vom consent_manager](docs/09_umstieg.md)

## Eine Datenquelle für drei Systeme

Die Dienst-Vorlagen dieses AddOns kommen aus **[KLXM/consent_kit_base](https://github.com/KLXM/consent_kit_base)** – dem
gemeinsamen Kern, den auch **consent_kit für REDAXO 6** ([KLXM/consent_kit](https://github.com/KLXM/consent_kit)) und
**KLXM Studio** nutzen. Drei CMS, eine gepflegte Datenquelle: Cookies, Laufzeiten, Drittländer und Quellen werden
einmal geprüft und kommen allen zugute. Rechtlich und funktional ist dieses AddOn auf demselben Stand wie die
beiden anderen; der Umstieg auf REDAXO 6 ist vorbereitet (gleiches Cookie-Format, gleiche Vorlagen, Import der
Dienste aus diesem AddOn in consent_kit für REDAXO 6).

## Voraussetzungen

REDAXO ≥ 5.18, PHP ≥ 8.2. Optional: YRewrite liefert die Domains, das Cronjob-AddOn bereinigt das Protokoll, WriteAssist übersetzt Sprachfelder per Klick.

## Rechtlicher Rahmen

> **Keine Rechtsberatung.** Consent Kit ist ein Werkzeug. Für die Einrichtung der konkreten Website – welche Dienste,
> welche Texte, welche Gruppen – sind Agentur, Entwickler und Betreiber verantwortlich. **Lassen Sie die Einrichtung von
> einer Rechtsanwältin bzw. einem Rechtsanwalt oder Ihrer bzw. Ihrem Datenschutzbeauftragten prüfen.**

Umgesetzt nach diesen Vorgaben und Empfehlungen (Stand November 2026; dieselben Quellen wie im gemeinsamen Kern
[KLXM/consent_kit_base](https://github.com/KLXM/consent_kit_base#rechtlicher-rahmen), Abgleich im Einzelnen:
[consent_kit/docs/rechtliches.md](https://github.com/KLXM/consent_kit/blob/main/docs/rechtliches.md)):

| Quelle | Was daraus umgesetzt ist |
|---|---|
| **§ 25 TDDDG** (früher TTDSG), Art. 5 Abs. 3 ePrivacy-Richtlinie | Kein Zugriff auf das Endgerät vor der Einwilligung: keine Cookies, kein Speicher, kein Dienst-Code vor der Entscheidung; „Notwendig“ nur für unbedingt Erforderliches, mit Warnung bei verdächtigen Diensten in dieser Gruppe |
| **Art. 4 Nr. 11, Art. 7 DSGVO** | Freiwillig, für den bestimmten Fall, informiert, unmissverständlich: keine Vorauswahl, jeder Dienst einzeln wählbar; Widerruf jederzeit und so einfach wie die Einwilligung (Link „Datenschutz-Einstellungen“, sonst schwebende Schaltfläche), Hinweis „Widerruf wirkt für die Zukunft“ |
| **Art. 7 Abs. 1, Art. 5 Abs. 2 DSGVO** (Nachweis) | Protokoll jeder Entscheidung mit Zeit, Domain, Stand und Auswahl; der Stand speichert Dienste, Texte und Darstellung; „Inhalt einmal laden“ wird protokolliert; Nachreichen, wenn das Speichern scheitert |
| **Art. 5 Abs. 1 lit. c, e DSGVO** (Datenminimierung, Speicherbegrenzung) | Keine IP-Adresse, kein User-Agent, keine aufgerufene Seite im Protokoll; standardmäßig keine ID im Cookie (Installationen vor 1.7.0 behalten sie, abschaltbar); Aufbewahrung einstellbar (Standard 3 Jahre), Löschung per Cronjob |
| **DSK – Orientierungshilfe für Anbieter:innen von digitalen Diensten**, Version 1.2 (11/2024) | „Alle ablehnen“ gleichwertig auf der ersten Ebene (Rn. 79 ff.); erste Ebene nennt Zwecke, Zahl der Anbieter und Drittländer (Rn. 53, 119); keine langlebige Kennung für den Nachweis (Rn. 84); Aufbewahrung auch überholter Texte (Rn. 85); erneute Abfrage bei geänderten Diensten |
| **EDSA – Leitlinien 05/2020 zur Einwilligung**, Leitlinien 03/2022 zu Dark Patterns, Report der Cookie Banner Taskforce (01/2023) | Gleich gestaltete Schaltflächen, kein vorausgewähltes Feld, kein „Weitersurfen = Zustimmung“, Schließen ohne Entscheidung = keine Einwilligung |
| **Art. 44 ff. DSGVO** (Drittländer) | Feld „Verarbeitung außerhalb der EU/des EWR“ je Dienst, Hinweis auf der ersten Ebene |
| **Global Privacy Control** (Art. 21 Abs. 5 DSGVO) | Das Browser-Signal gilt standardmäßig als Ablehnung optionaler Dienste |
| **BFSG / EN 301 549 / WCAG 2.2 AA** | Tastatur, Screenreader, Kontrastprüfung der Farben, Fokus wird nicht verdeckt (SC 2.4.11), keine Bewegung bei „Bewegung reduzieren“ |
| **Google Consent Mode v2** (EU User Consent Policy) | Signale je Dienst, Standard „denied“ vor der Entscheidung |

**Grenzen:** kein IAB TCF und keine Google-zertifizierte CMP – für AdSense, Ad Manager und AdMob ungeeignet. Die
mitgelieferten Vorlagen (Anbieter, Cookies, Drittländer) sind Hinweise zum Stand ihres Prüfdatums und müssen vor dem
Einsatz gegen die aktuellen Angaben der Anbieter geprüft werden – Anbieter ändern Cookies und Laufzeiten ohne Ankündigung.

## Dienste einreichen

Die Vorlagen in `presets/` sind eine gemeinsame Quelle für KLXM Studio, consent_kit für REDAXO 6 und dieses AddOn.
**Neue oder geänderte Dienste bitte bei [KLXM/consent_kit_base](https://github.com/KLXM/consent_kit_base) einreichen** – hier lehnt eine Prüfung Änderungen an `presets/` von Hand ab
(Ablauf und Anforderungen an Quellen: [CONTRIBUTING.md](https://github.com/KLXM/consent_kit_base/blob/main/CONTRIBUTING.md)),
nicht hier. `presets/` wird von dort übernommen:

```sh
php tools/presets-update.php --from=../consent_kit_base   # lokale Arbeitskopie des Kerns
php tools/presets-update.php --ref=main                    # oder --tag=v…, direkt von GitHub
```

Den übernommenen Stand nennt `presets/VERSION`, das Format steht in [presets/FORMAT.md](presets/FORMAT.md). Eigene
Vorlagen einzelner Projekte gehören weiterhin in den Data-Ordner ([Eigene Vorlagen](docs/11_vorlagen.md)).

## Lizenz und Credits

MIT, siehe [LICENSE](LICENSE). Entwickelt von [KLXM Crossmedia](https://klxm.de) für Friends Of REDAXO. Die optional ladbare [Open Cookie Database](https://github.com/jkwakman/Open-Cookie-Database) steht unter Apache-2.0 und wird nicht mitgeliefert.
