import { escapeHtml } from "../utils/html";
import { funkrufnameSchluessel } from "../generator/GeneratorValidierung";
import { FUNKSPRUCH_VORLAGEN } from "../data/funkspruchVorlagen";
import { SZENARIEN } from "../data/szenarien";
import { szenarioMaxTeilnehmer, type Szenario } from "../types/Szenario";
import {
    leseTeilnehmer,
    planHatInhalt,
    type GrossuebungPlan,
    type PlanErgebnis,
    type PlanTeilnehmer
} from "./GrossuebungPlan";
import {
    belegteKreise,
    belegungVon,
    benannteKreise,
    benoetigteKreise,
    leitungVon,
    leitungsVorschlag,
    type Kreisbelegung
} from "./verteilung";

/**
 * Markup der Großübungs-Maske als reine Zeichenketten: Das Grundgerüst
 * entsteht einmal, die beweglichen Teile (Rufgruppen, Einteilung, Ergebnis,
 * Aushang) werden einzeln neu gesetzt, damit das Tippen in den Feldern
 * nicht durch ein Neuzeichnen unterbrochen wird.
 */

const e = escapeHtml;

interface ZahlFeld {
    id: string;
    feld: string;
    text: string;
    wert: number;
    min: number;
    /** data-Attribut: Einstellung (Standard) oder Feld des Plans. */
    art?: "einstellung" | "feld";
}

function zahlFeld({ id, feld, text, wert, min, art = "einstellung" }: ZahlFeld): string {
    return `<div class="col-6 col-md-3">
        <label for="${id}" class="form-label small mb-1">${e(text)}</label>
        <input type="number" inputmode="numeric" min="${min}" step="1" class="form-control" id="${id}" data-${art}="${feld}" value="${Number.isFinite(wert) ? wert : ""}">
    </div>`;
}

function schalter(id: string, feld: string, beschriftung: string, an: boolean): string {
    return `<div class="form-check form-switch">
        <input class="form-check-input" type="checkbox" role="switch" id="${id}" data-einstellung="${feld}"${an ? " checked" : ""}>
        <label class="form-check-label" for="${id}">${e(beschriftung)}</label>
    </div>`;
}

function renderVorlagen(plan: GrossuebungPlan): string {
    return Object.entries(FUNKSPRUCH_VORLAGEN).map(([schluessel, vorlage]) => `
        <div class="form-check">
            <input class="form-check-input" type="checkbox" id="guVorlage-${e(schluessel)}" data-vorlage="${e(schluessel)}"${plan.vorlagen.includes(schluessel) ? " checked" : ""}>
            <label class="form-check-label" for="guVorlage-${e(schluessel)}">${e(vorlage.text)} <span class="text-muted small">(${vorlage.anzahl})</span></label>
        </div>`).join("");
}

function renderSzenarioAuswahl(plan: GrossuebungPlan): string {
    const optionen = Object.entries(SZENARIEN).map(([slug, eintrag]) =>
        `<option value="${e(slug)}"${plan.szenarioSlug === slug ? " selected" : ""}>${e(eintrag.titel)}</option>`).join("");
    return `<select class="form-select" id="guSzenario" data-feld="szenarioSlug" aria-describedby="guSzenarioInfo">
        <option value="">Bitte wählen …</option>${optionen}
    </select>
    <p id="guSzenarioInfo" class="form-text mb-0"></p>`;
}

function renderEinstellungen(plan: GrossuebungPlan): string {
    const s = plan.einstellungen;
    const quelle = (wert: string, text: string) => `<div class="form-check form-check-inline">
        <input class="form-check-input" type="radio" name="guQuelle" id="guQuelle-${wert}" value="${wert}" data-feld="quelle"${plan.quelle === wert ? " checked" : ""}>
        <label class="form-check-label" for="guQuelle-${wert}">${text}</label>
    </div>`;
    const loesung = (wert: string, text: string) =>
        `<option value="${wert}"${s.loesungswort === wert ? " selected" : ""}>${text}</option>`;
    return `<section class="card mb-3">
        <div class="card-header"><h2 class="h5 mb-0"><i class="fas fa-sliders"></i> Funksprüche und Einstellungen</h2></div>
        <div class="card-body">
            <p class="small text-muted">Diese Einstellungen gelten für jeden Kreis gleich.</p>
            <div class="mb-3">${quelle("vorlagen", "Funksprüche aus Vorlagen")}${quelle("szenario", "Szenario")}</div>
            <div id="guQuelleVorlagen"${plan.quelle === "vorlagen" ? "" : " hidden"}>
                <fieldset class="mb-3">
                    <legend class="form-label small mb-1">Vorlagen</legend>
                    <div class="gu-vorlagen">${renderVorlagen(plan)}</div>
                </fieldset>
                <div class="row g-2 mb-3">
                    ${zahlFeld({ id: "guSpruecheProTeilnehmer", feld: "spruecheProTeilnehmer", text: "Funksprüche je Teilnehmer", wert: s.spruecheProTeilnehmer, min: 1 })}
                    ${zahlFeld({ id: "guSpruecheAnAlle", feld: "spruecheAnAlle", text: "davon an alle", wert: s.spruecheAnAlle, min: 0 })}
                    ${zahlFeld({ id: "guSpruecheAnMehrere", feld: "spruecheAnMehrere", text: "davon an mehrere", wert: s.spruecheAnMehrere, min: 0 })}
                    ${zahlFeld({ id: "guBuchstabierenAn", feld: "buchstabierenAn", text: "davon zum Buchstabieren", wert: s.buchstabierenAn, min: 0 })}
                </div>
                <div class="mb-3">
                    ${schalter("guAnmeldungAktiv", "anmeldungAktiv", "Anmeldung bei der Übungsleitung als erster Funkspruch", s.anmeldungAktiv)}
                    ${schalter("guAutoStaerke", "autoStaerkeErgaenzen", "Stärkemeldungen automatisch ergänzen", s.autoStaerkeErgaenzen)}
                    ${schalter("guNachrichtenArt", "nachrichtenArtAktiv", "Nachrichten als Durchsage oder Gespräch kennzeichnen", s.nachrichtenArtAktiv)}
                </div>
                <div class="row g-2 mb-3">
                    ${zahlFeld({ id: "guDurchsageAnteil", feld: "durchsageAnteilProzent", text: "Anteil Durchsagen in Prozent", wert: s.durchsageAnteilProzent, min: 0 })}
                    <div class="col-12 col-md-6">
                        <label for="guLoesungswort" class="form-label small mb-1">Lösungswörter</label>
                        <select class="form-select" id="guLoesungswort" data-einstellung="loesungswort">
                            ${loesung("none", "Keine")}
                            ${loesung("central", "Ein zufälliges Lösungswort je Kreis")}
                            ${loesung("individual", "Ein zufälliges Lösungswort je Teilnehmer")}
                        </select>
                    </div>
                </div>
            </div>
            <div id="guQuelleSzenario" class="mb-3"${plan.quelle === "szenario" ? "" : " hidden"}>
                <label for="guSzenario" class="form-label small mb-1">Szenario</label>
                ${renderSzenarioAuswahl(plan)}
                <p class="form-text">Ein Szenario gibt vor, wie viele Teilnehmer ein Kreis haben darf. Jeder Kreis spielt dasselbe Szenario.</p>
            </div>
            <div class="row g-2">
                <div class="col-12 col-md-6">
                    <label for="guSpielModus" class="form-label small mb-1">Spielmodus</label>
                    <select class="form-select" id="guSpielModus" data-einstellung="spielModus">
                        <option value="klassisch"${s.spielModus === "klassisch" ? " selected" : ""}>Klassisch</option>
                        <option value="xZeit"${s.spielModus === "xZeit" ? " selected" : ""}>X-Zeit (jede Nachricht hat einen Zeitpunkt)</option>
                    </select>
                </div>
                ${zahlFeld({ id: "guXZeitIntervall", feld: "xZeitIntervallMinuten", text: "X-Zeit: Abstand in Minuten", wert: s.xZeitIntervallMinuten, min: 1 })}
                ${zahlFeld({ id: "guXZeitStart", feld: "xZeitStartOffsetMinuten", text: "X-Zeit: Start nach Minuten", wert: s.xZeitStartOffsetMinuten, min: 0 })}
            </div>
        </div>
    </section>`;
}

/** Zeilen der Rufgruppentabelle. */
export function renderKreisZeilen(plan: GrossuebungPlan): string {
    return plan.kreise.map((kreis, index) => `<tr data-kreis-zeile="${e(kreis.id)}">
        <td class="text-muted">${index + 1}</td>
        <td><input type="text" class="form-control form-control-sm" data-kreis-feld="rufgruppe" data-kreis-id="${e(kreis.id)}" value="${e(kreis.rufgruppe)}" placeholder="z. B. T_OL_GOLD-${index + 1}" aria-label="Rufgruppe ${index + 1}" autocomplete="off"></td>
        <td><input type="text" class="form-control form-control-sm" data-kreis-feld="leitung" data-kreis-id="${e(kreis.id)}" value="${e(leitungVon(plan, kreis))}" placeholder="${e(leitungsVorschlag(plan, index) || "Funkrufname der Übungsleitung")}" aria-label="Übungsleitung für Rufgruppe ${index + 1}" autocomplete="off"></td>
        <td class="text-end"><button type="button" class="btn btn-sm btn-outline-danger" data-aktion="kreis-entfernen" data-kreis-id="${e(kreis.id)}" aria-label="Rufgruppe ${index + 1} entfernen"${plan.kreise.length <= 1 ? " disabled" : ""}>×</button></td>
    </tr>`).join("");
}

/** Kurzfassung über der Einteilung: Teilnehmer, Bedarf, eingetragene Rufgruppen. */
export function renderZaehler(plan: GrossuebungPlan): string {
    const anzahl = leseTeilnehmer(plan.teilnehmerText).length;
    const noetig = benoetigteKreise(anzahl, plan.maxGruppengroesse);
    const vorhanden = benannteKreise(plan).length;
    if (anzahl === 0) {
        return "Noch keine Teilnehmer eingetragen.";
    }
    const bedarf = `${anzahl} Teilnehmer, höchstens ${plan.maxGruppengroesse} je Kreis: ${noetig} ${noetig === 1 ? "Kreis" : "Kreise"} nötig`;
    return vorhanden < noetig
        ? `${bedarf}, eingetragen ${vorhanden === 1 ? "ist" : "sind"} ${vorhanden} ${vorhanden === 1 ? "Rufgruppe" : "Rufgruppen"}.`
        : `${bedarf}, ${vorhanden} ${vorhanden === 1 ? "Rufgruppe" : "Rufgruppen"} eingetragen.`;
}

function teilnehmerZeile(plan: GrossuebungPlan, t: PlanTeilnehmer, kreisId: string): string {
    const schluessel = funkrufnameSchluessel(t.name);
    const fix = plan.fixiert.includes(schluessel);
    const optionen = benannteKreise(plan).map(k =>
        `<option value="${e(k.id)}"${k.id === kreisId ? " selected" : ""}>${e(k.rufgruppe.trim())}</option>`).join("");
    return `<tr>
        <td>${e(t.name)}${t.stelle ? ` <span class="text-muted small">(${e(t.stelle)})</span>` : ""}</td>
        <td><select class="form-select form-select-sm" data-umsetzen="${e(schluessel)}" aria-label="Kreis für ${e(t.name)}">
            ${kreisId === "" ? "<option value=\"\" selected>– kein Kreis –</option>" : ""}${optionen}
        </select></td>
        <td class="text-nowrap"><label class="form-check mb-0"><input class="form-check-input" type="checkbox" data-fixieren="${e(schluessel)}"${fix ? " checked" : ""}${kreisId === "" ? " disabled" : ""}> <span class="form-check-label small">fest</span></label></td>
    </tr>`;
}

function kreisKarte(plan: GrossuebungPlan, k: Kreisbelegung): string {
    const zuViele = k.teilnehmer.length > plan.maxGruppengroesse;
    return `<div class="col-12 col-lg-6">
        <div class="card h-100 gu-kreis${zuViele ? " border-danger" : ""}" data-testid="gu-kreis">
            <div class="card-header py-2">
                <strong>${e(k.kreis.rufgruppe.trim())}</strong>
                <span class="badge ${zuViele ? "bg-danger" : "bg-secondary"} float-end">${k.teilnehmer.length} / ${plan.maxGruppengroesse}</span>
                <div class="small">Übungsleitung: ${k.leitung ? e(k.leitung) : "<span class=\"text-danger\">fehlt</span>"}</div>
            </div>
            <div class="table-responsive"><table class="table table-sm align-middle mb-0">
                <thead class="visually-hidden"><tr><th>Teilnehmer</th><th>Kreis</th><th>Fest</th></tr></thead>
                <tbody>${k.teilnehmer.map(t => teilnehmerZeile(plan, t, k.kreis.id)).join("")}</tbody>
            </table></div>
        </div>
    </div>`;
}

/** Die Einteilung: je belegtem Kreis eine Karte, dazu die noch nicht Eingeteilten. */
export function renderEinteilung(plan: GrossuebungPlan): string {
    const { kreise, ohneKreis } = belegungVon(plan);
    const belegt = kreise.filter(k => k.teilnehmer.length > 0);
    const frei = kreise.filter(k => k.teilnehmer.length === 0);
    if (belegt.length === 0 && ohneKreis.length === 0) {
        return "<p class=\"text-muted mb-0\">Trag Teilnehmer und Rufgruppen ein, dann lässt sich hier mischen.</p>";
    }
    const offen = ohneKreis.length === 0 ? "" : `<div class="col-12">
        <div class="card border-warning" data-testid="gu-ohne-kreis">
            <div class="card-header py-2"><strong>Noch nicht eingeteilt</strong> <span class="badge bg-warning text-dark float-end">${ohneKreis.length}</span></div>
            <div class="table-responsive"><table class="table table-sm align-middle mb-0">
                <tbody>${ohneKreis.map(t => teilnehmerZeile(plan, t, "")).join("")}</tbody>
            </table></div>
        </div>
    </div>`;
    const freiText = frei.length === 0 || belegt.length === 0 ? "" :
        `<p class="small text-muted mt-2 mb-0">Nicht belegt: ${frei.map(k => e(k.kreis.rufgruppe.trim())).join(", ")}</p>`;
    return `<div class="row g-3">${offen}${belegt.map(k => kreisKarte(plan, k)).join("")}</div>${freiText}`;
}

/** Stimmen die erzeugten Übungen noch mit der Planung überein? */
export function ergebnisIstAktuell(plan: GrossuebungPlan): boolean {
    const belegt = belegteKreise(plan);
    if (belegt.length !== plan.ergebnis.length) {
        return false;
    }
    return belegt.every(k => {
        const erzeugt = plan.ergebnis.find(r => r.kreisId === k.kreis.id);
        return !!erzeugt
            && erzeugt.rufgruppe === k.kreis.rufgruppe.trim()
            && erzeugt.leitung === k.leitung
            && erzeugt.teilnehmer.join("\n") === k.teilnehmer.map(t => t.name).join("\n");
    });
}

function ergebnisZeile(r: PlanErgebnis, basisUrl: string): string {
    return `<tr data-testid="gu-ergebnis-zeile">
        <td><strong>${e(r.rufgruppe)}</strong></td>
        <td>${e(r.leitung)}</td>
        <td>${r.teilnehmer.length}</td>
        <td><code>${e(r.uebungCode)}</code></td>
        <td class="text-nowrap">
            <a class="btn btn-sm btn-outline-primary" href="${e(basisUrl)}#/generator/${e(r.uebungId)}" target="_blank" rel="noopener">Übung und Ausdrucke</a>
            <a class="btn btn-sm btn-outline-secondary" href="${e(basisUrl)}#/uebungsleitung/${e(r.uebungId)}" target="_blank" rel="noopener">Übungsleitung</a>
        </td>
    </tr>`;
}

/** Liste der erzeugten Übungen; leer, solange nichts generiert wurde. */
export function renderErgebnis(plan: GrossuebungPlan, basisUrl: string): string {
    if (plan.ergebnis.length === 0) {
        return "";
    }
    const fehlend = belegteKreise(plan).filter(k => !plan.ergebnis.some(r => r.kreisId === k.kreis.id));
    let hinweis = "";
    if (fehlend.length > 0) {
        hinweis = `<div class="alert alert-warning" role="status">
            Für ${fehlend.map(k => e(k.kreis.rufgruppe.trim())).join(", ")} gibt es noch keine Übung.
            <button type="button" class="btn btn-sm btn-primary ms-2" data-aktion="fehlende" data-testid="gu-fehlende">Fehlende Kreise erzeugen</button>
        </div>`;
    } else if (!ergebnisIstAktuell(plan)) {
        hinweis = "<div class=\"alert alert-warning\" role=\"status\">Die Planung wurde seit dem Generieren geändert. " +
            "Die Übungen unten haben noch den alten Stand; mit „Übungen generieren“ legst du neue an.</div>";
    }
    return `<section class="card mb-3" data-testid="gu-ergebnis">
        <div class="card-header"><h2 class="h5 mb-0"><i class="fas fa-list-check"></i> Erzeugte Übungen</h2></div>
        <div class="card-body">
            ${hinweis}
            <div class="table-responsive"><table class="table table-striped align-middle">
                <thead><tr><th>Rufgruppe</th><th>Übungsleitung</th><th>Teilnehmer</th><th>Übungscode</th><th>Öffnen</th></tr></thead>
                <tbody>${plan.ergebnis.map(r => ergebnisZeile(r, basisUrl)).join("")}</tbody>
            </table></div>
            <p class="small text-muted mb-0">Jede Zeile ist eine eigene Übung. Vordrucke, ZIP und Teilnehmer-Links holst du in der jeweiligen Übung.
            Die Liste steht nur in diesem Browser, bis du die Planung verwirfst.</p>
        </div>
    </section>`;
}

/** Druckbare Einteilung: wer in welcher Rufgruppe mit welcher Übungsleitung arbeitet. */
export function renderAushang(plan: GrossuebungPlan): string {
    const datum = new Date(plan.datum);
    const datumText = Number.isNaN(datum.getTime()) ? "" : datum.toLocaleDateString("de-DE");
    const bloecke = belegteKreise(plan).map(k => `<section class="gu-aushang-kreis">
        <h2>${e(k.kreis.rufgruppe.trim())}</h2>
        <p>Übungsleitung: <strong>${e(k.leitung)}</strong></p>
        <ol>${k.teilnehmer.map(t => `<li>${e(t.name)}${t.stelle ? ` (${e(t.stelle)})` : ""}</li>`).join("")}</ol>
    </section>`).join("");
    return `<h1>${e(plan.name.trim() || "Sprechfunkübung")}</h1>
        <p>${datumText ? `${e(datumText)} · ` : ""}Einteilung der Sprechfunkverkehrskreise</p>
        <div class="gu-aushang-raster">${bloecke}</div>`;
}

/** Zeile unter der Überschrift: Wo liegt die Planung, und seit wann? */
export function speicherStandText(plan: GrossuebungPlan, gespeichert: boolean): string {
    if (!gespeichert) {
        return planHatInhalt(plan)
            ? "Achtung: Dieser Browser lässt das Speichern nicht zu. Die Planung geht verloren, wenn du die Seite schließt."
            : "Die Planung wird bei jeder Eingabe in diesem Browser gespeichert. Du kannst sie über mehrere Tage weiterführen, " +
              "aber nur auf diesem Gerät und in diesem Browser.";
    }
    const zeit = new Date(plan.gespeichertAm);
    const wann = Number.isNaN(zeit.getTime())
        ? ""
        : `: ${zeit.toLocaleDateString("de-DE")}, ${zeit.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })} Uhr`;
    return `In diesem Browser gespeichert${wann}. Nur auf diesem Gerät und in diesem Browser verfügbar.`;
}

export function szenarioInfoText(szenario: Szenario): string {
    return `${szenario.beschreibung} Für ${Math.max(2, szenario.minTeilnehmer)} bis ${szenarioMaxTeilnehmer(szenario)} Teilnehmer je Kreis.`;
}

/** Fehlerliste über dem Generieren-Knopf. */
export function renderFehler(fehler: readonly string[]): string {
    if (fehler.length === 0) {
        return "";
    }
    return `<div class="alert alert-danger" role="alert" data-testid="gu-fehler">
        <strong>Das fehlt noch:</strong>
        <ul class="mb-0">${fehler.map(f => `<li>${e(f)}</li>`).join("")}</ul>
    </div>`;
}

/** Grundgerüst der Maske mit allen Feldern; bewegliche Bereiche tragen eigene IDs. */
export function renderGeruest(plan: GrossuebungPlan): string {
    return `<div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <h1 class="h3 mb-0"><i class="fas fa-tower-broadcast"></i> Großübung planen</h1>
        <a class="btn btn-outline-secondary btn-sm" href="#/">Zurück zum Generator</a>
    </div>
    <p>Für Übungen mit mehreren Sprechfunkverkehrskreisen, die gleichzeitig laufen: Du trägst alle Teilnehmer und die Rufgruppen ein,
    lässt mischen und erzeugst für jeden Kreis eine eigene Übung auf einen Knopfdruck.</p>
    <p class="small text-muted" id="guSpeicherStand" role="status"></p>

    <section class="card mb-3">
        <div class="card-header"><h2 class="h5 mb-0"><i class="fas fa-clipboard"></i> Kopfdaten</h2></div>
        <div class="card-body row g-2">
            <div class="col-12 col-md-8">
                <label for="guName" class="form-label small mb-1">Name der Übung</label>
                <input type="text" class="form-control" id="guName" data-feld="name" value="${e(plan.name)}" placeholder="z. B. Sprechfunkübung Regionalbereich 2027" autocomplete="off">
                <p class="form-text mb-0">Jede Übung heißt danach „Name – Rufgruppe“.</p>
            </div>
            <div class="col-12 col-md-4">
                <label for="guDatum" class="form-label small mb-1">Datum</label>
                <input type="date" class="form-control" id="guDatum" data-feld="datum" value="${e(plan.datum)}">
            </div>
        </div>
    </section>

    <section class="card mb-3">
        <div class="card-header"><h2 class="h5 mb-0"><i class="fas fa-users"></i> Teilnehmer</h2></div>
        <div class="card-body">
            <label for="guTeilnehmer" class="form-label small mb-1">Funkrufnamen aller Teilnehmer, einer je Zeile</label>
            <textarea class="form-control font-monospace" id="guTeilnehmer" data-feld="teilnehmerText" rows="10" spellcheck="false" placeholder="Heros Oldenburg 16/11&#10;Heros Jever 21/10; Zugtrupp&#10;Florian Musterstadt 11/44-1">${e(plan.teilnehmerText)}</textarea>
            <p class="form-text mb-0">Ein Stellenname kann hinter einem Semikolon stehen. Die Liste lässt sich aus einer Tabelle einfügen (Rufname und Stelle in zwei Spalten).</p>
        </div>
    </section>

    <section class="card mb-3">
        <div class="card-header"><h2 class="h5 mb-0"><i class="fas fa-walkie-talkie"></i> Rufgruppen und Übungsleitung</h2></div>
        <div class="card-body">
            <div class="row g-2 mb-3">
                <div class="col-12 col-md-6">
                    <label for="guLeitungBasis" class="form-label small mb-1">Funkrufname der Übungsleitung (ohne Nummer)</label>
                    <input type="text" class="form-control" id="guLeitungBasis" data-feld="leitungBasis" value="${e(plan.leitungBasis)}" placeholder="z. B. Heros Wind" autocomplete="off">
                </div>
                ${zahlFeld({ id: "guLeitungStart", feld: "leitungStart", text: "Nummer des ersten Kreises", wert: plan.leitungStart, min: 0, art: "feld" })}
                ${zahlFeld({ id: "guMaxGruppe", feld: "maxGruppengroesse", text: "Höchstens Teilnehmer je Kreis", wert: plan.maxGruppengroesse, min: 1, art: "feld" })}
            </div>
            <div class="table-responsive"><table class="table table-sm align-middle">
                <thead><tr><th>Nr.</th><th>Rufgruppe</th><th>Übungsleitung</th><th></th></tr></thead>
                <tbody id="guKreisZeilen">${renderKreisZeilen(plan)}</tbody>
            </table></div>
            <button type="button" class="btn btn-sm btn-outline-primary" data-aktion="kreis-hinzu" data-testid="gu-kreis-hinzu"><i class="fas fa-plus"></i> Rufgruppe hinzufügen</button>
            <p class="form-text mb-0">Die Übungsleitung wird in Reihenfolge der Rufgruppen durchnummeriert; jeden Namen kannst du überschreiben.
            Belegt werden nur so viele Rufgruppen wie nötig, von oben nach unten.</p>
        </div>
    </section>

    ${renderEinstellungen(plan)}

    <section class="card mb-3">
        <div class="card-header"><h2 class="h5 mb-0"><i class="fas fa-shuffle"></i> Einteilung</h2></div>
        <div class="card-body">
            <p class="mb-2" id="guZaehler" role="status">${e(renderZaehler(plan))}</p>
            <div class="d-flex flex-wrap gap-2 mb-2">
                <button type="button" class="btn btn-primary" data-aktion="mischen" data-testid="gu-mischen"><i class="fas fa-shuffle"></i> Mischen und verteilen</button>
                <button type="button" class="btn btn-outline-primary" data-aktion="nur-neue" data-testid="gu-nur-neue">Nur neue Teilnehmer einteilen</button>
                <button type="button" class="btn btn-outline-secondary" data-aktion="drucken" data-testid="gu-drucken"><i class="fas fa-print"></i> Einteilung drucken</button>
            </div>
            <p class="small text-muted">Teilnehmer mit gleicher Herkunft (gleicher Name vor der Kennzahl) kommen möglichst in verschiedene Kreise.
            „Mischen und verteilen“ würfelt alle neu, die nicht als „fest“ markiert sind, auch von Hand umgesetzte.</p>
            <div id="guVerteilFehler"></div>
            <div id="guEinteilung">${renderEinteilung(plan)}</div>
        </div>
    </section>

    <section class="card mb-3">
        <div class="card-body">
            <div id="guFehler"></div>
            <div class="d-flex flex-wrap gap-2 align-items-center">
                <button type="button" class="btn btn-success btn-lg" data-aktion="generieren" data-testid="gu-generieren"><i class="fas fa-bolt"></i> Übungen generieren</button>
                <span id="guFortschritt" class="small" role="status" aria-live="polite"></span>
                <button type="button" class="btn btn-outline-danger ms-auto" data-aktion="verwerfen" data-testid="gu-verwerfen">Planung verwerfen</button>
            </div>
        </div>
    </section>

    <div id="guErgebnis"></div>
    <div id="grossuebungAushang" class="gu-aushang"></div>`;
}
