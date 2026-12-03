import type { Firestore } from "firebase/firestore";
import { FirebaseService } from "../services/FirebaseService";
import { GenerationService } from "../services/GenerationService";
import { FUNKSPRUCH_VORLAGEN } from "../data/funkspruchVorlagen";
import { SZENARIEN } from "../data/szenarien";
import { uiFeedback } from "../core/UiFeedback";
import {
    ladePlan,
    neueKreisId,
    neuerPlan,
    planHatInhalt,
    speicherePlan,
    verwerfePlan,
    type GrossuebungPlan
} from "./GrossuebungPlan";
import {
    belegteKreise,
    bereinigeEinteilung,
    leitungVon,
    leitungsVorschlag,
    pruefePlan,
    verteile,
    type Kreisbelegung,
    type VerteilModus
} from "./verteilung";
import { erzeugeUebungen, type ErzeugungsErgebnis, type Spruchquelle } from "./erzeugung";
import { ladeBuildInfo, Quellenlader } from "./quellen";
import { setzeEinstellung, setzeFeld, setzeKreisFeld, zahlAusFeld } from "./planEingabe";
import {
    renderAushang,
    renderEinteilung,
    renderErgebnis,
    renderFehler,
    renderGeruest,
    renderKreisZeilen,
    renderZaehler,
    speicherStandText,
    szenarioInfoText
} from "./GrossuebungView";

/**
 * Controller der Großübungs-Maske (Route `#/grossuebung`). Hält den Plan,
 * schreibt jede Eingabe sofort in den localStorage und stößt Mischen und
 * Generieren an. Das Markup kommt aus GrossuebungView, die Regeln aus
 * verteilung.ts.
 */

class GrossuebungController {
    private plan: GrossuebungPlan = neuerPlan();
    private gebunden = false;
    private laeuft = false;
    private buildInfo = "dev";
    private readonly generationService = new GenerationService();
    private readonly quellen = new Quellenlader();
    private firebaseService: FirebaseService;

    constructor(db: Firestore) {
        this.firebaseService = new FirebaseService(db);
        void ladeBuildInfo().then(info => {
            this.buildInfo = info;
        });
    }

    public setDb(db: Firestore): void {
        this.firebaseService = new FirebaseService(db);
    }

    private wurzel(): HTMLElement | null {
        return document.getElementById("grossuebungContent");
    }

    private el<T extends HTMLElement = HTMLElement>(id: string): T | null {
        return document.getElementById(id) as T | null;
    }

    /** Beim Betreten der Route: gespeicherten Plan laden und die Maske zeichnen. */
    public zeige(): void {
        const wurzel = this.wurzel();
        if (!wurzel || this.laeuft) {
            return;
        }
        this.plan = ladePlan() ?? neuerPlan();
        wurzel.innerHTML = renderGeruest(this.plan);
        if (!this.gebunden) {
            this.gebunden = true;
            wurzel.addEventListener("input", ereignis => this.beiEingabe(ereignis));
            wurzel.addEventListener("change", ereignis => this.beiAenderung(ereignis));
            wurzel.addEventListener("click", ereignis => this.beiKlick(ereignis));
        }
        this.zeigeSpeicherStand(this.plan.gespeichertAm !== "");
        this.aktualisiereBewegliches();
        void this.aktualisiereSzenarioInfo();
    }

    private speichere(): void {
        this.zeigeSpeicherStand(speicherePlan(this.plan));
    }

    private zeigeSpeicherStand(gespeichert: boolean): void {
        const stand = this.el("guSpeicherStand");
        if (stand) {
            stand.textContent = speicherStandText(this.plan, gespeichert);
        }
    }

    /** Zeichnet alles neu, was von Teilnehmern, Rufgruppen und Einteilung abhängt. */
    private aktualisiereBewegliches(): void {
        const setze = (id: string, html: string) => {
            const ziel = this.el(id);
            if (ziel) {
                ziel.innerHTML = html;
            }
        };
        const zaehler = this.el("guZaehler");
        if (zaehler) {
            zaehler.textContent = renderZaehler(this.plan);
        }
        setze("guEinteilung", renderEinteilung(this.plan));
        setze("guErgebnis", renderErgebnis(this.plan, this.basisUrl()));
        setze("grossuebungAushang", renderAushang(this.plan));
    }

    private basisUrl(): string {
        return `${window.location.origin}${window.location.pathname}`;
    }

    /** Leitungsfelder ohne eigenen Eintrag folgen dem Vorschlag. */
    private aktualisiereLeitungsFelder(): void {
        this.plan.kreise.forEach((kreis, index) => {
            const feld = this.wurzel()?.querySelector<HTMLInputElement>(
                `input[data-kreis-feld="leitung"][data-kreis-id="${kreis.id}"]`
            );
            if (!feld) {
                return;
            }
            feld.placeholder = leitungsVorschlag(this.plan, index) || "Funkrufname der Übungsleitung";
            if (kreis.leitung === "" && feld !== document.activeElement) {
                feld.value = leitungVon(this.plan, kreis);
            }
        });
    }

    private beiEingabe(ereignis: Event): void {
        const ziel = ereignis.target as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
        const feld = ziel.dataset["feld"];
        const kreisFeld = ziel.dataset["kreisFeld"];
        if (feld && feld !== "quelle") {
            this.uebernimmFeld(feld, ziel.value);
        } else if (kreisFeld) {
            setzeKreisFeld(this.plan, ziel.dataset["kreisId"] ?? "", { feld: kreisFeld, wert: ziel.value });
            this.aktualisiereBewegliches();
        } else if (ziel.dataset["einstellung"] && ziel instanceof HTMLInputElement && ziel.type === "number") {
            setzeEinstellung(this.plan, ziel.dataset["einstellung"], zahlAusFeld(ziel.value));
        } else {
            return;
        }
        this.speichere();
    }

    private uebernimmFeld(feld: string, wert: string): void {
        if (!setzeFeld(this.plan, feld, wert)) {
            return;
        }
        if (feld === "leitungBasis" || feld === "leitungStart") {
            this.aktualisiereLeitungsFelder();
        }
        if (feld === "szenarioSlug") {
            void this.aktualisiereSzenarioInfo();
        }
        this.aktualisiereBewegliches();
    }

    private beiAenderung(ereignis: Event): void {
        const ziel = ereignis.target as HTMLInputElement | HTMLSelectElement;
        if (ziel.dataset["kreisFeld"] === "leitung") {
            // Leer verlassen: zurück zum durchnummerierten Vorschlag.
            this.aktualisiereLeitungsFelder();
            return;
        }
        if (this.aendereAuswahl(ziel) || this.aendereEinteilung(ziel)) {
            this.speichere();
        }
    }

    /** Quelle, Vorlagen, Schalter und Auswahlfelder der Einstellungen. */
    private aendereAuswahl(ziel: HTMLInputElement | HTMLSelectElement): boolean {
        const daten = ziel.dataset;
        if (daten["feld"] === "quelle") {
            this.plan.quelle = ziel.value === "szenario" ? "szenario" : "vorlagen";
            this.el("guQuelleVorlagen")?.toggleAttribute("hidden", this.plan.quelle !== "vorlagen");
            this.el("guQuelleSzenario")?.toggleAttribute("hidden", this.plan.quelle !== "szenario");
            return true;
        }
        if (daten["vorlage"]) {
            const an = (ziel as HTMLInputElement).checked;
            this.plan.vorlagen = Object.keys(FUNKSPRUCH_VORLAGEN).filter(k =>
                k === daten["vorlage"] ? an : this.plan.vorlagen.includes(k));
            return true;
        }
        if (!daten["einstellung"] || (ziel instanceof HTMLInputElement && ziel.type !== "checkbox")) {
            return false;
        }
        setzeEinstellung(this.plan, daten["einstellung"], ziel instanceof HTMLInputElement ? ziel.checked : ziel.value);
        return true;
    }

    /** Umsetzen und Fixieren einzelner Teilnehmer. */
    private aendereEinteilung(ziel: HTMLInputElement | HTMLSelectElement): boolean {
        const { umsetzen, fixieren } = ziel.dataset;
        if (umsetzen) {
            this.setzeUm(umsetzen, ziel.value);
            return true;
        }
        if (fixieren) {
            this.plan.fixiert = this.plan.fixiert.filter(n => n !== fixieren);
            if ((ziel as HTMLInputElement).checked) {
                this.plan.fixiert.push(fixieren);
            }
            return true;
        }
        return false;
    }

    private setzeUm(schluessel: string, kreisId: string): void {
        if (kreisId === "") {
            return;
        }
        this.plan.einteilung = { ...this.plan.einteilung, [schluessel]: kreisId };
        this.aktualisiereBewegliches();
    }

    private beiKlick(ereignis: Event): void {
        const knopf = (ereignis.target as HTMLElement).closest<HTMLElement>("[data-aktion]");
        if (!knopf || this.laeuft) {
            return;
        }
        const aktionen: Record<string, () => void> = {
            "kreis-hinzu": () => this.fuegeKreisHinzu(),
            "kreis-entfernen": () => this.entferneKreis(knopf.dataset["kreisId"] ?? ""),
            "mischen": () => this.mische("alle"),
            "nur-neue": () => this.mische("nurNeue"),
            "drucken": () => this.drucke(),
            "generieren": () => void this.generiere(false),
            "fehlende": () => void this.generiere(true),
            "verwerfen": () => this.verwerfe()
        };
        aktionen[knopf.dataset["aktion"] ?? ""]?.();
    }

    private fuegeKreisHinzu(): void {
        this.plan.kreise.push({ id: neueKreisId(), rufgruppe: "", leitung: "" });
        this.zeichneKreise();
        this.wurzel()?.querySelector<HTMLInputElement>("#guKreisZeilen tr:last-child input")?.focus();
    }

    private zeichneKreise(): void {
        const zeilen = this.el("guKreisZeilen");
        if (zeilen) {
            zeilen.innerHTML = renderKreisZeilen(this.plan);
        }
        this.aktualisiereBewegliches();
        this.speichere();
    }

    private entferneKreis(kreisId: string): void {
        const kreis = this.plan.kreise.find(k => k.id === kreisId);
        if (!kreis || this.plan.kreise.length <= 1) {
            return;
        }
        const betroffen = Object.values(this.plan.einteilung).filter(id => id === kreisId).length;
        if (betroffen > 0 && !uiFeedback.confirm(
            `Rufgruppe „${kreis.rufgruppe.trim() || "ohne Namen"}“ entfernen? ${betroffen} Teilnehmer sind dort eingeteilt und brauchen danach einen neuen Kreis.`
        )) {
            return;
        }
        this.plan.kreise = this.plan.kreise.filter(k => k.id !== kreisId);
        bereinigeEinteilung(this.plan);
        this.zeichneKreise();
    }

    private mische(modus: VerteilModus): void {
        const ergebnis = verteile(this.plan, modus);
        const fehler = this.el("guVerteilFehler");
        if (fehler) {
            fehler.innerHTML = renderFehler(ergebnis.fehler);
        }
        if (ergebnis.fehler.length > 0) {
            return;
        }
        this.plan.einteilung = ergebnis.einteilung;
        bereinigeEinteilung(this.plan);
        this.aktualisiereBewegliches();
        this.speichere();
    }

    private drucke(): void {
        if (belegteKreise(this.plan).length === 0) {
            uiFeedback.info("Es gibt noch keine Einteilung zum Drucken.");
            return;
        }
        document.body.classList.add("gu-druck");
        window.addEventListener("afterprint", () => document.body.classList.remove("gu-druck"), { once: true });
        window.print();
    }

    private verwerfe(): void {
        if (planHatInhalt(this.plan) && !uiFeedback.confirm(
            "Planung verwerfen? Teilnehmer, Rufgruppen, Einteilung und die Liste der erzeugten Übungen werden aus diesem Browser gelöscht. " +
            "Schon erzeugte Übungen bleiben bestehen, du erreichst sie dann nur noch über ihre Links."
        )) {
            return;
        }
        verwerfePlan();
        this.zeige();
    }

    private async aktualisiereSzenarioInfo(): Promise<void> {
        const slug = this.plan.szenarioSlug;
        const info = this.el("guSzenarioInfo");
        if (!info) {
            return;
        }
        info.textContent = "";
        if (!slug || !SZENARIEN[slug]) {
            return;
        }
        try {
            const szenario = await this.quellen.ladeSzenario(slug);
            if (this.plan.szenarioSlug === slug) {
                info.textContent = szenarioInfoText(szenario);
            }
        } catch {
            info.textContent = "Das Szenario konnte nicht geladen werden.";
        }
    }

    private zeigeFehler(fehler: readonly string[]): void {
        const ziel = this.el("guFehler");
        if (ziel) {
            ziel.innerHTML = renderFehler(fehler);
            if (fehler.length > 0) {
                ziel.scrollIntoView({ block: "center", behavior: "smooth" });
            }
        }
    }

    private setzeBeschaeftigt(an: boolean, text = ""): void {
        this.laeuft = an;
        this.wurzel()?.querySelectorAll<HTMLButtonElement>("button[data-aktion]").forEach(knopf => {
            knopf.disabled = an || (knopf.dataset["aktion"] === "kreis-entfernen" && this.plan.kreise.length <= 1);
        });
        const fortschritt = this.el("guFortschritt");
        if (fortschritt) {
            fortschritt.textContent = text;
        }
    }

    /** Lädt Spruch-Pool oder Szenario; `null` nach gezeigter Fehlermeldung. */
    private async ladeQuelle(): Promise<Spruchquelle | null> {
        try {
            return await this.quellen.ladeQuelle(this.plan);
        } catch (error) {
            console.error(error);
            this.zeigeFehler(["Die Funksprüche konnten nicht geladen werden. Prüfe die Internetverbindung und versuche es erneut."]);
            return null;
        }
    }

    private zuErzeugendeKreise(nurFehlende: boolean): Kreisbelegung[] {
        const belegt = belegteKreise(this.plan);
        return nurFehlende
            ? belegt.filter(k => !this.plan.ergebnis.some(r => r.kreisId === k.kreis.id))
            : belegt;
    }

    /** Prüfung vor dem Laden der Funksprüche; `false` nach gezeigter Meldung oder Abbruch. */
    private darfGenerieren(nurFehlende: boolean): boolean {
        this.zeigeFehler([]);
        const vorab = pruefePlan(this.plan);
        if (vorab.length > 0) {
            this.zeigeFehler(vorab);
            return false;
        }
        if (typeof navigator !== "undefined" && navigator.onLine === false) {
            this.zeigeFehler(["Keine Internetverbindung. Ohne Verbindung lassen sich die Übungen nicht speichern."]);
            return false;
        }
        return nurFehlende || this.plan.ergebnis.length === 0 || uiFeedback.confirm(
            `Es gibt schon ${this.plan.ergebnis.length} erzeugte Übungen aus dieser Planung. Neue Übungen anlegen? ` +
            "Die bisherigen bleiben bestehen, stehen dann aber nicht mehr in dieser Liste."
        );
    }

    private async generiere(nurFehlende: boolean): Promise<void> {
        if (this.laeuft || !this.darfGenerieren(nurFehlende)) {
            return;
        }
        this.setzeBeschaeftigt(true, "Funksprüche werden geladen …");
        try {
            const quelle = await this.ladeQuelle();
            if (!quelle) {
                return;
            }
            const fehler = pruefePlan(this.plan, quelle.szenario);
            if (fehler.length > 0) {
                this.zeigeFehler(fehler);
                return;
            }
            const kreise = this.zuErzeugendeKreise(nurFehlende);
            const lauf = await erzeugeUebungen(
                { plan: this.plan, kreise, quelle },
                { generationService: this.generationService, speicher: this.firebaseService, buildInfo: this.buildInfo },
                (fertig, gesamt) => this.setzeBeschaeftigt(true, `Übung ${Math.min(fertig + 1, gesamt)} von ${gesamt} wird erzeugt …`)
            );
            this.plan.ergebnis = [...(nurFehlende ? this.plan.ergebnis : []), ...lauf.ergebnisse];
            this.speichere();
            this.aktualisiereBewegliches();
            this.meldeLauf(lauf, kreise.length);
        } finally {
            this.setzeBeschaeftigt(false);
        }
    }

    private meldeLauf(lauf: ErzeugungsErgebnis, gesamt: number): void {
        if (!lauf.gescheitertBei) {
            this.el("guErgebnis")?.scrollIntoView({ block: "start", behavior: "smooth" });
            return;
        }
        this.zeigeFehler([
            `Das Speichern ist bei ${lauf.gescheitertBei} gescheitert, vermutlich wegen der Internetverbindung. ` +
            `${lauf.ergebnisse.length} von ${gesamt} Übungen sind gespeichert und stehen unten; ` +
            "die übrigen holst du mit „Fehlende Kreise erzeugen“ nach."
        ]);
    }
}

let controller: GrossuebungController | null = null;

export function initGrossuebung(db: Firestore): void {
    if (controller) {
        controller.setDb(db);
    } else {
        controller = new GrossuebungController(db);
    }
    controller.zeige();
}
