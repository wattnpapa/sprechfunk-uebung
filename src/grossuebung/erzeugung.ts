import { FunkUebung } from "../models/FunkUebung";
import type { GenerationService } from "../services/GenerationService";
import type { Szenario } from "../types/Szenario";
import { GeneratorStateService } from "../generator/GeneratorStateService";
import { VORDEFINIERTE_LOESUNGSWOERTER } from "../generator/controllerHilfen";
import type { GrossuebungPlan, PlanErgebnis } from "./GrossuebungPlan";
import type { Kreisbelegung } from "./verteilung";

/**
 * Aus einem Plan werden Übungen: je belegtem Kreis eine eigene, vollständige
 * Übung mit eigener ID und eigenen Codes, erzeugt mit demselben
 * GenerationService wie im Generator.
 */

export interface Speicherdienst {
    saveUebung(uebung: FunkUebung): Promise<void>;
    isUebungCodeVergeben(code: string, exceptId?: string): Promise<boolean>;
}

export interface Erzeugungsdienste {
    generationService: GenerationService;
    speicher: Speicherdienst;
    buildInfo: string;
}

/** Was allen Kreisen gemeinsam ist: Spruch-Pool oder Szenario. */
export interface Spruchquelle {
    funksprueche: string[];
    szenario?: Szenario | undefined;
}

export function uebungsName(plan: GrossuebungPlan, rufgruppe: string): string {
    return `${plan.name.trim()} – ${rufgruppe.trim()}`;
}

/** Baut die Übung eines Kreises und verteilt ihre Nachrichten (ohne zu speichern). */
export function baueUebung(
    plan: GrossuebungPlan,
    kreis: Kreisbelegung,
    quelle: Spruchquelle,
    dienste: Pick<Erzeugungsdienste, "generationService" | "buildInfo">
): FunkUebung {
    const uebung = new FunkUebung(dienste.buildInfo);
    const { loesungswort, ...einstellungen } = plan.einstellungen;
    Object.assign(uebung, einstellungen);
    uebung.name = uebungsName(plan, kreis.kreis.rufgruppe);
    const datum = new Date(plan.datum);
    uebung.datum = Number.isNaN(datum.getTime()) ? new Date() : datum;
    uebung.rufgruppe = kreis.kreis.rufgruppe.trim();
    uebung.leitung = kreis.leitung;
    uebung.teilnehmerListe = kreis.teilnehmer.map(t => t.name);
    uebung.teilnehmerStellen = Object.fromEntries(
        kreis.teilnehmer.filter(t => t.stelle !== "").map(t => [t.name, t.stelle])
    );
    uebung.istStandardKonfiguration = false;
    uebung.loesungswoerter = {};
    if (quelle.szenario) {
        uebung.funksprueche = [];
        uebung.verwendeteVorlagen = [];
        dienste.generationService.generate(uebung, quelle.szenario);
        return uebung;
    }
    uebung.funksprueche = [...quelle.funksprueche];
    uebung.verwendeteVorlagen = [...plan.vorlagen];
    new GeneratorStateService().shuffleLoesungswoerter(uebung, loesungswort, [...VORDEFINIERTE_LOESUNGSWOERTER]);
    dienste.generationService.generate(uebung);
    return uebung;
}

export interface Erzeugungsauftrag {
    plan: GrossuebungPlan;
    kreise: Kreisbelegung[];
    quelle: Spruchquelle;
}

export interface ErzeugungsErgebnis {
    ergebnisse: PlanErgebnis[];
    /** Rufgruppe des Kreises, bei dem das Speichern scheiterte; die folgenden wurden nicht mehr versucht. */
    gescheitertBei?: string;
}

/**
 * Erzeugt und speichert die Übungen der Kreise nacheinander. Scheitert das
 * Speichern, bleiben die schon gespeicherten Übungen gültig und stehen im
 * Ergebnis; der Aufrufer kann die fehlenden Kreise später nachholen.
 */
export async function erzeugeUebungen(
    auftrag: Erzeugungsauftrag,
    dienste: Erzeugungsdienste,
    fortschritt: (fertig: number, gesamt: number) => void = () => undefined
): Promise<ErzeugungsErgebnis> {
    const { plan, kreise, quelle } = auftrag;
    const ergebnisse: PlanErgebnis[] = [];
    for (const kreis of kreise) {
        fortschritt(ergebnisse.length, kreise.length);
        const uebung = baueUebung(plan, kreis, quelle, dienste);
        try {
            const frei = await dienste.generationService.ensureUniqueUebungCode(
                uebung,
                code => dienste.speicher.isUebungCodeVergeben(code, uebung.id)
            );
            if (!frei) {
                throw new Error("Kein freier Übungscode");
            }
            await dienste.speicher.saveUebung(uebung);
        } catch (error) {
            console.error("Übung konnte nicht gespeichert werden:", error);
            return { ergebnisse, gescheitertBei: kreis.kreis.rufgruppe.trim() };
        }
        ergebnisse.push({
            kreisId: kreis.kreis.id,
            rufgruppe: uebung.rufgruppe,
            leitung: uebung.leitung,
            uebungId: uebung.id,
            uebungCode: uebung.uebungCode,
            name: uebung.name,
            teilnehmer: [...uebung.teilnehmerListe]
        });
    }
    fortschritt(ergebnisse.length, kreise.length);
    return { ergebnisse };
}
