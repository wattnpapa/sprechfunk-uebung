import { funkrufnameSchluessel, pruefeVerteilung, pruefeXZeit } from "../generator/GeneratorValidierung";
import { randomInt, shuffle, type Rng } from "../utils/random";
import { szenarioMaxTeilnehmer, type Szenario } from "../types/Szenario";
import {
    doppelteTeilnehmer,
    leseTeilnehmer,
    type GrossuebungPlan,
    type PlanKreis,
    type PlanTeilnehmer
} from "./GrossuebungPlan";

/**
 * Einteilung der Teilnehmer auf die Sprechfunkverkehrskreise einer Großübung.
 * Reine Funktionen ohne DOM, damit sich Mischen und Prüfen testen lassen.
 */

/**
 * Herkunft eines Funkrufnamens: alles vor der Kennzahl. „Heros Oldenburg
 * 16/11“ und „Heros Oldenburg 21/10“ kommen beide von „heros oldenburg“ und
 * sollen möglichst in verschiedenen Kreisen landen.
 */
export function herkunft(name: string): string {
    const teile = funkrufnameSchluessel(name).split(" ");
    while (teile.length > 1 && /\d/.test(teile[teile.length - 1] ?? "")) {
        teile.pop();
    }
    return teile.join(" ");
}

/** Kreise mit eingetragener Rufgruppe, in Listenreihenfolge. */
export function benannteKreise(plan: GrossuebungPlan): PlanKreis[] {
    return plan.kreise.filter(k => k.rufgruppe.trim() !== "");
}

/** So wenige Kreise wie nötig: die Maximalgröße entscheidet. */
export function benoetigteKreise(anzahlTeilnehmer: number, maxGruppengroesse: number): number {
    if (anzahlTeilnehmer <= 0 || !Number.isInteger(maxGruppengroesse) || maxGruppengroesse < 1) {
        return 0;
    }
    return Math.ceil(anzahlTeilnehmer / maxGruppengroesse);
}

/** Durchnummerierter Vorschlag für die Übungsleitung des Kreises an Position `index`. */
export function leitungsVorschlag(plan: GrossuebungPlan, index: number): string {
    const basis = plan.leitungBasis.replace(/\s+/g, " ").trim();
    if (basis === "") {
        return "";
    }
    const start = Number.isInteger(plan.leitungStart) ? plan.leitungStart : 1;
    return `${basis} ${start + index}`;
}

/** Funkrufname der Übungsleitung eines Kreises: eigener Eintrag vor Vorschlag. */
export function leitungVon(plan: GrossuebungPlan, kreis: PlanKreis): string {
    const eigen = kreis.leitung.replace(/\s+/g, " ").trim();
    return eigen !== "" ? eigen : leitungsVorschlag(plan, plan.kreise.indexOf(kreis));
}

export interface Kreisbelegung {
    kreis: PlanKreis;
    leitung: string;
    teilnehmer: PlanTeilnehmer[];
}

export interface Belegung {
    /** Alle Kreise mit Rufgruppe, auch leere. */
    kreise: Kreisbelegung[];
    /** Teilnehmer ohne (gültigen) Kreis. */
    ohneKreis: PlanTeilnehmer[];
}

export function belegungVon(plan: GrossuebungPlan): Belegung {
    const kreise: Kreisbelegung[] = benannteKreise(plan).map(kreis => ({
        kreis,
        leitung: leitungVon(plan, kreis),
        teilnehmer: []
    }));
    const nachId = new Map(kreise.map(k => [k.kreis.id, k]));
    const ohneKreis: PlanTeilnehmer[] = [];
    for (const t of leseTeilnehmer(plan.teilnehmerText)) {
        const ziel = nachId.get(plan.einteilung[funkrufnameSchluessel(t.name)] ?? "");
        (ziel ? ziel.teilnehmer : ohneKreis).push(t);
    }
    return { kreise, ohneKreis };
}

export type VerteilModus = "alle" | "nurNeue";

export interface VerteilErgebnis {
    einteilung: Record<string, string>;
    /** Leer, wenn verteilt wurde; sonst bleibt die bisherige Einteilung gültig. */
    fehler: string[];
}

interface Topf {
    id: string;
    herkuenfte: Map<string, number>;
    anzahl: number;
}

function eingabeFehler(plan: GrossuebungPlan, teilnehmer: PlanTeilnehmer[], kreise: PlanKreis[]): string[] {
    const fehler: string[] = [];
    if (teilnehmer.length === 0) {
        fehler.push("Trag zuerst die Funkrufnamen der Teilnehmer ein.");
    }
    const doppelt = doppelteTeilnehmer(teilnehmer);
    if (doppelt.length > 0) {
        fehler.push(`Funkrufnamen müssen eindeutig sein, doppelt: ${doppelt.join(", ")}.`);
    }
    if (!Number.isInteger(plan.maxGruppengroesse) || plan.maxGruppengroesse < 1) {
        fehler.push("Die maximale Gruppengröße muss eine ganze Zahl ab 1 sein.");
        return fehler;
    }
    const noetig = benoetigteKreise(teilnehmer.length, plan.maxGruppengroesse);
    if (kreise.length < noetig) {
        fehler.push(
            `Für ${teilnehmer.length} Teilnehmer mit höchstens ${plan.maxGruppengroesse} je Kreis ` +
            `brauchst du ${noetig} Rufgruppen, eingetragen sind ${kreise.length}.`
        );
    }
    return fehler;
}

/** Kreise, die belegt werden: zuerst die mit festen Teilnehmern, dann von oben auffüllen. */
function waehleKreise(kreise: PlanKreis[], belegt: Set<string>, noetig: number): PlanKreis[] {
    const gewaehlt = new Set(kreise.filter(k => belegt.has(k.id)).map(k => k.id));
    for (const kreis of kreise) {
        if (gewaehlt.size >= noetig) {
            break;
        }
        gewaehlt.add(kreis.id);
    }
    return kreise.filter(k => gewaehlt.has(k.id));
}

/** Reihenfolge der zu verteilenden Teilnehmer: große Herkunftsgruppen zuerst, je Gruppe am Stück. */
function sortiereNachHerkunft(teilnehmer: PlanTeilnehmer[], rng: Rng): PlanTeilnehmer[] {
    const gruppen = new Map<string, PlanTeilnehmer[]>();
    for (const t of shuffle(teilnehmer, rng)) {
        const h = herkunft(t.name);
        gruppen.set(h, [...(gruppen.get(h) ?? []), t]);
    }
    return shuffle([...gruppen.values()], rng).sort((a, b) => b.length - a.length).flat();
}

/** Der am wenigsten belegte Kreis; bei Gleichstand der mit den wenigsten aus derselben Herkunft. */
function waehleTopf(toepfe: Topf[], h: string, max: number, rng: Rng): Topf | undefined {
    const frei = toepfe.filter(t => t.anzahl < max);
    const wenigste = Math.min(...frei.map(t => t.anzahl));
    const kandidaten = frei.filter(t => t.anzahl === wenigste);
    const gleiche = Math.min(...kandidaten.map(t => t.herkuenfte.get(h) ?? 0));
    const beste = kandidaten.filter(t => (t.herkuenfte.get(h) ?? 0) === gleiche);
    return beste[randomInt(beste.length, rng)];
}

function lege(topf: Topf, h: string): void {
    topf.anzahl++;
    topf.herkuenfte.set(h, (topf.herkuenfte.get(h) ?? 0) + 1);
}

/** Trennt, wer an seinem Platz bleibt, von denen, die (neu) verteilt werden. */
function trenneVorbelegte(
    plan: GrossuebungPlan,
    teilnehmer: PlanTeilnehmer[],
    modus: VerteilModus
): { einteilung: Record<string, string>; offen: PlanTeilnehmer[] } {
    const kreisIds = new Set(benannteKreise(plan).map(k => k.id));
    const fixiert = new Set(plan.fixiert);
    const einteilung: Record<string, string> = {};
    const offen: PlanTeilnehmer[] = [];
    for (const t of teilnehmer) {
        const schluessel = funkrufnameSchluessel(t.name);
        const bisher = plan.einteilung[schluessel];
        if (bisher !== undefined && kreisIds.has(bisher) && (modus === "nurNeue" || fixiert.has(schluessel))) {
            einteilung[schluessel] = bisher;
        } else {
            offen.push(t);
        }
    }
    return { einteilung, offen };
}

function neuerTopf(id: string): Topf {
    return { id, herkuenfte: new Map<string, number>(), anzahl: 0 };
}

/** Töpfe der gewählten Kreise, vorbelegt mit den Teilnehmern, die bleiben. */
function baueToepfe(gewaehlt: PlanKreis[], teilnehmer: PlanTeilnehmer[], einteilung: Record<string, string>): Topf[] {
    const toepfe = gewaehlt.map(k => neuerTopf(k.id));
    const nachId = new Map(toepfe.map(t => [t.id, t]));
    for (const t of teilnehmer) {
        const topf = nachId.get(einteilung[funkrufnameSchluessel(t.name)] ?? "");
        if (topf) {
            lege(topf, herkunft(t.name));
        }
    }
    return toepfe;
}

/** Verteilt die offenen Teilnehmer; `false`, wenn die Rufgruppen nicht reichen. */
function verteileOffene(
    offen: PlanTeilnehmer[],
    lage: { toepfe: Topf[]; kreise: PlanKreis[]; max: number; einteilung: Record<string, string> },
    rng: Rng
): boolean {
    const { toepfe, kreise, max, einteilung } = lage;
    for (const t of sortiereNachHerkunft(offen, rng)) {
        const h = herkunft(t.name);
        let topf = waehleTopf(toepfe, h, max, rng);
        if (!topf) {
            // Feste Teilnehmer blockieren Plätze: einen weiteren Kreis dazunehmen.
            const weiterer = kreise.find(k => !toepfe.some(vorhanden => vorhanden.id === k.id));
            if (!weiterer) {
                return false;
            }
            topf = neuerTopf(weiterer.id);
            toepfe.push(topf);
        }
        lege(topf, h);
        einteilung[funkrufnameSchluessel(t.name)] = topf.id;
    }
    return true;
}

/**
 * Mischt die Teilnehmer auf die Rufgruppen.
 *
 * - Belegt werden nur so viele Kreise, wie die Maximalgröße verlangt; die
 *   Teilnehmer verteilen sich gleichmäßig auf sie.
 * - Teilnehmer gleicher Herkunft landen möglichst in verschiedenen Kreisen.
 * - `alle` mischt neu und lässt nur fixierte Teilnehmer an ihrem Platz,
 *   `nurNeue` lässt die ganze bisherige Einteilung stehen und teilt nur zu,
 *   wer noch keinen Kreis hat.
 */
export function verteile(plan: GrossuebungPlan, modus: VerteilModus, rng: Rng = Math.random): VerteilErgebnis {
    const teilnehmer = leseTeilnehmer(plan.teilnehmerText);
    const kreise = benannteKreise(plan);
    const fehler = eingabeFehler(plan, teilnehmer, kreise);
    if (fehler.length > 0) {
        return { einteilung: plan.einteilung, fehler };
    }

    const { einteilung, offen } = trenneVorbelegte(plan, teilnehmer, modus);
    const max = plan.maxGruppengroesse;
    const gewaehlt = waehleKreise(kreise, new Set(Object.values(einteilung)), benoetigteKreise(teilnehmer.length, max));
    const toepfe = baueToepfe(gewaehlt, teilnehmer, einteilung);
    const zuVoll = gewaehlt.filter(k => toepfe.some(t => t.id === k.id && t.anzahl > max));
    if (zuVoll.length > 0) {
        return {
            einteilung: plan.einteilung,
            fehler: [`In ${zuVoll.map(k => k.rufgruppe.trim()).join(", ")} stehen schon mehr als ${max} Teilnehmer fest.`]
        };
    }
    if (!verteileOffene(offen, { toepfe, kreise, max, einteilung }, rng)) {
        return {
            einteilung: plan.einteilung,
            fehler: ["Die Rufgruppen reichen nicht für alle Teilnehmer. Trag eine weitere Rufgruppe ein oder erhöhe die Gruppengröße."]
        };
    }
    return { einteilung, fehler: [] };
}

/** Räumt Einteilung und Fixierungen auf: Nur noch vorhandene Teilnehmer und Kreise zählen. */
export function bereinigeEinteilung(plan: GrossuebungPlan): void {
    const namen = new Set(leseTeilnehmer(plan.teilnehmerText).map(t => funkrufnameSchluessel(t.name)));
    // Bewusst alle Kreise, nicht nur die benannten: Wer eine Rufgruppe gerade
    // umbenennt und das Feld kurz leert, verliert die Einteilung sonst.
    const kreisIds = new Set(plan.kreise.map(k => k.id));
    plan.einteilung = Object.fromEntries(
        Object.entries(plan.einteilung).filter(([name, kreis]) => namen.has(name) && kreisIds.has(kreis))
    );
    plan.fixiert = plan.fixiert.filter(name => plan.einteilung[name] !== undefined);
}

function pruefeKopf(plan: GrossuebungPlan): string[] {
    const fehler: string[] = [];
    if (plan.name.trim() === "") {
        fehler.push("Gib der Übung einen Namen.");
    }
    if (Number.isNaN(new Date(plan.datum).getTime())) {
        fehler.push("Trag das Datum der Übung ein.");
    }
    const rufgruppen = benannteKreise(plan).map(k => k.rufgruppe.trim().toLocaleLowerCase("de-DE"));
    if (new Set(rufgruppen).size !== rufgruppen.length) {
        fehler.push("Jede Rufgruppe darf nur einmal vorkommen.");
    }
    return fehler;
}

function pruefeEinstellungen(plan: GrossuebungPlan): string[] {
    const e = plan.einstellungen;
    const fehler: string[] = [];
    if (plan.quelle === "vorlagen") {
        if (plan.vorlagen.length === 0) {
            fehler.push("Wähle mindestens eine Funkspruch-Vorlage aus.");
        }
        fehler.push(...pruefeVerteilung({ ...e, prozent: { prozentDurchsagen: e.nachrichtenArtAktiv ? e.durchsageAnteilProzent : undefined } })
            .map(f => `Funksprüche: ${f.text}`));
        for (const [text, wert] of [["an alle", e.spruecheAnAlle], ["an mehrere", e.spruecheAnMehrere], ["zum Buchstabieren", e.buchstabierenAn]] as const) {
            if (!Number.isInteger(wert) || wert < 0) {
                fehler.push(`Funksprüche ${text}: Bitte eine ganze Zahl ab 0 eintragen.`);
            }
        }
    } else if (plan.szenarioSlug === "") {
        fehler.push("Wähle ein Szenario aus.");
    }
    fehler.push(...pruefeXZeit({
        aktiv: e.spielModus === "xZeit",
        intervall: e.xZeitIntervallMinuten,
        startOffset: e.xZeitStartOffsetMinuten
    }).map(f => `X-Zeit: ${f.text}`));
    return fehler;
}

function pruefeKreise(plan: GrossuebungPlan, belegt: Kreisbelegung[], szenario?: Szenario): string[] {
    const fehler: string[] = [];
    const max = plan.maxGruppengroesse;
    for (const k of belegt) {
        const rufgruppe = k.kreis.rufgruppe.trim();
        if (k.teilnehmer.length > max) {
            fehler.push(`${rufgruppe}: ${k.teilnehmer.length} Teilnehmer, erlaubt sind höchstens ${max}.`);
        }
        if (k.leitung === "") {
            fehler.push(`${rufgruppe}: Der Funkrufname der Übungsleitung fehlt.`);
        } else if (k.teilnehmer.some(t => funkrufnameSchluessel(t.name) === funkrufnameSchluessel(k.leitung))) {
            fehler.push(`${rufgruppe}: Die Übungsleitung „${k.leitung}“ steht auch als Teilnehmer in diesem Kreis.`);
        }
        if (szenario) {
            const min = Math.max(2, szenario.minTeilnehmer);
            const hoechstens = szenarioMaxTeilnehmer(szenario);
            if (k.teilnehmer.length < min || k.teilnehmer.length > hoechstens) {
                fehler.push(
                    `${rufgruppe}: Das Szenario „${szenario.titel}“ ist für ${min} bis ${hoechstens} Teilnehmer ausgelegt, ` +
                    `im Kreis sind ${k.teilnehmer.length}.`
                );
            }
        }
    }
    return fehler;
}

/** Kreise, aus denen eine Übung entsteht: alle mit mindestens einem Teilnehmer. */
export function belegteKreise(plan: GrossuebungPlan): Kreisbelegung[] {
    return belegungVon(plan).kreise.filter(k => k.teilnehmer.length > 0);
}

/**
 * Alles, was vor dem Generieren stimmen muss. Das Szenario wird übergeben,
 * sobald es geladen ist; ohne es bleibt die Prüfung der Kreisgrößen aus.
 */
export function pruefePlan(plan: GrossuebungPlan, szenario?: Szenario): string[] {
    const teilnehmer = leseTeilnehmer(plan.teilnehmerText);
    const fehler = [...pruefeKopf(plan)];
    if (teilnehmer.length === 0) {
        fehler.push("Trag die Funkrufnamen der Teilnehmer ein.");
    }
    const doppelt = doppelteTeilnehmer(teilnehmer);
    if (doppelt.length > 0) {
        fehler.push(`Funkrufnamen müssen eindeutig sein, doppelt: ${doppelt.join(", ")}.`);
    }
    const { ohneKreis } = belegungVon(plan);
    if (teilnehmer.length > 0 && ohneKreis.length > 0) {
        fehler.push(
            ohneKreis.length === teilnehmer.length
                ? "Die Teilnehmer sind noch nicht auf die Rufgruppen verteilt."
                : `${ohneKreis.length} Teilnehmer haben noch keinen Kreis: ${ohneKreis.map(t => t.name).join(", ")}.`
        );
    }
    fehler.push(...pruefeKreise(plan, belegteKreise(plan), plan.quelle === "szenario" ? szenario : undefined));
    fehler.push(...pruefeEinstellungen(plan));
    return fehler;
}
