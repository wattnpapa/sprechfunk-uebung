import type { LoesungswortOption } from "../generator/GeneratorStateService";
import { funkrufnameSchluessel } from "../generator/GeneratorValidierung";

/**
 * Planung einer Großübung: mehrere Sprechfunkverkehrskreise, die parallel
 * laufen. Aus einem Plan entsteht je belegter Rufgruppe eine eigene Übung.
 *
 * Der Plan liegt im localStorage, damit sich eine Übung über mehrere Tage
 * vorbereiten lässt (Teilnehmer kommen dazu, die Einteilung wird nachgezogen).
 * Wie der Generator-Entwurf gilt er nur für dieses Gerät und diesen Browser;
 * er bleibt auch nach dem Generieren stehen, bis er verworfen wird, damit die
 * Liste der erzeugten Übungen nicht mit dem Tab verschwindet.
 */

export const PLAN_SCHLUESSEL = "grossuebungPlan:v1";

export interface PlanTeilnehmer {
    name: string;
    /** Optionaler Stellenname; leer, wenn keiner angegeben ist. */
    stelle: string;
}

export interface PlanKreis {
    id: string;
    rufgruppe: string;
    /** Eigener Funkrufname der Übungsleitung; leer = durchnummerierter Vorschlag. */
    leitung: string;
}

export type PlanQuelle = "vorlagen" | "szenario";

export interface PlanEinstellungen {
    spruecheProTeilnehmer: number;
    spruecheAnAlle: number;
    spruecheAnMehrere: number;
    buchstabierenAn: number;
    anmeldungAktiv: boolean;
    autoStaerkeErgaenzen: boolean;
    nachrichtenArtAktiv: boolean;
    durchsageAnteilProzent: number;
    spielModus: "klassisch" | "xZeit";
    xZeitIntervallMinuten: number;
    xZeitStartOffsetMinuten: number;
    loesungswort: LoesungswortOption;
}

/** Eine aus dem Plan erzeugte und gespeicherte Übung. */
export interface PlanErgebnis {
    kreisId: string;
    rufgruppe: string;
    leitung: string;
    uebungId: string;
    uebungCode: string;
    name: string;
    teilnehmer: string[];
}

export interface GrossuebungPlan {
    version: 1;
    gespeichertAm: string;
    name: string;
    /** ISO-Datum (JJJJ-MM-TT). */
    datum: string;
    /** Rohtext der Teilnehmerliste: ein Funkrufname je Zeile, Stelle nach Semikolon. */
    teilnehmerText: string;
    leitungBasis: string;
    leitungStart: number;
    maxGruppengroesse: number;
    kreise: PlanKreis[];
    /** Funkrufname-Schlüssel → ID des Kreises. */
    einteilung: Record<string, string>;
    /** Funkrufname-Schlüssel der Teilnehmer, die beim Mischen in ihrem Kreis bleiben. */
    fixiert: string[];
    quelle: PlanQuelle;
    vorlagen: string[];
    szenarioSlug: string;
    einstellungen: PlanEinstellungen;
    ergebnis: PlanErgebnis[];
}

export function neueKreisId(): string {
    const c = globalThis.crypto;
    if (c && typeof c.randomUUID === "function") {
        return c.randomUUID().slice(0, 8);
    }
    return Math.random().toString(36).slice(2, 10);
}

function heute(): string {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function neuerPlan(): GrossuebungPlan {
    return {
        version: 1,
        gespeichertAm: "",
        name: "",
        datum: heute(),
        teilnehmerText: "",
        leitungBasis: "",
        leitungStart: 1,
        maxGruppengroesse: 8,
        kreise: [{ id: neueKreisId(), rufgruppe: "", leitung: "" }],
        einteilung: {},
        fixiert: [],
        quelle: "vorlagen",
        vorlagen: [],
        szenarioSlug: "",
        einstellungen: {
            spruecheProTeilnehmer: 10,
            spruecheAnAlle: 1,
            spruecheAnMehrere: 3,
            buchstabierenAn: 5,
            anmeldungAktiv: true,
            autoStaerkeErgaenzen: true,
            nachrichtenArtAktiv: false,
            durchsageAnteilProzent: 50,
            spielModus: "klassisch",
            xZeitIntervallMinuten: 5,
            xZeitStartOffsetMinuten: 0,
            loesungswort: "none"
        },
        ergebnis: []
    };
}

/**
 * Liest die Teilnehmerliste: eine Zeile je Teilnehmer, der Stellenname steht
 * optional hinter einem Semikolon oder Tabulator (so kommt er aus einer
 * Tabellenkalkulation). Leere Zeilen zählen nicht.
 */
export function leseTeilnehmer(text: string): PlanTeilnehmer[] {
    return text.split(/\r?\n/).flatMap(zeile => {
        const [name = "", ...rest] = zeile.split(/[;\t]/);
        const sauber = name.replace(/\s+/g, " ").trim();
        return sauber === "" ? [] : [{ name: sauber, stelle: rest.join(" ").replace(/\s+/g, " ").trim() }];
    });
}

/** Funkrufnamen, die in der Liste mehrfach vorkommen (in der Schreibweise des ersten Auftretens). */
export function doppelteTeilnehmer(teilnehmer: readonly PlanTeilnehmer[]): string[] {
    const gesehen = new Map<string, { name: string; anzahl: number }>();
    for (const t of teilnehmer) {
        const schluessel = funkrufnameSchluessel(t.name);
        const eintrag = gesehen.get(schluessel);
        if (eintrag) {
            eintrag.anzahl++;
        } else {
            gesehen.set(schluessel, { name: t.name, anzahl: 1 });
        }
    }
    return [...gesehen.values()].filter(e => e.anzahl > 1).map(e => e.name);
}

type Speicher = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function speicher(): Speicher | null {
    try {
        return (globalThis as { localStorage?: Speicher }).localStorage ?? null;
    } catch {
        return null;
    }
}

/** Speichert den Plan; `false`, wenn der Browser das Speichern verweigert. */
export function speicherePlan(plan: GrossuebungPlan): boolean {
    try {
        const s = speicher();
        if (!s) {
            return false;
        }
        plan.gespeichertAm = new Date().toISOString();
        s.setItem(PLAN_SCHLUESSEL, JSON.stringify(plan));
        return true;
    } catch {
        return false;
    }
}

export function verwerfePlan(): void {
    try {
        speicher()?.removeItem(PLAN_SCHLUESSEL);
    } catch {
        // Gesperrter Speicher: Es gibt dann auch nichts zu verwerfen.
    }
}

export function ladePlan(): GrossuebungPlan | null {
    try {
        const roh = speicher()?.getItem(PLAN_SCHLUESSEL);
        return roh ? pruefePlanDaten(JSON.parse(roh)) : null;
    } catch {
        return null;
    }
}

function istObjekt(wert: unknown): wert is Record<string, unknown> {
    return !!wert && typeof wert === "object" && !Array.isArray(wert);
}

function istStringListe(wert: unknown): wert is string[] {
    return Array.isArray(wert) && wert.every(v => typeof v === "string");
}

function istKreis(wert: unknown): wert is PlanKreis {
    return istObjekt(wert) && typeof wert["id"] === "string" && wert["id"] !== ""
        && typeof wert["rufgruppe"] === "string" && typeof wert["leitung"] === "string";
}

function istErgebnis(wert: unknown): wert is PlanErgebnis {
    return istObjekt(wert)
        && ["kreisId", "rufgruppe", "leitung", "uebungId", "uebungCode", "name"].every(k => typeof wert[k] === "string")
        && istStringListe(wert["teilnehmer"]);
}

const ZAHLEN: readonly (keyof PlanEinstellungen)[] = [
    "spruecheProTeilnehmer", "spruecheAnAlle", "spruecheAnMehrere", "buchstabierenAn",
    "durchsageAnteilProzent", "xZeitIntervallMinuten", "xZeitStartOffsetMinuten"
];
const SCHALTER: readonly (keyof PlanEinstellungen)[] = ["anmeldungAktiv", "autoStaerkeErgaenzen", "nachrichtenArtAktiv"];

function istEinstellungen(wert: unknown): wert is PlanEinstellungen {
    return istObjekt(wert)
        && ZAHLEN.every(k => typeof wert[k] === "number" && Number.isFinite(wert[k]))
        && SCHALTER.every(k => typeof wert[k] === "boolean")
        && (wert["spielModus"] === "klassisch" || wert["spielModus"] === "xZeit")
        && ["none", "central", "individual"].includes(wert["loesungswort"] as string);
}

function hatGueltigeKopfdaten(p: Record<string, unknown>): boolean {
    return p["version"] === 1
        && ["name", "datum", "teilnehmerText", "leitungBasis", "szenarioSlug"].every(k => typeof p[k] === "string")
        && ["leitungStart", "maxGruppengroesse"].every(k => typeof p[k] === "number" && Number.isFinite(p[k]))
        && (p["quelle"] === "vorlagen" || p["quelle"] === "szenario");
}

function hatGueltigeListen(p: Record<string, unknown>): boolean {
    return Array.isArray(p["kreise"]) && p["kreise"].every(istKreis)
        && istObjekt(p["einteilung"]) && Object.values(p["einteilung"]).every(v => typeof v === "string")
        && istStringListe(p["fixiert"])
        && istStringListe(p["vorlagen"])
        && Array.isArray(p["ergebnis"]) && p["ergebnis"].every(istErgebnis);
}

/** Prüft einen gelesenen Plan; alles Unerwartete verwirft ihn ganz. */
export function pruefePlanDaten(roh: unknown): GrossuebungPlan | null {
    if (!istObjekt(roh) || !hatGueltigeKopfdaten(roh) || !hatGueltigeListen(roh) || !istEinstellungen(roh["einstellungen"])) {
        return null;
    }
    return {
        ...(roh as unknown as GrossuebungPlan),
        gespeichertAm: typeof roh["gespeichertAm"] === "string" ? roh["gespeichertAm"] : ""
    };
}

/** Ein Plan ohne jede Eingabe: Verwerfen braucht dann keine Rückfrage. */
export function planHatInhalt(plan: GrossuebungPlan): boolean {
    return plan.name.trim() !== ""
        || plan.teilnehmerText.trim() !== ""
        || plan.leitungBasis.trim() !== ""
        || plan.kreise.some(k => k.rufgruppe.trim() !== "" || k.leitung.trim() !== "")
        || plan.ergebnis.length > 0;
}
