# Prüfbericht: gewerbliche Dienstleistungen

Repository: Sprechfunk Übungsgenerator (sprechfunk-uebung.de). Stand: 2026-12-19. Dieser Bericht ist ein Arbeitspapier für die Durchsicht und wird nicht mit der Website ausgeliefert. Er ersetzt keine Rechtsberatung.

Ziel der Änderung: Die Anwendung bleibt freie Software und kostenlos. Daneben bietet Johannes Rudolph Dienstleistungen gewerblich an. Aussagen, die dem widersprachen, sind berichtigt; an Lizenz, Funktionsumfang und Datenflüssen der Anwendung hat sich nichts geändert.

## Festgestellte Lizenz

EUPL-1.2 (`LICENSE`), Copyright 2025-2026 Johannes Rudolph. Datei unverändert. Keine Lizenzhinweise Dritter geändert, keine Abhängigkeit hinzugefügt, keine Lizenzschlüssel, Bezahlschranken, Werbung, Anmeldung oder Telemetrie eingeführt.

## Geänderte Dateien

- CLAUDE.md
- CONTRIBUTING.md
- README.md
- assets/og/dienstleistungen.jpg (neu)
- src/pages/dienstleistungen.html (neu)
- src/pages/impressum.html
- src/pages/datenschutz.html
- src/pages/ueber-das-projekt.html
- src/pages/autor.html
- src/pages/faq.html
- src/pages/kostenlos-ohne-anmeldung.html
- src/pages/alternative.html
- scripts/site-pages.mjs
- scripts/lib/navigation.mjs
- scripts/lib/schema-graph.mjs
- scripts/lib/diagramme.mjs
- scripts/lib/render-page.mjs
- src/core/aenderungen.ts
- tests/seo/SchemaGraph.test.ts
- tests/seo/StaticPages.test.ts

## Frühere widersprüchliche Aussagen

- `impressum.html`: privates, nicht gewerbliches Projekt.
- `ueber-das-projekt.html`, `autor.html`, `faq.html`: privat und ehrenamtlich betrieben, ohne kommerzielles Interesse; Finanzierung allein aus eigener Tasche, „kein Sponsoring“ (neben einem vorhandenen Buy-me-a-coffee-Verweis).
- `kostenlos-ohne-anmeldung.html`: hinter dem Projekt stehe keine Firma, und es gebe keinen Plan, das zu ändern.
- `alternative.html`: es gebe weder Rechnung noch Vertrag noch Ansprechpartner.
- Organization-Beschreibung im Schema-Graph und mehrere „Kurz gesagt“- und FAQ-Texte in der Seiten-Registry.
- `CLAUDE.md`, Abschnitt „Eigene Position“: schrieb den alten Wortlaut für künftige Texte vor.

## Umgesetzte Änderungen

- Seite `/dienstleistungen/` über die Seiten-Registry: Sitemap, Hub-Einordnung, Schema `WebPage`, vier FAQ-Einträge, Diagramm „Freie Software / Dienstleistung“, OG-Bild. Die Autorenzeile lässt dort den THW-Funktionszusatz weg.
- Fußzeile, Spalte „Projekt“: Verweis „Dienstleistungen“. Generator, Teilnehmer- und Übungsleitungsansicht unverändert.
- Berichtigte Aussagen: Die genannten Grenzen (kein Vertrag, keine Rechnung, kein Anspruch auf Unterstützung) gelten ausdrücklich für die freie Nutzung; Dienstleistungen werden gesondert vereinbart. Die vom Test geforderte Wendung „weder Rechnung noch Vertrag“ bleibt, auf die freie Nutzung bezogen.
- Impressum, Datenschutzerklärung (Abschnitt 5 „Kontakt per E-Mail“), README, CONTRIBUTING, Änderungsverlauf vom 2026-12-19, `CLAUDE.md` mit der neuen Sprachregel.
- Stehen gelassen: biografische Angaben im Autorenblock der Startseite; die Meta-Description von „Über das Projekt“ mit der Wendung, das Projekt gehöre niemandem. Letztere sollte der Autor selbst beurteilen.
- Die Seite nennt keine Preise, keine zugesagten Reaktionszeiten oder Verfügbarkeiten und keine Zertifikate. Sie trennt Lizenzrechte von vertraglich vereinbarten Leistungen und enthält den Unabhängigkeitshinweis (kein Angebot des THW, des BBK oder anderer genannter Stellen).
- Kontakt ausschließlich über einen mailto-Verweis; die Website erhebt dadurch keine neuen Daten.

## Fehlende Geschäftsangaben

Nichts davon wurde erfunden oder als Platzhalter veröffentlicht. Vor dem Start des Angebots zu klären und danach im Impressum nachzutragen:

- Bezeichnung, unter der das Gewerbe geführt wird. Die Seiten nennen nur „Johannes Rudolph“. Ob das angemeldete Gewerbe einen anderen Namen trägt oder über eine Gesellschaft läuft (und dann mit Rechtsform, Vertretungsberechtigten und Registereintrag zu nennen wäre), ist aus den Repositories nicht zu erkennen. „WattnPapa“ wird nirgends als Unternehmen bezeichnet.
- Umsatzsteuer-Identifikationsnummer nach § 27a UStG oder Wirtschafts-Identifikationsnummer, falls vorhanden (§ 5 Abs. 1 Nr. 6 DDG). Bei Kleinunternehmerregelung entfällt die Angabe; welcher Fall gilt, ist nicht bekannt. Die persönliche Steuernummer gehört nicht ins Impressum.
- Handelsregister oder anderes Register samt Nummer, falls eingetragen (§ 5 Abs. 1 Nr. 4 DDG).
- Zweiter Weg für eine schnelle Kontaktaufnahme neben der E-Mail-Adresse (§ 5 Abs. 1 Nr. 2 DDG, üblich: Telefonnummer). Heute steht nur die E-Mail-Adresse dort.
- Ladungsfähige Geschäftsanschrift. Veröffentlicht ist die bestehende Anschrift; ob sie die des Gewerbes ist, wurde nicht geprüft.
- Geschäftliche E-Mail-Adresse. Auf ausdrückliche Entscheidung bleibt `johannes.rudolph@thw-oldenburg.de` auch für Anfragen zu Dienstleistungen stehen, siehe „Rechtlich zu prüfen“.
- Hinweis nach § 36 VSBG zur Verbraucherschlichtung, falls sich das Angebot auch an Verbraucher richtet. Die Seite spricht Behörden, Organisationen und Unternehmen an; ein Hinweis fehlt.
- Angaben zu einer Berufs- oder Betriebshaftpflicht werden nicht gemacht und sind für diese Tätigkeit nach DDG nicht vorgeschrieben.

## Mögliche Lizenzfragen

- npm-Abhängigkeiten überwiegend MIT, Apache-2.0, ISC, BSD; MPL-2.0 (resvg-js) und LGPL-3.0-only (eslint-plugin-sonarjs) nur zur Entwicklung. FontAwesome Free: Schriften OFL-1.1, Symbole CC BY 4.0, Code MIT.
- `bos-nachrichtenvordruck` (eigenes Paket, EUPL-1.2) bettet Bilder des Nachrichten- und Meldevordrucks ein. Urheber- und Nutzungsrechte an diesen Formularbildern sind nicht dokumentiert.
- Firebase/Firestore (Google): Die Nutzungsbedingungen erlauben gewerbliche Nutzung; mit Kundenbetrieb stellen sich Fragen der Auftragsverarbeitung und der Drittlandübermittlung, zumal die Firestore-Regeln anonymes Lesen, Anlegen und Löschen zulassen.
- THW-Funkspruchvorlagen stammen laut Projekt aus tatsächlich gefunkten Übungen. Einwilligung der Urheber dieser Übungsunterlagen in eine Verwendung im Umfeld bezahlter Leistungen ist nicht belegt.
- GoatCounter (gehostete Zählung unter `*.goatcounter.com`): Der Quellcode steht unter EUPL-1.2, der gehostete Dienst ist aber laut seinen Bedingungen in der kostenlosen Stufe für nicht kommerzielle Nutzung gedacht. Seit die Website ein gewerbliches Angebot bewirbt, ist zu prüfen, ob ein bezahlter Tarif oder eine eigene Instanz nötig ist. Die Bedingungen wurden hier nicht abgerufen.

## Rechtlich zu prüfen

- Impressum insgesamt gegen § 5 DDG und § 18 Abs. 2 MStV, sobald die fehlenden Angaben vorliegen.
- E-Mail-Adresse `johannes.rudolph@thw-oldenburg.de`: Sie liegt auf einer Domain des THW-Ortsverbands und dient jetzt auch gewerblichen Anfragen. Das läuft der Trennung von Ehrenamt und Gewerbe entgegen, die die Seiten zusagen, kann als Nähe zum THW gelesen werden und berührt möglicherweise Vorgaben des THW zur Nutzung dienstlicher Postfächer. Wer das Postfach betreibt und ob es dafür einen Auftragsverarbeitungsvertrag braucht, ist offen. Empfehlung: eigene geschäftliche Adresse; sie steht je Repository an wenigen Stellen (Suche nach `thw-oldenburg.de`).
- Abschnitt „Kontakt per E-Mail“ der Datenschutzerklärung (Art. 6 Abs. 1 lit. f und lit. b DSGVO, Löschung nach Erledigung): Aufbewahrungsfristen für Geschäftspost nach § 147 AO und § 257 HGB sind nur allgemein als „Aufbewahrungspflicht“ erwähnt.
- Verhältnis zur Nebentätigkeit: ob Arbeitgeber oder THW die gewerbliche Tätigkeit genehmigen oder angezeigt bekommen müssen, liegt außerhalb der Repositories.
- EUPL-1.2 und beauftragte Erweiterungen: Die Seite sagt, über das Einfließen in die freie Fassung werde „im Einzelfall vereinbart“. Wird eine Erweiterung an den Auftraggeber weitergegeben, gilt für das abgeleitete Werk die Copyleft-Klausel der EUPL (Art. 5); als alleiniger Rechteinhaber kann Johannes Rudolph daneben anders lizenzieren. Das setzt voraus, dass fremde Beiträge (Pull Requests) keine eigenen Rechte Dritter im Code hinterlassen haben. Eine Beitragsvereinbarung (CLA/DCO) gibt es nicht.
- Vertragsmuster (AGB, EVB-IT-Tauglichkeit, Haftung, Auftragsverarbeitung bei Betrieb für Kunden) existieren nicht und waren nicht Teil dieser Arbeit.
- Unabhängigkeitshinweis und Nennung von THW, BBK und anderen Organisationen: Formulierung vorhanden, markenrechtliche Bewertung der Namensnennung (§ 23 MarkenG) steht aus.
- Sentry-Fehlerberichte (falls aktiv) und Firestore im Licht eines gewerblichen Angebots: Datenschutzerklärung nennt sie, eine Prüfung der Verträge mit den Anbietern steht aus.
- Dienstleistung „Schulung und Ausbildung“ neben der Funktion als Bereichsausbilder Sprechfunk im THW: Abgrenzung zum Ehrenamt ist auf der Seite formuliert, die Vereinbarkeit ist eine Frage an das THW.

## Testergebnisse

- `npm run lint`: bestanden.
- `npx vitest run`: 124 Dateien bestanden, 1 übersprungen; 2821 Tests bestanden, 8 übersprungen.
- `npm run build`: bestanden; `dist/dienstleistungen/index.html` und Sitemap-Eintrag vorhanden.
- `npm run perf:budget`: bestanden.
- Playwright mit dem vorinstallierten Chromium, erstes Projekt: Navigation, strukturierte Daten und interne Links 301 bestanden; `@smoke` 16 bestanden.
- Nicht gelaufen: vollständige E2E-Suite, `npm run rules:test` (Firestore-Regeln unberührt), `npm run outreach:check`.
- `npm run og:image` lief nur mit einer vorübergehenden Kopie des Skripts, die auf das vorinstallierte Chromium zeigte; übernommen wurde allein das neue Bild.
- `LICENSE` laut `git diff` unverändert.
- Nichts wurde veröffentlicht: kein Merge nach `main`, kein Release, kein Deployment. Die Änderungen liegen auf dem Branch `claude/practical-shannon-t3rxa6`.
